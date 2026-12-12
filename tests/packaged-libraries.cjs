// Regression: an old one-source automatic cache must never mask the shipping libraries.
const assert = require("node:assert/strict");
const base = (name, rows, pinned = false) => ({
  schemaVersion: 1, ...(pinned ? { bundledOnly: true } : {}),
  source: {name, url:"https://example.org/"+name, updated:"2026-10-20",
    license:"Test data", origin:"QA", frequencyUnit:"unreported"},
  problems: rows,
});
const a = base("a", {first:{Shared:{all:null},One:{all:null}}, second:{Two:{all:null}}}, true);
const b = base("b", {first:{shared:{"30d":null}}}, true);
const c = base("c", {third:{Three:{all:null}}}, true);
const live = base("live", {first:{Old:{all:null}}});
const data = {schemaVersion:2,snapshots:[a,b,c,live]};
const cached = {metadata:{source:{...live.source,updated:"2026-12-08"}},companies:{New:{all:null}}};
let saved = cached, imported = {metadata:null,companies:{}}, handler;
global.browser = {runtime:{id:"test",getURL:file=>"local://"+file,onMessage:{addListener(cb){handler=cb;}}},
  storage:{local:{get:async()=>({}),set:async()=>{}}}};
let unavailable=true;
global.fetch = async url => {
  if (unavailable) throw new Error('Package resource unavailable');
  assert.equal(url, "local://evidence/company-dataset.json");
  return new Response(JSON.stringify(data));
};
for (const file of ["dataset-format","dataset-collection","bundled-dataset"]) require("../extension/evidence/"+file+".js");
global.FreeCodeDatasetStore = {read: async()=>imported,readAutomatic: async()=>saved};
require("../extension/evidence/background.js");
const read = slug => handler({type:"freecode:dataset",slug},{id:"test",url:"https://leetcode.com/problems/"+slug+"/"});
(async()=>{
  const names = row=>Object.keys(row.companies).sort();
  const sources = row=>(row.sources||[]).map(item=>item.name);
  assert.deepEqual(names(await read("first")),["New"],"A valid cached row remains usable if a package resource fails");
  unavailable=false;
  const updated = await read("first");
  assert.deepEqual(names(updated),["New","One","Shared"],"A 2.0.6 automatic cache replaces the live source only");
  assert.deepEqual(sources(updated),["a","b","live"]);
  assert.equal(updated.recencyInfo.Shared.window,"30d");
  saved = {...cached,companies:{}};
  assert.deepEqual(names(await read("first")),["One","Shared"],"Do not resurrect Old when it disappears upstream");
  assert.deepEqual(sources(await read("second")),["a"]);
  assert.deepEqual(names(await read("missing")),[]);
  saved = {metadata:{source:{...live.source,updated:"2026-01-01"}},companies:{Stale:{all:null}}};
  assert.deepEqual(names(await read("first")),["Old","One","Shared"],"Do not regress the shipped source to a stale automatic snapshot");
  saved = {metadata:null,companies:{}};
  assert.deepEqual(names(await read("first")),["Old","One","Shared"]);
  assert.deepEqual(sources(await read("third")),["c"]);
  imported={metadata:{source:a.source,supplemental:true},companies:{Local:{all:null}},sources:[a.source]};
  assert.deepEqual(names(await read("first")),["Local","Old","One","Shared"]);
  assert.deepEqual(sources(await read("first")),["a","b","live"],"Previously added copies must not duplicate source links");
  imported={metadata:{source:c.source,supplemental:false},companies:{}};
  assert.deepEqual(names(await read("first")),[],"An explicit import-only selection still wins");
  assert.deepEqual(await FreeCodeBundledDataset.snapshots(),data.snapshots);
  assert.deepEqual(await FreeCodeBundledDataset.snapshots({updatesOnly:true}),[live]);
  console.log("Bundled company libraries survive updates, empty rows, offline fallback and old imports.");
})().catch(error=>{console.error(error);process.exitCode=1;});
