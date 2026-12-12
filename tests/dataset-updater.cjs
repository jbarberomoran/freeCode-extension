const assert = require("node:assert/strict");
const storage = {
  freecodeDatasetUpdateFrequency: "daily",
  freecodeDatasetUpdateStatus: { lastChecked: Date.now(), lastUpdated: 0, error: null },
};
const listeners = { changes: [], alarms: [], startup: [], installed: [] };
const alarms = [];
const sha = (letter) => letter.repeat(40);
const snapshot = (name, revision) => ({
  schemaVersion: 1,
  upstreamId: name,
  source: {
    name,
    url: "https://example.test/tree/" + revision,
    origin: "Reviewed",
    updated: "2026-12-06",
    license: "CC-BY-4.0",
    frequencyUnit: "unreported",
  },
  problems: { "two-sum": { [name]: { all: null } } },
});
const sourceA = snapshot("A", sha("a")),
  sourceB = snapshot("B", sha("b"));
let cached = { snapshots: [], revisions: {} },
  replaceCalls = 0,
  refreshCalls = [];
global.browser = {
  storage: {
    local: {
      async get(keys) {
        const names = Array.isArray(keys) ? keys : [keys];
        return Object.fromEntries(names.map((key) => [key, storage[key]]));
      },
      async set(values) {
        const changes = {};
        for (const [key, value] of Object.entries(values)) {
          changes[key] = { oldValue: storage[key], newValue: value };
          storage[key] = value;
        }
        for (const listener of listeners.changes) listener(changes, "local");
      },
    },
    onChanged: {
      addListener(listener) {
        listeners.changes.push(listener);
      },
    },
  },
  alarms: {
    async get() {
      return null;
    },
    async clear(name) {
      alarms.push(["clear", name]);
    },
    async create(name, details) {
      alarms.push(["create", name, details]);
    },
    onAlarm: {
      addListener(listener) {
        listeners.alarms.push(listener);
      },
    },
  },
  runtime: {
    onStartup: {
      addListener(listener) {
        listeners.startup.push(listener);
      },
    },
    onInstalled: {
      addListener(listener) {
        listeners.installed.push(listener);
      },
    },
  },
};
global.FreeCodeBundledDataset = { snapshots: async options => {
  assert.deepEqual(options,{updatesOnly:true},"Pinned release snapshots must never enter scheduled downloads");
  return [sourceA, sourceB];
} };
global.FreeCodeDatasetStore = {
  async readAutomaticSources() {
    return cached;
  },
  async replaceAutomatic(document, metadata) {
    replaceCalls++;
    cached = {
      snapshots: document.schemaVersion === 2 ? document.snapshots : [document],
      revisions: metadata.upstreamRevisions,
    };
    return metadata;
  },
};
let revisions = { A: sha("c"), B: sha("b") };
global.FreeCodeUpstreamData = {
  async head(item) {
    return {sha:revisions[item.upstreamId]};
  },
  async refresh(item, revision) {
    refreshCalls.push(item.upstreamId);
    return snapshot(item.upstreamId, revision);
  },
};
require("../extension/evidence/dataset-collection.js");
require("../extension/evidence/dataset-updater.js");
const updater = global.FreeCodeDatasetUpdater;
(async () => {
  assert.equal(storage.freecodeDatasetUpdateFrequency, "daily", "daily is the persistent default");
  const initial = await updater.updateIfDue({ force: true });
  assert.equal(initial.updated, true);
  assert.deepEqual(refreshCalls, ["A"], "a cold install compares pinned revisions before download");
  assert.equal(replaceCalls, 1);
  const savedA = cached.snapshots.find((item) => item.upstreamId === "A");
  revisions = { A: sha("c"), B: sha("d") };
  refreshCalls = [];
  await updater.updateIfDue({ force: true });
  assert.deepEqual(refreshCalls, ["B"], "only the changed source is fetched");
  assert.deepEqual(
    cached.snapshots.find((item) => item.upstreamId === "A"),
    savedA,
    "a later B update retains the published A snapshot",
  );
  assert.equal(
    cached.snapshots.find((item) => item.upstreamId === "B").source.url.endsWith(sha("d")),
    true,
  );
  revisions = { A: sha("a"), B: sha("d") };
  refreshCalls = [];
  await updater.updateIfDue({ force: true });
  assert.deepEqual(
    refreshCalls,
    ["A"],
    "a source rollback is refreshed against its last successful snapshot",
  );
  assert.equal(
    cached.snapshots.find((item) => item.upstreamId === "A").source.url.endsWith(sha("a")),
    true,
  );
  global.FreeCodeUpstreamData.head = async () => {
    throw new Error("offline");
  };
  const failure = await updater.updateIfDue({ force: true });
  assert.match(failure.error, /offline/);
  assert.equal(replaceCalls, 3, "failures retain the prior automatic cache");
  assert.equal(
    (await updater.updateIfDue()).checked,
    false,
    "a fresh worker cannot immediately retry a failure",
  );
  for (const [frequency, days] of [["daily", 1], ["weekly", 7]]) {
    storage.freecodeDatasetUpdateFrequency = frequency;
    storage.freecodeDatasetUpdateStatus.lastChecked = Date.now() - days * 86400000 + 5000;
    assert.equal((await updater.updateIfDue()).checked, false, "ordinary wake respects the interval");
    assert.equal((await listeners.alarms[0]({ name: updater.alarmName })).checked, true,
      frequency + " alarm tolerates minor timing drift");
    assert.equal((await listeners.alarms[0]({ name: updater.alarmName })).checked, false,
      "duplicate alarm skips the recently checked bank");
  }
  let resolveRefresh;
  global.FreeCodeUpstreamData.head = async (item) =>
    item.upstreamId === "A" ? sha("e") : sha("d");
  global.FreeCodeUpstreamData.refresh = async (item) =>
    new Promise((resolve) => {
      resolveRefresh = () => resolve(snapshot(item.upstreamId, sha("e")));
    });
  const pending = updater.updateIfDue({ force: true });
  for (let index = 0; !resolveRefresh && index < 20; index++)
    await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(typeof resolveRefresh, "function", "the refresh began before opt-out");
  await browser.storage.local.set({ freecodeDatasetUpdateFrequency: "off" });
  resolveRefresh();
  assert.equal((await pending).cancelled, true);
  assert.equal(replaceCalls, 3, "opting out during fetch prevents a write");
  assert(alarms.some((entry) => entry[0] === "create" && entry[2].periodInMinutes === 1440));
  assert(
    alarms.some((entry) => entry[0] === "clear"),
    "off clears the scheduled alarm",
  );
  assert.deepEqual(await updater.updateIfDue({force:true}),{checked:false},"Off wins over a forced check");

  // A documentation-only commit changes the checked head without changing the
  // underlying dataset. Persist that head so the next check skips the download.
  storage.freecodeDatasetUpdateFrequency="daily";
  const before=cached, lastUpdated=storage.freecodeDatasetUpdateStatus.lastUpdated;
  let downloads=0;
  global.FreeCodeUpstreamData.refresh=async item=>{downloads++;return item;};
  const checks=await Promise.all([updater.updateIfDue({force:true}),updater.updateIfDue({force:true})]);
  assert.deepEqual(checks[0],{checked:true,updated:false,reconciled:true});
  assert.deepEqual(checks[1],checks[0],"Concurrent checks share one update");
  assert.equal(downloads,1);
  assert.deepEqual(cached.snapshots,before.snapshots);
  assert.equal(cached.revisions.A,sha("e"));
  assert.equal(storage.freecodeDatasetUpdateStatus.lastUpdated,lastUpdated);
  assert.deepEqual(await updater.updateIfDue({force:true}),{checked:true,updated:false});
  assert.equal(downloads,1,"Do not download the same revision again");

  // When an approved source is removed, retain only the configured bank.
  global.FreeCodeBundledDataset.snapshots=async()=>[sourceA];
  assert.equal((await updater.updateIfDue({force:true})).reconciled,true);
  assert.deepEqual(cached.snapshots,[before.snapshots[0]]);
  assert.deepEqual(cached.revisions,{A:sha("e")});

  // No partial automatic bank may be written when the second source fails.
  const good=cached;
  global.FreeCodeBundledDataset.snapshots=async()=>[sourceA,sourceB];
  global.FreeCodeUpstreamData.head=async()=>({sha:sha("f")});
  global.FreeCodeUpstreamData.refresh=async(item,revision)=>{
    if(item.upstreamId==="B")throw new Error("Second download failed");
    return snapshot(item.upstreamId,revision);
  };
  assert.match((await updater.updateIfDue({force:true})).error,/Second download failed/);
  assert.equal(cached,good);
  console.log(
    "Dataset updater schedules approved sources, preserves automatic history and leaves imports separate.",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
