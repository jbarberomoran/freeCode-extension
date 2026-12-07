const fs=require("node:fs");
const path=require("node:path");

require(path.join(__dirname,"../extension/evidence/dataset-format.js"));
require(path.join(__dirname,"../extension/evidence/dataset-collection.js"));

function fromDocument(document,slug) {
  const snapshots=document.schemaVersion===2 ? document.snapshots : [document];
  const present=snapshots.filter(snapshot=>Object.hasOwn(snapshot.problems,slug));
  if(!present.length)throw new Error("The dataset does not contain "+slug);
  const collection={schemaVersion:2,snapshots:present.map(snapshot=>
    ({schemaVersion:1,source:snapshot.source,problems:{[slug]:snapshot.problems[slug]}}))};
  const row=globalThis.FreeCodeDatasetCollection.index(collection).rows.get(slug);
  return {slug,names:globalThis.FreeCodeDatasetFormat.rankCompanies(row.companies,undefined,row.recency),
    sources:row.sources.map(source=>({name:source.name,url:source.url}))};
}

function fromFile(file,slug) {
  return fromDocument(JSON.parse(fs.readFileSync(file,"utf8")),slug);
}

if(require.main===module) {
  const [file,slug]=process.argv.slice(2);
  if(!file || !slug)throw new Error("usage: node scripts/bank-expectations.cjs DATASET.json SLUG");
  process.stdout.write(JSON.stringify(fromFile(file,slug)));
}

module.exports={fromDocument,fromFile};
