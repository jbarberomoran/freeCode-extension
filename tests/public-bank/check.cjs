// Public releases must ship the reviewed data. Personal builds may select their own bank.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
require(path.join(root,"extension/evidence/dataset-format.js"));
require(path.join(root,"extension/evidence/dataset-collection.js"));
const bank=fs.readFileSync(path.join(root,"extension/evidence/company-dataset.json"));
const doc=JSON.parse(bank);
assert.equal(doc.schemaVersion,2,"The public package must include the four sources without an import");
assert.equal(doc.snapshots.length,4);
const expectedDigest=fs.readFileSync(path.join(root,"datasets/company-bank.sha256"),"utf8").trim();
assert.equal(require("node:crypto").createHash("sha256").update(bank).digest("hex"),expectedDigest);
const {metadata,rows}=global.FreeCodeDatasetCollection.index(doc);
assert.deepEqual([metadata.problems,metadata.companies,metadata.associations],[3468,692,19538]);
for(const [slug,count,sources] of [["merge-intervals",127,4],["insert-interval",16,3]]) {
  const row=rows.get(slug);
  assert.equal(Object.keys(row.companies).length,count,slug);
  assert.equal(row.sources.length,sources,slug);
}
const live=doc.snapshots.filter(item=>!item.bundledOnly);
assert.deepEqual(live,[require(path.join(root,"datasets/trueinterview-bank.json"))]);
const released=global.FreeCodeDatasetFormat.validate(live[0]);
const reviewed=JSON.parse(fs.readFileSync(path.join(root,"datasets/trueinterview-leetcode-map.json"),"utf8"));
const pin=require(path.join(root,"datasets/trueinterview-source.json"));
const notices=path.join(root,"extension/THIRD_PARTY_NOTICES.txt");
assert.ok(fs.existsSync(notices),"public builds must include THIRD_PARTY_NOTICES.txt");
const credit=fs.readFileSync(notices,"utf8");
assert.match(credit,/TrueInterview/i,"notices must identify the public company-bank source");
assert.equal(reviewed.mappings.length,214,"the bridge includes every archived canonical title with an exact public algorithm-title match");
assert.equal(Object.keys(released.problems).length,205);
assert.equal(Object.values(released.problems).reduce((count,companies)=>count+Object.keys(companies).length,0),534);
assert.equal(released.source.updated,pin.updated,"Use the CSV revision date, not the repository head date");
assert.equal(released.source.frequencyUnit,"unreported");
const registry=require(path.join(root,"extension/evidence/upstreams.json"));
assert.deepEqual(registry.map(item=>item.repository.split("/")[0]),["liquidslr","snehasishroy","Kdmeenaa"]);
for(const [i,item] of registry.entries()) {
  const {bundledOnly,source}=doc.snapshots[i];
  assert.equal(bundledOnly,true);
  assert.equal(source.name,item.repository);
  assert.equal(source.url,"https://github.com/"+item.repository+"/tree/"+item.reviewed);
  assert.equal(source.updated,item.date);
  assert.equal(source.frequencyUnit,item.unit);
  assert.ok(credit.includes(source.url) && credit.includes(item.date),"Missing attribution for "+item.repository);
  assert.deepEqual(Object.keys(item).sort(),["date","origin","repository","reviewed","tarSha256","unit"],
    "The source registry contains metadata only");
  assert.match(item.tarSha256,/^[0-9a-f]{64}$/);
  assert.match(item.reviewed,/^[0-9a-f]{40}$/);
}
assert.match(pin.revision,/^[0-9a-f]{40}$/);
assert.equal(released.source.url,`https://github.com/${pin.repository}/tree/${pin.revision}`);
assert.equal(pin.contentLicenseUrl,`https://github.com/${pin.repository}/blob/${pin.revision}/LICENSE-CONTENT.md`);
assert.ok(credit.includes(released.source.url) && credit.includes(pin.contentLicenseUrl),
  "Credit and license must refer to the same reviewed source as the bundled listing");
for (const companies of Object.values(released.problems)) {
  for (const windows of Object.values(companies)) {
    assert.equal(windows.all,null,"every source listing remains an unreported all-time match");
    for (const [window,value] of Object.entries(windows)) {
      assert.ok(["all","30d","90d","180d","365d","olderThan180d"].includes(window));
      assert.equal(value,null);
    }
  }
}

const updateBridge=require(path.join(root,"extension/evidence/trueinterview-map.json"));
assert.deepEqual(updateBridge,Object.fromEntries(reviewed.mappings.map(({title,slug})=>[title.toLowerCase().replace(/[^a-z0-9]/g,""),slug])));
console.log("Public bank verified across four sources:", metadata.problems, "problems,",metadata.companies,"companies,",metadata.associations,"matches.");

// Exercise exactly what a clean or upgraded extension reads, with all network access denied.
global.browser={runtime:{getURL:path=>"extension://local/"+path}};
let loads=0;
global.fetch=async url=>{
  assert.equal(url,"extension://local/evidence/company-dataset.json");
  loads++;
  return new Response(bank);
};
require(path.join(root,"extension/evidence/bundled-dataset.js"));
(async()=>{
  const bundled=global.FreeCodeBundledDataset;
  const cached=global.FreeCodeDatasetCollection.index(live[0]);
  for(const [slug,expected] of rows) {
    const automatic={metadata:cached.metadata,...(cached.rows.get(slug) || {companies:{}})};
    for(const previous of [undefined,automatic]) {
      const result=await bundled.read(slug,previous);
      assert.deepEqual(result.companies,expected.companies,slug);
      assert.deepEqual(result.sources,expected.sources,slug);
      assert.deepEqual(result.recencyInfo,expected.recencyInfo,slug);
    }
  }
  assert.deepEqual(await bundled.snapshots({updatesOnly:true}),live);
  assert.equal(loads,1);
  console.log("Every bundled row agrees with the combined index on fresh installs and with a cached TrueInterview bank.");
})().catch(error=>{console.error(error);process.exitCode=1;});
