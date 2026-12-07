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
  const asDocument = (snapshots) =>
    snapshots.length === 1 ? snapshots[0] : { schemaVersion: 2, snapshots };

  async function updateIfDue({ force = false, scheduled = false } = {}) {
    if (running) return running;
    running = (async () => {
      const start = now(),
        initial = await settings();
      if (
        initial.frequency === "off" ||
        (!force && !isDue(initial.status, initial.frequency, start, scheduled))
      )
        return { checked: false };
      // Store this before network I/O so cold-starts cannot cause retry storms.
      await writeStatus({ lastChecked: start, error: null });
      try {
        const upstream = globalThis.FreeCodeUpstreamData;
        if (!upstream?.head || !upstream?.refresh)
          throw new Error("No approved dataset updater is available.");
        const snapshots = await knownSnapshots();
        const cached = await globalThis.FreeCodeDatasetStore.readAutomaticSources();
        const cachedByKey = new Map(
          (cached.snapshots || []).map((snapshot) => [sourceKey(snapshot), snapshot]),
        );
        const previous = cached.revisions || {};
        const heads = await Promise.all(
          snapshots.map(async (snapshot) => ({
            snapshot,
            key: sourceKey(snapshot),
            revision: revisionOf(await upstream.head(snapshot)),
          })),
        );
        if (heads.some((item) => !item.revision))
          throw new Error("An approved source did not provide a revision.");
        if (heads.some((item) => !item.key))
          throw new Error("An approved source has no stable identifier.");
        const changed = heads.filter(
          (item) =>
            item.revision !==
            (previous[item.key] ||
              sourceRevision(cachedByKey.get(item.key)) ||
              sourceRevision(item.snapshot)),
        );
        const cachedKeys = new Set(cachedByKey.keys()),
          knownKeys = new Set(heads.map((item) => item.key));
        const reconcile =
          cachedKeys.size > 0 &&
          (cachedKeys.size !== knownKeys.size ||
            [...knownKeys].some((key) => !cachedKeys.has(key)));
        if (!changed.length && !reconcile) return { checked: true, updated: false };
        const refreshed = [];
        for (const item of heads) {
          const baseline = cachedByKey.get(item.key) || item.snapshot;
          if (!changed.some((change) => change.key === item.key)) {
            refreshed.push(baseline);
            continue;
          }
          if ((await settings()).frequency === "off")
            return { checked: true, updated: false, cancelled: true };
          refreshed.push(await upstream.refresh(baseline, item.revision));
        }
        // Validate and write in one IndexedDB transaction after checking whether
        // the user turned automatic checks off while a fetch was in flight.
        if ((await settings()).frequency === "off")
          return { checked: true, updated: false, cancelled: true };
        const upstreamRevisions = Object.fromEntries(
          heads.map((item) => [item.key, item.revision]),
        );
        await globalThis.FreeCodeDatasetStore.replaceAutomatic(asDocument(refreshed), {
          upstreamRevisions,
        });
        const dataChanged = refreshed.some(
          (snapshot, index) =>
            snapshot !== (cachedByKey.get(heads[index].key) || heads[index].snapshot),
        );
        if (!dataChanged) return { checked: true, updated: false, reconciled: true };
        await writeStatus({ lastChecked: start, lastUpdated: now(), error: null });
        return { checked: true, updated: true };
      } catch (error) {
        await writeStatus({
          lastChecked: start,
          error: error?.message || "Dataset update failed.",
        });
        return { checked: true, updated: false, error: error?.message || "Dataset update failed." };
      }
    })().finally(() => {
      running = undefined;
    });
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
