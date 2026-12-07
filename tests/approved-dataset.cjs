const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {execFileSync}=require("node:child_process");
const root=fs.mkdtempSync(path.join(os.tmpdir(),"freecode-approved-"));
const cwd=path.resolve(__dirname,"..");
try {
  const repo=path.join(root,"upstream"),company=path.join(repo,"Example");
  fs.mkdirSync(company,{recursive:true});
  fs.writeFileSync(path.join(company,"5. All.csv"),"Difficulty,Title,Frequency,Acceptance Rate,Link,Topics\nEasy,Example,0,70,https://leetcode.com/problems/example/,Array\n");
  const git=(...args)=>execFileSync("git",["-C",repo,...args],{encoding:"utf8"}).trim();
  git("init","-q");git("add",".");git("-c","user.name=QA","-c","user.email=qa@example.invalid","commit","-qm","fixture");
  const config=path.join(root,"approved.json"),output=path.join(root,"snapshot.json");
  const settings={repository:"example/qa",revision:git("rev-parse","HEAD"),permissionUrl:"https://example.org/permission",
    source:{name:"Synthetic source",origin:"QA fixture",license:"Test data",updated:"2026-01-15",url:"https://example.org/source",frequencyUnit:"percent"}};
  const build=()=>execFileSync("python3",["scripts/build-approved-dataset.py",config,"--checkout",repo,"--output",output],{cwd,stdio:"pipe"});
  fs.writeFileSync(config,JSON.stringify(settings));
  build();
  assert.equal(JSON.parse(fs.readFileSync(output)).problems.example.Example.all,0);
  fs.writeFileSync(config,JSON.stringify({...settings,revision:"0".repeat(40)}));
  assert.throws(build,/revision differs/);
  assert.deepEqual(fs.readFileSync(path.join(cwd,"LICENSE")),fs.readFileSync(path.join(cwd,"extension/LICENSE")));
  console.log("Approved-source pipeline, revision pin and packaged license passed.");
} finally {fs.rmSync(root,{recursive:true,force:true});}
