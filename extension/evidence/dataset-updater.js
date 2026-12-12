/* Schedule updates for known, approved sources without replacing user imports. */
(() => {
  "use strict";
  const api = globalThis.browser || globalThis.chrome;
  const FREQUENCY_KEY = "freecodeDatasetUpdateFrequency";
  const STATUS_KEY = "freecodeDatasetUpdateStatus";
  const ALARM_NAME = "freecode-dataset-update";
  const PERIODS = { daily: 24 * 60, weekly: 7 * 24 * 60 };
  let running;

  const now = () => Date.now();
  const validFrequency = (value) =>
    Object.hasOwn(PERIODS, value) || value === "off" ? value : "daily";
  const revisionOf = (value) =>
    typeof value === "string" ? value : value?.revision || value?.sha || value?.id || null;
  const sourceKey = (snapshot) =>
    snapshot?.upstreamId || snapshot?.id || snapshot?.source?.name || snapshot?.source?.url;
  const sourceRevision = (snapshot) =>
    revisionOf(snapshot?.revision) ||
    revisionOf(snapshot?.source?.revision) ||
    snapshot?.source?.url?.match(/(?:tree|commit)\/([0-9a-f]{40})$/i)?.[1] ||
    null;

  async function settings() {
    const saved = await api.storage.local.get([FREQUENCY_KEY, STATUS_KEY]);
    return {
      frequency: validFrequency(saved[FREQUENCY_KEY]),
      status: saved[STATUS_KEY] || { lastChecked: 0, lastUpdated: 0, error: null },
    };
  }
  async function writeStatus(next) {
    const { status } = await settings();
    const value = {
      lastChecked: status.lastChecked || 0,
      lastUpdated: status.lastUpdated || 0,
      error: null,
      ...next,
    };
    await api.storage.local.set({ [STATUS_KEY]: value });
    return value;
  }
  function isDue(status, frequency, time = now(), scheduled = false) {
    // The alarm is created before lastChecked is saved. Browser scheduling jitter
    // must not push a due daily or weekly check into the following period.
    const tolerance = scheduled ? 60_000 : 0;
    return (
      frequency !== "off" &&
      (!Number.isFinite(status.lastChecked) ||
        status.lastChecked > time ||
        time - status.lastChecked + tolerance >= PERIODS[frequency] * 60 * 1000)
    );
  }
  async function configureAlarm(frequency) {
    if (!api.alarms) return;
    if (frequency === "off") {
      await api.alarms.clear(ALARM_NAME);
      return;
    }
    const existing = api.alarms.get ? await api.alarms.get(ALARM_NAME) : null;
    if (existing?.periodInMinutes === PERIODS[frequency]) return;
    if (existing) await api.alarms.clear(ALARM_NAME);
    await api.alarms.create(ALARM_NAME, { periodInMinutes: PERIODS[frequency] });
  }
  async function knownSnapshots() {
    const upstream = globalThis.FreeCodeUpstreamData;
    const configured =
      typeof upstream?.snapshots === "function" ? await upstream.snapshots() : upstream?.snapshots;
    if (Array.isArray(configured) && configured.length) return configured;
    return globalThis.FreeCodeBundledDataset.snapshots();
  }

  async function refreshBank() {
    const upstream = globalThis.FreeCodeUpstreamData;
    if (!upstream?.head || !upstream?.refresh)
      throw new Error("No approved dataset updater is available.");

    const snapshots = await knownSnapshots();
    const cached = await globalThis.FreeCodeDatasetStore.readAutomaticSources();
    const byKey = new Map((cached.snapshots || []).map(item => [sourceKey(item), item]));
    const checks = await Promise.all(snapshots.map(async snapshot => {
      const key = sourceKey(snapshot);
      const baseline = byKey.get(key) || snapshot;
      const revision = revisionOf(await upstream.head(snapshot));
      // The last checked head may be newer than the data (e.g. a README edit).
      const previous = cached.revisions?.[key] || sourceRevision(baseline) || sourceRevision(snapshot);
      return {key, baseline, revision, changed:revision !== previous};
    }));
    if (checks.some(item => !item.revision))
      throw new Error("An approved source did not provide a revision.");
    if (checks.some(item => !item.key))
      throw new Error("An approved source has no stable identifier.");

    const keys = new Set(checks.map(item => item.key));
    const reconcile = byKey.size > 0 &&
      (byKey.size !== keys.size || checks.some(item => !byKey.has(item.key)));
    if (!reconcile && !checks.some(item => item.changed)) return {updated:false};

    // Prepare all snapshots before replacing the automatic bank in one transaction.
    // The user can turn updates off during a download.
    const refreshed = [];
    let dataChanged = false;
    for (const {baseline, revision, changed} of checks) {
      if (changed && (await settings()).frequency === "off")
        return {updated:false, cancelled:true};
      const next = changed ? await upstream.refresh(baseline, revision) : baseline;
      refreshed.push(next);
      if (next !== baseline) dataChanged = true;
    }
    if ((await settings()).frequency === "off") return {updated:false, cancelled:true};
    const document = globalThis.FreeCodeDatasetCollection.asDocument(refreshed);
    await globalThis.FreeCodeDatasetStore.replaceAutomatic(document, {
      upstreamRevisions:Object.fromEntries(checks.map(item => [item.key, item.revision])),
    });
    return dataChanged ? {updated:true} : {updated:false, reconciled:true};
  }

  async function checkForUpdates({force = false, scheduled = false} = {}) {
    const start = now();
    const {frequency, status} = await settings();
    if (frequency === "off" || (!force && !isDue(status, frequency, start, scheduled)))
      return {checked:false};
    // Record the attempt before network I/O so cold starts cannot cause retry storms.
    await writeStatus({lastChecked:start});
    try {
      const result = await refreshBank();
      if (result.updated) await writeStatus({lastChecked:start, lastUpdated:now()});
      return {checked:true, ...result};
    } catch (error) {
      const message = error?.message || "Dataset update failed.";
      await writeStatus({lastChecked:start, error:message});
      return {checked:true, updated:false, error:message};
    }
  }

  function updateIfDue(options) {
    running ??= checkForUpdates(options).finally(() => { running = undefined; });
    return running;
  }
  async function start() {
    const stored = await api.storage.local.get(FREQUENCY_KEY);
    if (stored[FREQUENCY_KEY] === undefined)
      await api.storage.local.set({ [FREQUENCY_KEY]: "daily" });
    const { frequency } = await settings();
    await configureAlarm(frequency);
    return updateIfDue();
  }
  if (api.alarms?.onAlarm)
    api.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === ALARM_NAME) return updateIfDue({ scheduled: true });
    });
  if (api.runtime?.onStartup)
    api.runtime.onStartup.addListener(() => {
      start();
    });
  if (api.runtime?.onInstalled)
    api.runtime.onInstalled.addListener(() => {
      start();
    });
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !Object.hasOwn(changes, FREQUENCY_KEY)) return;
    const frequency = validFrequency(changes[FREQUENCY_KEY].newValue);
    configureAlarm(frequency);
    if (frequency !== "off") updateIfDue();
  });
  start().catch(() => undefined);
  globalThis.FreeCodeDatasetUpdater = {
    updateIfDue,
    start,
    configureAlarm,
    isDue,
    settings,
    frequencyKey: FREQUENCY_KEY,
    statusKey: STATUS_KEY,
    alarmName: ALARM_NAME,
  };
})();
