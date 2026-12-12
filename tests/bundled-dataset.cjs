const assert=require("node:assert/strict");
require("../extension/evidence/dataset-format.js");
require("../extension/evidence/dataset-collection.js");
const snapshot={schemaVersion:1,source:{name:"Licensed fixture",url:"https://example.test/snapshot",
  origin:"Public candidate reports",updated:"2026-12-06",license:"CC-BY-4.0",frequencyUnit:"count"},
  problems:{"two-sum":{Example:{"30d":0,all:7}},"word-break":{Example:{all:null},Other:{"90d":2}}}};
global.browser={runtime:{getURL:path=>"extension://freecode/"+path}};
let requests=0;
global.fetch=async url=>{
  assert.equal(url,"extension://freecode/evidence/company-dataset.json");
  requests++;
  return {ok:true,json:async()=>structuredClone(snapshot)};
};
require("../extension/evidence/bundled-dataset.js");
(async()=>{
  const first=await global.FreeCodeBundledDataset.read("two-sum");
  assert.equal(first.metadata.bundled,true);
  assert.deepEqual({...first.companies.Example},{"30d":0,all:7});
  assert.deepEqual((await global.FreeCodeBundledDataset.read("missing")).companies,{});
  assert.deepEqual(await global.FreeCodeBundledDataset.snapshots(),[snapshot]);
  assert.equal(requests,1,"the default snapshot is loaded once per background context");
  assert.deepEqual(first.metadata,{source:snapshot.source,problems:2,companies:2,associations:3,bundled:true});
  console.log("Bundled dataset fallback validates metadata and performs indexed reads.");
})().catch(error=>{console.error(error);process.exitCode=1;});
