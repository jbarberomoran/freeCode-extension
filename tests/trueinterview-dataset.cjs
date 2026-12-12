const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const crypto=require("node:crypto");
const {execFileSync,spawnSync}=require("node:child_process");

const root=path.resolve(__dirname,"..");
const pinned=require("../datasets/trueinterview-source.json");
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),"freecode-trueinterview-"));
try {
  const csv=path.join(temporary,"questions.csv");
  const mapping=path.join(temporary,"mapping.json");
  const output=path.join(temporary,"dataset.json");
  fs.writeFileSync(mapping,JSON.stringify({schemaVersion:1,mappings:[
    {slug:"two-sum",title:"Two Sum",url:"https://leetcode.com/problems/two-sum/"}
  ]}));
  fs.writeFileSync(csv,[
    "slug,title,format,difficulty,companies,topics,tags,rounds,levels,reported,report_count,has_solution,access_tier,url,added_at",
    "source-two-sum,Two Sum,algorithm,easy,Acme,,,,,2026-10,3,True,free,https://trueinterview.io/questions/source-two-sum,2026-12-05T00:00:00+00:00",
    "same-problem,Two Sum,algorithm,easy,Example; Multi,,,,,2026-10,3,True,free,https://trueinterview.io/questions/same-problem,2026-12-05T00:00:00+00:00",
    "old-report,Two Sum,algorithm,easy,Old,,,,,2025-01-05,3,True,free,https://trueinterview.io/questions/old-report,2026-12-05T00:00:00+00:00",
    "unknown-date,Two Sum,algorithm,easy,Unknown,,,,,,3,True,free,https://trueinterview.io/questions/unknown-date,2026-12-05T00:00:00+00:00",
    "different-task,Two Sum,ai-coding,easy,Should Skip,,,,,,9,True,free,https://trueinterview.io/questions/different-task,2026-12-05T00:00:00+00:00",
    "unknown,Unknown Algorithm,algorithm,easy,Should Skip,,,,,,1,True,free,https://trueinterview.io/questions/unknown,2026-12-05T00:00:00+00:00"
  ].join("\n")+"\n");
  const bytes=fs.readFileSync(csv);
  const checksum=crypto.createHash("sha256").update(bytes).digest("hex");
  const driver=`import importlib.util,json,sys; from pathlib import Path; spec=importlib.util.spec_from_file_location("source",sys.argv[1]); source=importlib.util.module_from_spec(spec); spec.loader.exec_module(source); Path(sys.argv[4]).write_text(json.dumps(source.build(Path(sys.argv[2]),Path(sys.argv[3]),sys.argv[5]),sort_keys=True))`;
  execFileSync("python3",["-c",driver,path.join(root,"scripts/build-trueinterview.py"),csv,mapping,output,checksum]);
  const snapshot=JSON.parse(fs.readFileSync(output,"utf8"));
  assert.equal(snapshot.source.updated,pinned.updated);
  assert.equal(snapshot.source.url,`https://github.com/${pinned.repository}/tree/${pinned.revision}`);
  assert(snapshot.source.license.includes(pinned.contentLicense));
  const rejected=spawnSync("python3",[path.join(root,"scripts/build-trueinterview.py"),csv,
    "--mapping",mapping,"--output",path.join(temporary,"unreviewed.json")],{encoding:"utf8"});
  assert.notEqual(rejected.status,0);
  assert.match(rejected.stderr,/CSV bytes do not match/,"The CLI always verifies the pinned CSV checksum");
  assert(!fs.existsSync(path.join(temporary,"unreviewed.json")));
  assert.equal(snapshot.source.frequencyUnit,"unreported");
  assert.deepEqual(snapshot.problems,{"two-sum":{
    Acme:{"90d":null,all:null},Example:{all:null},Multi:{all:null},Old:{all:null,olderThan180d:null},Unknown:{all:null}
  }});
  assert(!JSON.stringify(snapshot).includes("report_count"));
  const badMapping=path.join(temporary,"bad-map.json");
  fs.writeFileSync(badMapping,JSON.stringify({schemaVersion:1,mappings:[
    {slug:"two-sum",title:"Two Sum",url:"https://leetcode.com/problems/not-two-sum/"}
  ]}));
  assert.notEqual(spawnSync("python3",["-c",driver,path.join(root,"scripts/build-trueinterview.py"),csv,badMapping,path.join(temporary,"bad.json"),checksum]).status,0);
  assert.notEqual(spawnSync("python3",["-c",driver,path.join(root,"scripts/build-trueinterview.py"),csv,mapping,path.join(temporary,"wrong-source.json"),"0".repeat(64)]).status,0);
} finally {fs.rmSync(temporary,{recursive:true,force:true});}

console.log("TrueInterview source generation keeps reviewed algorithm-title listings without per-company figures and adds conservative row-level recency only where attributable.");
