const assert=require("node:assert/strict");
global.browser={runtime:{getURL:path=>"chrome-extension://test/"+path},storage:{local:{get:async()=>({}),set:async()=>{}},onChanged:{addListener(){},removeListener(){}}}};
require("../extension/evidence/catalog.js");
require("../extension/evidence/classifier.js");
require("../extension/evidence/web-index.js");
require("../extension/evidence/search.js");

const repair=global.FreeCodeText.repair;
assert.equal(repair("AmazonÂ·SDEÂ Interview"),"Amazon·SDE Interview");
assert.equal(repair("JosÃ© â€” rÃ©sumÃ©"),"José — résumé");
assert.equal(repair("Zoë · García"),"Zoë · García","real Unicode names remain unchanged");
assert.equal(repair("https://example.test/a?x=Ã©"),"https://example.test/a?x=Ã©","URLs remain byte-for-byte untouched");
assert.equal(repair("D\u00e2\u20ac\u2122Angelo \u00e2\u20ac\u201c \u00c3\u2026ngstr\u00c3\u00b6m"),"D\u2019Angelo \u2013 \u00c5ngstr\u00f6m");
assert.equal(repair("\u00c2ngela, S\u00e3o Paulo"),"\u00c2ngela, S\u00e3o Paulo");
const classified=global.FreeCodeEvidenceClassifier.classifyPost({title:"AmazonÂ·Interview",body:"I was asked Two Sum at AmazonÂ during my phone screen.",url:"https://example.test/Ã©",author:"JosÃ©"},{slug:"two-sum",title:"Two Sum"});
assert.equal(classified[0].title,"Amazon·Interview");
assert.equal(classified[0].author,"José");
assert.equal(classified[0].url,"https://example.test/Ã©","classifier preserves URLs");
let requested="";
global.fetch=async url=>{requested=String(url);const data={results:[{url:"https://example.test/Ã©",title:"BloombergÂ·SSE",content:"JosÃ© â€” interview"}]};return new Response(JSON.stringify(data));};
(async()=>{
  const result=await global.FreeCodeSearchWebIndex({title:"Two Sum"});
  assert.equal(result.posts[0].title,"Bloomberg·SSE");
  assert.equal(result.posts[0].body,"José — interview");
  assert.equal(result.posts[0].url,"https://example.test/%C3%83%C2%A9","URL parsing, not repair, determines the URL value");
  assert(requested.includes("Two+Sum")||requested.includes("Two%20Sum"));
  const stored=global.FreeCodeCatalog.validate({slug:"two-sum",company:"JosÃ©Â·Co",level:"High",sources:[
    {title:"AÂ·B",author:"MarÃ­a",match:"Named problem",direct:true,url:"https://a.test/Ã©"},
    {title:"C",author:"RenÃ©",match:"Named problem",direct:true,url:"https://b.test/Ã©"}
  ]});
  assert.equal(stored.company,"José·Co");
  assert.equal(stored.sources[0].url,"https://a.test/%C3%83%C2%A9");
  console.log("Text encoding normalization checks passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
