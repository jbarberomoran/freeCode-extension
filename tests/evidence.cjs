const assert = require("node:assert/strict");
let handler;
const stored = {};
global.browser = {runtime:{id:"freecode-test",getURL:path=>"extension://freecode/"+path,onMessage:{addListener(value){handler=value;}}},storage:{local:{async get(keys){
  if(keys===null)return {...stored};
  const names=Array.isArray(keys)?keys:[keys];return Object.fromEntries(names.map(key=>[key,stored[key]]));
},async set(entries){Object.assign(stored,entries);}}}};
function load(file) { require("../extension/evidence/" + file); }
load("reports.js"); load("catalog.js"); load("classifier.js"); load("search.js");
load("dataset-format.js"); load("dataset-collection.js"); load("bundled-dataset.js");
let imported=null;
let automatic=null;
global.FreeCodeDatasetStore={
  read:async()=>imported || ({metadata:null,companies:{}}),
  readAutomatic:async()=>automatic || ({metadata:null,companies:{}})
};
load("background.js");
const response = value => new Response(JSON.stringify(value),{headers:{"content-type":"application/json"}});
const leetCodeSender={id:"freecode-test",url:"https://leetcode.com/problems/two-sum/"};
const message=(value,sender=leetCodeSender)=>handler(value,sender);
(async () => {
  const encoder=new TextEncoder();
  let cancelled=false;
  const chunks=[encoder.encode('{"ok":'),encoder.encode('true}')];
  const streamed=new Response(new ReadableStream({pull(controller){ const chunk=chunks.shift(); if(chunk)controller.enqueue(chunk); else controller.close(); }}));
  assert.deepEqual(await global.FreeCodeReadBoundedJson(streamed,32),{ok:true},"a chunked response below the cap is parsed");
  const oversized=new Response(new ReadableStream({start(controller){controller.enqueue(encoder.encode("12345"));controller.enqueue(encoder.encode("67890"));},cancel(){cancelled=true;}}));
  await assert.rejects(()=>global.FreeCodeReadBoundedJson(oversized,8),/too large/);
  assert(cancelled,"overflowing chunked responses are cancelled before parsing");
  const exact = {title:"Amazon SDE 1 interview", body:"I was asked Two Sum during my Amazon phone screen.", html_url:"https://example.test/report", user:{login:"candidate"}};
  const web = {title:"Amazon technical interview", content:"My Amazon onsite interviewer asked me to solve Two Sum.", url:"https://example.test/web"};
  const catalog=require("./fixtures/reviewed-high.json");
  const bundled={schemaVersion:1,source:{name:"Licensed test dataset",url:"https://example.test/dataset",origin:"Public reports",updated:"2026-12-06",license:"CC-BY-4.0",frequencyUnit:"count"},problems:{"two-sum":{Example:{"30d":0,all:3}}}};
  global.fetch = async url => String(url).includes("company-dataset") ? response(bundled) : String(url).includes("github") ? response({items:[exact],incomplete_results:false}) : String(url).includes("pullpush") ? response({data:[]}) : response({results:[web]});
  const dataset=await message({type:"freecode:dataset",slug:"two-sum"});
  assert.equal(dataset.metadata.source.name,"Licensed test dataset");
  assert.equal(dataset.metadata.bundled,true);
  assert.equal(dataset.companies.Example["30d"],0);
  automatic={metadata:{source:{name:"Updated source"}},companies:{Recent:{all:null}}};
  assert.deepEqual((await message({type:"freecode:dataset",slug:"two-sum"})).companies,automatic.companies);
  imported={metadata:{source:{name:"Private snapshot"}},companies:{Private:{all:4}}};
  const privateDataset=await message({type:"freecode:dataset",slug:"two-sum"});
  assert.equal(privateDataset.metadata.source.name,"Private snapshot","an imported snapshot overrides the bundled fallback");
  assert.deepEqual(privateDataset.companies,{Private:{all:4}});
  imported={metadata:imported.metadata,companies:{}};
  assert.deepEqual((await message({type:"freecode:dataset",slug:"two-sum"})).companies,{},
    "An active private bank masks automatic and bundled rows even when it has no match");
  imported=null;
  automatic={metadata:automatic.metadata,companies:{}};
  assert.deepEqual((await message({type:"freecode:dataset",slug:"two-sum"})).companies,{},
    "An active automatic bank also replaces the entire bundled bank");
  automatic=null;
  // Additional libraries are explicit. A normal import still overrides every slug above.
  const library=(name,updated,companies)=>({schemaVersion:1,
    source:{...bundled.source,name,url:"https://example.test/"+name,updated},
    problems:{"two-sum":companies}});
  const index=FreeCodeDatasetCollection.index({schemaVersion:2,snapshots:[
    library("one","2026-07-12",{Example:{"90d":3},"Acme Inc":{all:null}}),
    library("two","2026-08-27",{"acme-inc":{"30d":1}}),
    library("three","2026-10-20",{Other:{"180d":0}})
  ]});
  const localRow={metadata:{...index.metadata,supplemental:true},...index.rows.get("two-sum")};
  const copy=structuredClone(localRow);
  const read=slug=>message({type:"freecode:dataset",slug});
  imported=localRow;
  const joint=await read("two-sum");
  assert.deepEqual(Object.keys(joint.companies).sort(),["Acme Inc","Example","Other"]);
  assert.equal(joint.recencyInfo.Example.updated,"2026-12-06","Newer built-in reporting wins");
  assert.equal(joint.recencyInfo["Acme Inc"].updated,"2026-08-27");
  assert.equal(joint.companies.Other["180d"],0);
  assert.deepEqual(joint.sources.map(item=>item.name),["one","two","three",bundled.source.name]);
  automatic={metadata:{source:bundled.source},companies:{Recent:{all:null}}};
  const updated=await read("two-sum");
  assert.deepEqual(Object.keys(updated.companies).sort(),["Acme Inc","Example","Other","Recent"]);
  assert.equal(updated.recencyInfo.Example.updated,"2026-07-12","Refreshing the base drops stale rows");
  assert.deepEqual(structuredClone(localRow),copy,"Combining a slug does not mutate stored rows");
  imported={metadata:localRow.metadata,companies:{}};
  assert.deepEqual((await read("two-sum")).companies,automatic.companies,"Missing extras preserve the current base");
  automatic={metadata:{source:bundled.source},companies:{},sources:[]};
  imported=localRow;
  assert.deepEqual((await read("two-sum")).sources,localRow.sources,"Only contributing sources appear");
  imported=automatic=null;
  const known = await global.FreeCodeEvidenceBackground.lookup({slug:"two-sum",title:"Two Sum"},{force:true});
  assert(known.groups.some(group => group.company === "Amazon"));
  assert.equal(known.groups.find(group => group.company === "Amazon").level, "Moderate", "two sources without independent named authors do not claim High confidence");
  assert(known.coverage.length === 3, "three public providers report coverage");
  const daily = await global.FreeCodeEvidenceBackground.lookup({slug:"daily-temperatures",title:"Daily Temperatures"},{force:true});
  const amazon = daily.groups.find(group => group.company === "Amazon");
  assert.equal(amazon.level, "Moderate");
  assert.equal(amazon.sources.length, 2);
  assert.equal(amazon.sources.find(source => source.match === "Variant").direct, true);
  assert(daily.groups.some(group => group.company === "BlackRock"));
  global.fetch = async url => String(url).includes("github") ? response({items:[],incomplete_results:false}) : String(url).includes("pullpush") ? response({data:[]}) : response({results:[]});
  const unknown = await global.FreeCodeEvidenceBackground.lookup({slug:"coin-change",title:"Coin Change"},{force:true});
  assert.equal(unknown.groups.length, 0);
  global.fetch = async () => { throw new Error("offline"); };
  const failing = await global.FreeCodeEvidenceBackground.lookup({slug:"coin-change",title:"Coin Change"},{force:true});
  assert.equal(failing.groups.length, 0); assert.equal(failing.failures.length, 3);
  assert.equal(global.FreeCodeEvidenceBackground.safeProblem({slug:"../../x",title:"x"}).slug,"x");
  assert.equal(await message({type:"other"}),undefined);
  assert.equal(await message({type:"freecode:dataset",slug:"two-sum"},{id:"other",url:"https://leetcode.com/problems/two-sum/"}),undefined,"foreign extensions cannot query local company data");
  assert.equal(await message({type:"freecode:evidence",problem:{slug:"two-sum",title:"Two Sum"}},{id:"freecode-test",url:"http://leetcode.com/problems/two-sum/"}),undefined,"non-HTTPS pages cannot trigger web lookups");
  const problem={slug:"word-break",title:"Word Break"};
  const lookup=force=>message({type:"freecode:evidence",problem,force});
  let release, searches=0;
  global.FreeCodeSearchPosts=async ({onProvider})=>{
    searches++;
    await new Promise(resolve=>{release=resolve;});
    onProvider({provider:"test",status:"ok",posts:[],screened:0});
  };
  const first=lookup(false), second=lookup(false), refresh=lookup(true);
  assert.equal(searches,1);
  release();
  const results=await Promise.all([first,second,refresh]);
  assert.deepEqual(results[1],results[0]);
  assert.deepEqual(await lookup(false),results[0]);
  assert.equal(searches,1);
  const fresh=lookup(true);
  assert.equal(searches,2);
  release();await fresh;
  const now=Date.now;
  const start=now();
  try {
    Date.now=()=>start+10*60*1000;
    const expired=lookup(false);
    assert.equal(searches,3,"A ten-minute-old result is refreshed");
    release();await expired;
  } finally {Date.now=now;}
  let retries=0;
  global.FreeCodeSearchPosts=async ({onProvider})=>{
    retries++;
    onProvider({status:"error",provider:"offline",message:"offline"});
  };
  for(let i=0;i<2;i++)await message({type:"freecode:evidence",problem:{slug:"unknown",title:"Unknown"}});
  assert.equal(retries,2,"Total provider failure is never cached");
  const sources=[
    {title:"Amazon SDE interview",body:"At my Amazon phone screen I was asked Word Break. I discussed dynamic programming.",author:"Jane",url:"https://example.test/jane",date:"2025-08-09T12:00:00Z"},
    {title:"My Amazon interview experience",body:"My interviewer asked me to solve Word Break for the onsite interview, and we discussed recursion over prefixes.",author:"Robin",url:"https://example.test/robin"}
  ];
  global.FreeCodeSearchPosts=async ({onProvider})=>onProvider({status:"ok",provider:"test",posts:sources,screened:2});
  const discovered=await lookup(true);
  assert.equal(discovered.groups.find(group=>group.company==="Amazon").level,"High");
  assert.deepEqual(stored["freecodeStrong:Amazon:word-break"].sources.map(source=>source.author).sort(),["Jane","Robin"]);
  assert.equal(stored["freecodeStrong:Amazon:word-break"].sources.find(source=>source.author==="Jane").date,"2025-08","live provider dates survive a stored high-confidence discovery");
  assert.equal(Object.keys(stored).length,1);
  const saved = stored["freecodeStrong:Amazon:word-break"];
  stored["jbcodeStrong:Amazon:word-break"] = saved;
  delete stored["freecodeStrong:Amazon:word-break"]; // emulate a discovery made before 1.7.1
  for (const status of ["ok", "error"]) {
    global.FreeCodeSearchPosts = async ({onProvider}) => onProvider({status,provider:"offline fixture",posts:[],screened:0});
    const revisited = await lookup(true);
    assert(revisited.groups.some(group => group.company === "Amazon" && group.level === "High"),
      "A catalog link retains its confirmed match after a fresh empty or unavailable search");
  }
  for (const [company, rows] of Object.entries(catalog)) {
    for (const {slug, title} of rows) {
      const evidence = await message({type:"freecode:evidence",problem:{slug,title}});
      assert(evidence.groups.some(group => group.company === company && group.level === "High"), company + " / " + slug);
    }
  }
  console.log("Evidence background verified for reviewed exact reports, an uncatalogued problem, and provider failures.");
})().catch(error => { console.error(error); process.exitCode = 1; });
