const assert = require("node:assert/strict");
const data = require("./fixtures/reviewed-high.json");
for (const rows of Object.values(data)) {
  assert.equal(new Set(rows.map(row => row.slug)).size, rows.length);
  for (const row of rows) {
    assert.equal(row.level, "High");
    assert.match(row.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(new Set(row.sources.map(s => s.author?.trim().toLowerCase()).filter(Boolean)).size >= 2);
    for (const source of row.sources) assert.equal(new URL(source.url).protocol, "https:");
  }
}
// Retain the former queue's exact high-confidence pairs as an independent
// regression fixture. Derive the actual projection from the public lookup.
async function highMatches(slugs) {
  const byCompany={};
  for(const slug of slugs) {
    for(const {company,level,sources} of await global.FreeCodeCatalog.forProblem(slug)) {
      if(level!=="High")continue;
      const exact=sources.filter(source=>source.match==="Named problem" && source.direct);
      (byCompany[company] ||= []).push({slug,level,sources:exact.map(({title,url,match,author,date})=>
        ({title,url,match,...(author ? {author} : {}),...(date ? {date} : {})}))});
    }
  }
  return byCompany;
}
const discoveries = {
  "jbcodeStrong:Amazon:lru-cache": {
    slug:"lru-cache", title:"LRU Cache", company:"Amazon", level:"High",
    sources:[
      {title:"Old source",url:"https://example.test/a?utm_source=test",match:"Named problem",author:"A"},
      {title:"Duplicate source",url:"https://example.test/a",match:"Named problem",author:"A"},
      {title:"Second source",url:"https://example.test/a2",match:"Named problem",author:"B"}
    ]
  },
  "freecodeStrong:NewCo:word-break": {
    slug:"word-break", title:"Word Break", company:"NewCo", level:"High",
    sources:[
      {title:"Independent report",url:"https://example.test/b",match:"Named problem",author:"B"},
      {title:"Second independent report",url:"https://example.test/b2",match:"Named problem",author:"C"}
    ]
  },
  "freecodeStrong:Wrong:word-break": {slug:"word-break",title:"Word Break",company:"NewCo",level:"High",sources:[{url:"https://example.test/nope"}]},
  "freecodeStrong:Bad:bad slug": {slug:"bad slug",title:"Bad",company:"Bad",level:"High",sources:[{url:"https://example.test/bad"}]}
};
let includeDiscoveries=false;
global.browser = {
  runtime:{getURL:value=>"extension://freecode/"+value},
  storage:{local:{
    async get(keys){
      if(!includeDiscoveries)return {};
      if(keys===null)return {...discoveries};
      const list=Array.isArray(keys)?keys:[keys];
      return Object.fromEntries(list.map(key=>[key,discoveries[key]]));
    },
    async set(values){Object.assign(discoveries,values);}
  }}
};
let fetches=0;
global.fetch = async () => {fetches++;throw new Error("offline");};
require("../extension/evidence/reports.js");
require("../extension/evidence/classifier.js");
require("../extension/evidence/catalog.js");
(async()=>{
  // The full set of reviewed reports alone must reproduce every bundled group,
  // including variants, source order, URLs, dates and exact confidence levels.
  for(const [slug,reports] of Object.entries(global.FreeCodeReviewedReports)){
    const reviewed=reports.map(item=>({...item,origin:"curated",direct:true,reviewed:true,provider:"Reviewed report"}));
    const expected=global.FreeCodeEvidenceClassifier.summarize(reviewed);
    assert.deepEqual(await global.FreeCodeCatalog.forProblem(slug),
      global.FreeCodeCatalog.mergeGroups(expected,[]),slug);
  }
  assert.deepEqual(await global.FreeCodeCatalog.forProblem("constructor"),[]);
  assert.deepEqual(await global.FreeCodeCatalog.forProblem("bad slug"),[]);
  const expectedHigh=Object.fromEntries(Object.entries(data).map(([company,rows])=>
    [company,rows.map(({title,...match})=>match)]));
  assert.deepEqual(await highMatches(Object.keys(global.FreeCodeReviewedReports)),expectedHigh,
    "Exact sources and all high-confidence pairs must match the reviewed fixture");
  assert.equal(fetches,0,"Reviewed matches require no second resource");
  includeDiscoveries=true;
  const candidate=discoveries["freecodeStrong:NewCo:word-break"];
  discoveries["freecodeStrong:Mismatch:word-break"]={...candidate,company:"OtherCo"};
  discoveries["freecodeStrong:OtherCo:other-problem"]={...candidate,company:"OtherCo"};
  discoveries["prefix:OtherCo:word-break"]={...candidate,company:"OtherCo"};
  assert.deepEqual(await global.FreeCodeCatalog.forProblem("other-problem"),[],"Key and payload must agree");
  discoveries["freecodeStrong:TestCo:unrelated"]={
    get sources(){assert.fail("Do not validate another problem's saved evidence");}
  };
  assert.equal(global.FreeCodeEvidenceClassifier.reportMonth("2026-12-06T18:24:00Z"),"2026-12");
  assert.equal(global.FreeCodeEvidenceClassifier.reportMonth("Nov 2019"),"2019-11");
  assert.equal(global.FreeCodeEvidenceClassifier.reportMonthLabel("2026-12"),"Dec 2026");
  assert.equal(global.FreeCodeEvidenceClassifier.reportMonth("catalog revision 2026-12-06"),"");
  const lru = await global.FreeCodeCatalog.forProblem("lru-cache");
  const amazon = lru.find(group=>group.company==="Amazon");
  assert(amazon, "bundled Amazon match is visible in Matches on cold start");
  assert.equal(amazon.sources.filter(source=>source.reviewed).length,3,"A legacy discovery augments the three reviewed sources");
  assert.equal(amazon.level,"High");
  assert.equal(amazon.sources.filter(source=>source.url==="https://example.test/a").length,1,"stored sources are deduplicated");
  const wordBreak = await global.FreeCodeCatalog.forProblem("word-break");
  assert.deepEqual(wordBreak.map(group=>group.company),["NewCo"],"validated discoveries are visible in Matches immediately");
  const companies = await highMatches(new Set(Object.values(discoveries).map(row=>row.slug)));
  assert(companies.NewCo.some(entry=>entry.slug==="word-break"),"discoveries remain in the high-confidence company projection");
  await global.FreeCodeCatalog.mergeDiscovery({slug:"word-break",title:"Word Break",company:"NewCo",level:"High",sources:[
    {title:"Later report",url:"https://example.test/c",match:"Named problem",author:"C"},
    {title:"Later independent report",url:"https://example.test/c2",match:"Named problem",author:"D"}
  ]});
  const merged = await global.FreeCodeCatalog.forProblem("word-break");
  assert(merged[0].sources.length>=4,"new discoveries preserve prior stored evidence");
  const combined=global.FreeCodeCatalog.mergeGroups([{company:"NewCo",level:"Moderate",sources:[{title:"Live",url:"https://example.test/d",match:"Named problem"}]}],merged);
  assert.equal(combined[0].level,"High","catalog high confidence is retained when live search is weaker or fails");
  const dated=global.FreeCodeCatalog.validate({slug:"word-break",title:"Word Break",company:"DateCo",level:"High",sources:[
    {title:"Dated report",url:"https://example.test/date-a",match:"Named problem",author:"D",date:"January 6, 2026"},
    {title:"Undated report",url:"https://example.test/date-b",match:"Named problem",author:"E",date:"imported 2026-12-06"}
  ]});
  assert.equal(dated.sources[0].date,"2026-01","source-reported dates are stored at month precision");
  assert.equal("date" in dated.sources[1],false,"catalog revision timestamps do not become report dates");
  const filled=global.FreeCodeCatalog.mergeGroups([{company:"DateCo",level:"Moderate",sources:[
    {title:"Cached report",url:"https://example.test/cached?utm_source=old",match:"Named problem"}
  ]}],[{company:"DateCo",level:"High",sources:[
    {title:"Verified report",url:"https://example.test/cached",match:"Named problem",date:"2026-02"}
  ]}]);
  assert.equal(filled[0].sources.length,1,"a refreshed report URL stays deduplicated");
  assert.equal(filled[0].sources[0].date,"2026-02","a verified report month fills a cached source with no date");
  const refreshed=global.FreeCodeEvidenceClassifier.summarize([
    {company:"DateCo",title:"Cached report",url:"https://example.test/refreshed",match:"Named problem",direct:true,author:"D",origin:"live"},
    {company:"DateCo",title:"Verified report",url:"https://example.test/refreshed?utm_source=search",match:"Named problem",direct:true,author:"D",origin:"live",date:"2026-03-11T12:00:00Z"}
  ]);
  assert.equal(refreshed[0].sources.length,1,"classifier deduplicates a refreshed canonical source URL");
  assert.equal(refreshed[0].sources[0].date,"2026-03","classifier retains a newer verified month for that source");
  console.log("Bundled and stored catalog consistency passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
