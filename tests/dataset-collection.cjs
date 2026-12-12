const assert=require("node:assert/strict");
require("../extension/evidence/dataset-format.js");
require("../extension/evidence/dataset-collection.js");
const bank=(name,updated,problems)=>({schemaVersion:1,source:{name,updated,
  url:"https://example.org/"+name,origin:"Test reports",license:"Test fixture",frequencyUnit:"unreported"},problems});
const older=bank("older","2025-01-31",{example:{"ACME Labs":{"30d":null},Other:{all:null},Tie:{all:null}}});
const newer=bank("newer","2026-06-01",{example:{"acme-labs":{"90d":null},Bravo:{"30d":null},tie:{all:null}},another:{Bravo:{all:null}}});
for(const inputs of [[older],[older,newer]]){
  const doc=FreeCodeDatasetCollection.asDocument(inputs);
  assert.equal(doc.schemaVersion,inputs.length);
  assert.deepEqual(FreeCodeDatasetCollection.snapshotsOf(doc),inputs);
}
const {rows,metadata}=FreeCodeDatasetCollection.index({schemaVersion:2,snapshots:[older,newer]});
const row=rows.get("example");
assert.equal(metadata.associations,5);
assert.deepEqual(row.sources,[older.source,newer.source]);
assert.deepEqual(rows.get("another").sources,[newer.source]);
assert.equal(row.recency["ACME Labs"],FreeCodeDatasetFormat.recency({"90d":null},newer.source.updated));
assert.deepEqual(row.recencyInfo["ACME Labs"],{window:"90d",label:"Last 3 months",updated:"2026-06-01"});
assert.deepEqual(row.recencyInfo.Tie,{window:"all",label:"All time",updated:"2026-06-01"},"equal all-time scores keep the newer snapshot");
assert.deepEqual(FreeCodeDatasetFormat.rankCompanies(row.companies,older.source.updated,row.recency),["Bravo","ACME Labs","Other","Tie"]);
const groups=FreeCodeDatasetFormat.groupCompanies(row);
assert.deepEqual(groups.map(group=>group.label),["Last 30 days","Last 3 months","All time"]);
assert.deepEqual(groups[2].companies,[
  {name:"Tie",updated:"2026-06-01"},{name:"Other",updated:"2025-01-31"}
],"Two snapshot months share one interval, with the latest source first");
assert.throws(()=>FreeCodeDatasetCollection.index({schemaVersion:2,snapshots:[older,older]}),/same source/);
assert.deepEqual(FreeCodeDatasetCollection.index({schemaVersion:2,snapshots:[older]}),
  FreeCodeDatasetCollection.index(older),"A single source reads identically in both input formats");
for(const snapshots of [[],Array(9).fill(older),null])
  assert.throws(()=>FreeCodeDatasetCollection.index({schemaVersion:2,snapshots}),/between one and eight/);
const library=(repository,revision)=>({...older,source:{...older.source,name:repository,
  url:"https://github.com/"+repository+"/tree/"+revision}});
const base=library("Test/Live","a".repeat(40));
const stale=library("Test/Live","b".repeat(40));
const first=library("Test/Local","c".repeat(40)),second=library("Test/Local","d".repeat(40));
const {additional,asDocument}=FreeCodeDatasetCollection;
assert.deepEqual(additional([asDocument([older,first,stale])],[base]),asDocument([older,first]),
  "A legacy personal pack cannot freeze the built-in source");
assert.deepEqual(additional([older,newer],[base]),asDocument([older,newer]));
assert.throws(()=>additional([first,second],[base]),/same source/);
assert.throws(()=>additional([base],[base]),/already included/);
assert.throws(()=>additional([{schemaVersion:2,snapshots:null}],[base]),/between one and eight/);
assert.throws(()=>additional([asDocument(Array(9).fill(first))],[base]),/between one and eight/);
console.log("Multi-source matches retain contributing sources and rank across dated snapshots.");
