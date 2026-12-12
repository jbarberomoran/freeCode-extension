// Public releases must ship the reviewed data. Personal builds may select their own bank.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
require(path.join(root,"extension/evidence/dataset-format.js"));
const released=global.FreeCodeDatasetFormat.validate(require(path.join(root,"extension/evidence/company-dataset.json")));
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
for(const item of registry) {
  assert.deepEqual(Object.keys(item).sort(),["date","origin","repository","reviewed","tarSha256","unit"],
    "The optional source registry contains metadata only");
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
