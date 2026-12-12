const assert = require("node:assert/strict");
require("../extension/evidence/search.js");

const search = async signal => {
  const reports = {};
  await FreeCodeSearchPosts({title:"Two Sum", slug:"two-sum", signal,
    code:"private editor buffer", onProvider:report=>{reports[report.provider]=report;}});
  return reports;
};
const json = (data,options) => new Response(JSON.stringify(data),options);
const web = "Web index (Mwmbl)";

(async()=>{
  const requests=[];
  const hit={url:"https://example.org/1",title:"Example",content:"My interview"};
  global.fetch=async (url,options)=>{
    requests.push({url,options});
    if(url.hostname==="api.github.com")return json({items:[],incomplete_results:true});
    if(url.hostname==="api.pullpush.io")return json({data:[]});
    const results=[hit,hit,{...hit,url:"http://example.org/"},{...hit,url:"https://user@example.org/"}];
    while(results.length<21)results.push({...hit,url:"https://example.org/"+results.length});
    return json({results});
  };
  const reports=await search();
  assert.deepEqual(requests.map(r=>r.url.host).sort(),["api.github.com","api.mwmbl.org","api.pullpush.io"]);
  for(const {url,options} of requests){
    assert.equal(url.protocol,"https:");
    assert.match(url.searchParams.get("q"),/Two Sum/);
    assert(!decodeURIComponent(url.href).includes("private"));
    assert.equal(options.body,undefined);
    assert.equal(options.credentials,"omit");
    assert.equal(options.referrerPolicy,"no-referrer");
    assert.deepEqual(options.headers,{Accept:"application/json"});
    assert(options.signal instanceof AbortSignal);
  }
  assert.equal(reports.Reddit.status,"ok");
  assert.equal(reports["GitHub Issues"].status,"partial");
  assert.equal(reports[web].status,"partial");
  assert.equal(reports[web].screened,20);
  assert.equal(reports[web].posts.length,17);
  assert(reports[web].posts.every(post=>post.snippetOnly));

  const account={title:"Amazon phone screen",id:"a",subreddit:"leetcode",author:"Jane",
    html_url:"https://example.org/report",user:{login:"Jane"},created_utc:1};
  const post=(title,body)=>({...account,title,body,selftext:body});
  const exact=post(account.title,"My interviewer asked me to solve https://leetcode.com/problems/two-sum/.");
  const candidates=[exact,post("Preparing for the Amazon interview",exact.body),
    post(account.title,"I was asked a different problem."),post("LeetCode","Two Sum")];
  global.fetch=async url=>{
    if(url.hostname==="api.github.com")return json({items:[...candidates,{...exact,pull_request:{}}]});
    if(url.hostname==="api.pullpush.io")return json({data:[...candidates,exact]});
    return json({results:[]});
  };
  const matches=await search();
  assert.deepEqual(matches.Reddit.posts.map(item=>item.author),["u/Jane"]);
  assert.equal(matches.Reddit.posts[0].date,"1970-01-01T00:00:01.000Z");
  assert.deepEqual(matches["GitHub Issues"].posts.map(item=>item.author),["Jane"]);

  global.fetch=async()=>json({}, {status:503});
  const failed=await search();
  assert.equal(failed[web].message,"Web index returned HTTP 503.");
  assert.equal(failed.Reddit.message,"Request failed (503).");
  global.fetch=async()=>json({}, {headers:{"Content-Length":"1000001"}});
  for(const result of Object.values(await search()))assert.match(result.message,/too large/);

  // Drive timeouts and user cancellation separately, without wall-clock waits.
  const delays=[];
  global.fetch=(_, {signal})=>new Promise((_,reject)=>{
    signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
  });
  const original=global.setTimeout;
  try {
    global.setTimeout=(callback,ms)=>{delays.push(ms);queueMicrotask(callback);};
    for(const result of Object.values(await search()))assert.equal(result.message,"Request timed out.");
    assert.deepEqual(delays.sort((a,b)=>a-b),[8000,10000,15000]);
  } finally {global.setTimeout=original;}
  const controller=new AbortController();
  const pending=search(controller.signal);
  controller.abort();
  await assert.rejects(pending,{name:"AbortError"});
  await assert.rejects(search(controller.signal),{name:"AbortError"});
  console.log("Search providers enforce private requests, size limits, timeouts and cancellation.");
})().catch(error=>{console.error(error);process.exitCode=1;});
