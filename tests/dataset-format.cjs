const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {execFileSync,spawnSync}=require("node:child_process");
require("../extension/evidence/dataset-format.js");
const {validate}=global.FreeCodeDatasetFormat;
const source={name:"Example public snapshot",url:"https://example.test/snapshot",origin:"public",updated:"2026-12-06",license:"CC-BY-4.0",frequencyUnit:"percent"};
const document={schemaVersion:1,source,problems:{"two-sum":{Amazon:{"30d":83.5,"90d":null,olderThan180d:0},Microsoft:{all:12}}}};
const normalized=validate(document);
assert.equal(Object.getPrototypeOf(normalized.problems),null);
assert.deepEqual({...normalized.problems["two-sum"].Amazon},{"30d":83.5,"90d":null,olderThan180d:0});
for(const [updated,error] of [["2026-01",/must be YYYY-MM-DD/],["2026-02-29",/not a calendar date/]])
  assert.throws(()=>validate({...document,source:{...source,updated}}),error);
assert.equal(validate({...document,source:{...source,updated:"2024-02-29"}}).source.updated,"2024-02-29");
const recencyRows={
  "All only":{all:null},
  "Older listing":{olderThan180d:null},
  "Ninety null":{"90d":null},
  "Thirty Z":{all:1,"30d":0},
  "Thirty A":{"30d":null},
  "Six months":{"180d":1},
  "Year":{"365d":1}
};
// Window precedence is independent of property order and numeric frequency.
const order=["30d","90d","180d","365d","olderThan180d","all"];
for(const [age,window] of [[-1,null],[0,"30d"],[30,"30d"],[31,"90d"],[90,"90d"],
  [91,"180d"],[180,"180d"],[181,"365d"],[365,"365d"],[366,"olderThan180d"]])
  assert.equal(FreeCodeDatasetFormat.windowForAge(age),window);
for(let mask=0;mask<64;mask++){
  const present=order.filter((_,i)=>mask & (1<<i));
  const first=present[0];
  const windows=Object.fromEntries(present.reverse().map(key=>[key,null]));
  const score=first ? 5-order.indexOf(first) : 0;
  assert.equal(FreeCodeDatasetFormat.recency(windows),score);
  assert.equal(FreeCodeDatasetFormat.recencyInfo(windows,"2026-11").window,first || "unknown");
  const dated=score<=1 ? score : Date.UTC(2026,10,30)-parseInt(first,10)*86400000;
  assert.equal(FreeCodeDatasetFormat.recency(windows,"2026-11"),dated);
}
assert.deepEqual(global.FreeCodeDatasetFormat.rankCompanies(recencyRows,"2026-12"),[
  "Thirty A","Thirty Z","Ninety null","Six months","Year","Older listing","All only"
]);
assert(global.FreeCodeDatasetFormat.recency({"30d":null},"2026-12") > global.FreeCodeDatasetFormat.recency({"90d":null},"2026-12"),"a null frequency is still a current listing");
assert(global.FreeCodeDatasetFormat.recency({olderThan180d:null},"2026-12") > global.FreeCodeDatasetFormat.recency({all:null},"2026-12"),"an older listing ranks ahead of all-time-only data");
assert.deepEqual(global.FreeCodeDatasetFormat.rankCompanies(recencyRows,"2026-12",{"All only":Number.MAX_SAFE_INTEGER})[0],"All only","a collection may provide a per-company recency override");
assert.deepEqual(global.FreeCodeDatasetFormat.recencyInfo({"30d":null},"2026-12-06"),{window:"30d",label:"Last 30 days",updated:"2026-12-06"});
assert.deepEqual(global.FreeCodeDatasetFormat.recencyInfo({"90d":null,"30d":null},"2026-12-06"),{window:"30d",label:"Last 30 days",updated:"2026-12-06"});
assert.deepEqual(global.FreeCodeDatasetFormat.recencyInfo({all:null},"not a date"),{window:"all",label:"All time",updated:null});
assert.deepEqual(global.FreeCodeDatasetFormat.recencyInfo({},"2026-12-06"),{window:"unknown",label:"Time period unavailable",updated:null});
const legacySources=[{url:"https://example.test/older",updated:"2025-12-06"},{url:"https://example.test/newer",updated:"2026-12-06"}];
assert.deepEqual(global.FreeCodeDatasetFormat.companyRecencyInfo({companies:{Acme:{"30d":null}},recency:{Acme:global.FreeCodeDatasetFormat.recency({"30d":null},"2026-12-06")},sources:legacySources},"Acme"),{window:"30d",label:"Last 30 days",updated:"2026-12-06"},"a legacy bounded listing recovers its uniquely matching source date");
assert.deepEqual(global.FreeCodeDatasetFormat.companyRecencyInfo({companies:{Acme:{all:null}},recency:{Acme:0},sources:legacySources},"Acme"),{window:"all",label:"All time",updated:null},"an all-time legacy listing cannot attribute one source date");
assert.deepEqual(global.FreeCodeDatasetFormat.companyRecencyInfo({companies:{Acme:{"90d":null}},recencyInfo:{Acme:{window:"90d",label:"ignored",updated:"2026-12-06"}}},"Acme"),{window:"90d",label:"Last 3 months",updated:"2026-12-06"},"new indexed rows retain their selected date");
for(const [name,mutate] of Object.entries({
  emptySnapshot:value=>value.problems={},
  badVersion:value=>value.schemaVersion=2,
  unsafeCompany:value=>Object.defineProperty(value.problems["two-sum"],"__proto__",{value:{"30d":1},enumerable:true}),
  unsafeSlug:value=>Object.defineProperty(value.problems,"constructor",{value:{Amazon:{"30d":1}},enumerable:true}),
  badDate:value=>value.source.updated="2026-02-30",
  httpSource:value=>value.source.url="http://example.test/snapshot",
  percentAbove100:value=>value.problems["two-sum"].Amazon["30d"]=101,
  fractionalCount:value=>{value.source.frequencyUnit="count";value.problems["two-sum"].Amazon["30d"]=1.1;},
  unreportedFigure:value=>{value.source.frequencyUnit="unreported";value.problems["two-sum"].Amazon["30d"]=1;},
  companyCaseConflict:value=>value.problems["two-sum"].amazon={all:1},
  badWindow:value=>value.problems["two-sum"].Amazon.week=1
})){
  const copy=structuredClone(document);mutate(copy);assert.throws(()=>validate(copy),TypeError,name);
}
const oversized={schemaVersion:1,source,problems:{}};
for(let index=0;index<50000;index++)oversized.problems["problem-"+index]={Company:{all:null}};
const started=performance.now();
assert.equal(Object.keys(validate(oversized).problems).length,50000);
assert(performance.now()-started<2000,"representative corpus validation took too long");
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),"freecode-dataset-"));
try {
  const company=path.join(temporary,"Acme");fs.mkdirSync(company);
  const first=path.join(company,"1. Thirty Days.csv");
  const second=path.join(company,"three-months.csv");
  const older=path.join(company,"more-than-six-months.csv");
  const all=path.join(company,"5. All.csv");
  fs.writeFileSync(first,"Difficulty,Title,Frequency,Acceptance Rate,Link,Topics\nEasy,Two Sum,83.5,50,https://leetcode.com/problems/two-sum/description/,Array\nMedium,Word Break,N/A,40,https://leetcode.com/problems/word-break/,DP\n");
  fs.writeFileSync(second,"ID,URL,Title,Frequency %\n1,https://leetcode.com/problems/two-sum/,Two Sum,71\n");
  fs.writeFileSync(older,"ID,URL,Title,Frequency %\n1,https://leetcode.com/problems/two-sum/,Two Sum,0\n");
  fs.writeFileSync(all,"ID,URL,Title,Frequency %\n1,https://leetcode.com/problems/two-sum/,Two Sum,95\n");
  const output=path.join(temporary,"dataset.json");
  const command=[path.join(__dirname,"../scripts/build-dataset.py"),company,"--output",output,"--source-name","Acme public snapshot","--source-url","https://example.test/acme","--origin","Candidate submissions collected by Acme","--updated","2026-12-06","--license","CC-BY-4.0","--frequency-unit","percent"];
  execFileSync("python3",command);
  const converted=validate(JSON.parse(fs.readFileSync(output,"utf8")));
  assert.deepEqual({...converted.problems["two-sum"].Acme},{"30d":83.5,"90d":71,olderThan180d:0,all:95});
  assert.equal(converted.problems["word-break"].Acme["30d"],null);
  const overwrite=spawnSync("python3",command);
  assert.equal(overwrite.status,2,"a snapshot output cannot be overwritten or merged");
  const conflicting=path.join(company,"All.csv");
  fs.writeFileSync(conflicting,"Slug,Frequency\ntwo-sum,1\ntwo-sum,2\n");
  const failed=spawnSync("python3",[path.join(__dirname,"../scripts/build-dataset.py"),conflicting,"--output",path.join(temporary,"conflict.json"),"--source-name","Acme public snapshot","--source-url","https://example.test/acme","--origin","public","--updated","2026-12-06","--license","CC-BY-4.0","--frequency-unit","percent"]);
  assert.equal(failed.status,2,"conflicting duplicate CSV rows must fail");
  const titleOnly=path.join(company,"Title.csv");
  fs.writeFileSync(titleOnly,"Title,Frequency\nTwo Sum,1\n");
  const missingSlug=spawnSync("python3",[path.join(__dirname,"../scripts/build-dataset.py"),titleOnly,"--output",path.join(temporary,"title.json"),"--source-name","Acme public snapshot","--source-url","https://example.test/acme","--origin","public","--updated","2026-12-06","--license","CC-BY-4.0","--frequency-unit","percent","--window","all"]);
  assert.equal(missingSlug.status,2,"titles cannot be used to guess problem slugs");
  const ambiguous=path.join(company,"Ambiguous.csv");
  fs.writeFileSync(ambiguous,"Link,URL,Frequency\nhttps://leetcode.com/problems/two-sum/,https://leetcode.com/problems/two-sum/,1\n");
  const ambiguity=spawnSync("python3",[path.join(__dirname,"../scripts/build-dataset.py"),ambiguous,"--output",path.join(temporary,"ambiguous.json"),"--source-name","Acme public snapshot","--source-url","https://example.test/acme","--origin","public","--updated","2026-12-06","--license","CC-BY-4.0","--frequency-unit","percent","--window","all"]);
  assert.equal(ambiguity.status,2,"ambiguous URL columns must fail without an explicit flag");
  const mismatch=path.join(company,"Mismatch.csv");
  fs.writeFileSync(mismatch,"Slug,Link,Frequency\ntwo-sum,https://leetcode.com/problems/word-break/,1\n");
  const conflict=spawnSync("python3",[path.join(__dirname,"../scripts/build-dataset.py"),mismatch,"--output",path.join(temporary,"mismatch.json"),"--source-name","Acme public snapshot","--source-url","https://example.test/acme","--origin","public","--updated","2026-12-06","--license","CC-BY-4.0","--frequency-unit","percent","--window","all"]);
  assert.equal(conflict.status,2,"a declared slug must agree with its URL");
  const unreported=path.join(company,"unreported.csv");
  fs.writeFileSync(unreported,"Link,Title\nhttps://leetcode.com/problems/two-sum/,Two Sum\n");
  const unreportedOutput=path.join(temporary,"unreported.json");
  execFileSync("python3",[path.join(__dirname,"../scripts/build-dataset.py"),unreported,"--output",unreportedOutput,"--source-name","Acme unreported snapshot","--source-url","https://example.test/acme-unreported","--origin","Candidate submissions collected by Acme","--updated","2026-12-06","--license","CC-BY-4.0","--frequency-unit","unreported","--company","Acme","--window","all"]);
  assert.equal(validate(JSON.parse(fs.readFileSync(unreportedOutput,"utf8"))).problems["two-sum"].Acme.all,null);
} finally {fs.rmSync(temporary,{recursive:true,force:true});}
console.log("Dataset format and offline CSV conversion checks passed.");
