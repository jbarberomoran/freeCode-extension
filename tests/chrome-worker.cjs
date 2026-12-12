#!/usr/bin/env node
/* Offline Chrome-MV3 worker smoke test for a generated freeCode unpacked build. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("node:assert/strict");

const root = path.resolve(process.argv[2] || "");
if (!fs.existsSync(path.join(root, "service-worker.js"))) {
  throw new Error("usage: node tests/chrome-worker.cjs UNPACKED_EXTENSION_DIRECTORY");
}
const listeners = [];
const store = {freecodeDatasetUpdateFrequency:"off"};
const manifest = JSON.parse(fs.readFileSync(path.join(root,"manifest.json")));
if (manifest.action) throw new Error("The packaged extension declares a toolbar action");
const shared = require("../extension/manifest.json");
assert.deepEqual(manifest, {...shared, background:{service_worker:"service-worker.js", type:"classic"}},
  "Chrome and Safari differ only in their background entry point");
const imports = [];
const chrome = {
  alarms: {get:async()=>undefined,clear:async()=>false,create:async()=>{},onAlarm:{addListener(){}}},
  storage: { onChanged:{addListener(){}}, local: {
    get: async key => typeof key === "string" ? {[key]: store[key]} : {...store},
    set: async values => Object.assign(store, values)
  }},
  runtime: {id:"test",getURL: name => "chrome-extension://test/" + name, onMessage: {addListener: listener => listeners.push(listener)}}
};
const context = vm.createContext({
  console, chrome, globalThis: null, AbortController, DOMException, URLSearchParams,
  fetch: async () => new Response("{}",{status:503}),
  setTimeout, clearTimeout, URL, Object, Map, Set, Date, Promise,
  String, Array, Math, RegExp, Error, Response, TextDecoder, ReadableStream
});
context.globalThis = context;
context.importScripts = (...scripts) => {
  for (const script of scripts) {
    imports.push(script);
    vm.runInContext(fs.readFileSync(path.join(root, script), "utf8"), context, {filename: script});
  }
};
vm.runInContext(fs.readFileSync(path.join(root, "service-worker.js"), "utf8"), context, {filename: "service-worker.js"});
assert.deepEqual(imports.filter(file=>shared.background.scripts.includes(file)),shared.background.scripts);

const sender = {id:"test",url:"https://leetcode.com/problems/daily-temperatures/"};
function message(request,origin=sender) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const reply = value => { if (!settled) { settled = true; resolve(value); } };
    for (const listener of listeners) {
      const result = listener(request, origin, reply);
      assert(result===undefined || result===true, "Older Chrome versions require an explicit async response channel");
      if (result && typeof result.then === "function") result.then(reply, reject);
      else if (result !== true && result !== undefined) reply(result);
    }
    setTimeout(() => { if (!settled) reject(new Error("no runtime reply")); }, 500);
  });
}

(async () => {
  const toggle = enabled => ({type:"freecode-set-autocomplete",enabled});
  const rejected = (request,origin) => {
    for(const listener of listeners)
      assert.equal(listener(request,origin,()=>assert.fail("Unexpected reply")),undefined);
  };
  for(const origin of [
    null, {...sender,id:"other"}, {id:"test",url:"http://leetcode.com/"},
    {id:"test",url:"https://leetcode.com.example.org/",tab:{url:sender.url}}, {id:"test",url:"not a URL"}
  ]) {
    rejected(toggle(false),origin);
    rejected({type:"freecode:dataset",slug:"two-sum"},origin);
    rejected({type:"freecode:evidence",problem:{slug:"two-sum",title:"Two Sum"}},origin);
  }
  rejected(toggle("false"),sender);
  rejected({type:"freecode:dataset",slug:"../two-sum"},sender);
  rejected({type:"unrelated"},sender);
  assert.equal(store.jbcodeCppEnabled,undefined);
  // A failed write in one tab must not block the next tab's change.
  const writes=[];
  const save=chrome.storage.local.set;
  let fail;
  chrome.storage.local.set=async values=>{
    writes.push(values.jbcodeCppEnabled);
    if(writes.length===1)await new Promise((_,reject)=>{fail=reject;});
    return save(values);
  };
  const first=message(toggle(true),{id:"test",url:"https://www.leetcode.com/problems/lru-cache/"}),
    next=message(toggle(false),{id:"test",tab:{url:sender.url}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(writes,[true],"Setting writes from multiple tabs are serialized");
  fail(new Error("Storage unavailable"));
  assert.equal((await first).error,"Storage unavailable");
  assert.equal((await next).enabled,false);
  assert.deepEqual(writes,[true,false]);
  chrome.storage.local.set=save;
  const off = await message({type: "freecode-set-autocomplete", enabled: false});
  const on = await message({type: "freecode-set-autocomplete", enabled: true});
  const report = await message({type: "freecode:evidence", problem: {slug: "daily-temperatures", title: "Daily Temperatures"}});
  const result = {listeners: listeners.length, off, on,
    stored: store.jbcodeCppEnabled, groups: report.groups.map(group => ({company: group.company, level: group.level, sources: group.sources.length}))};
  console.log(JSON.stringify(result, null, 2));
  if (off?.enabled !== false || on?.enabled !== true || store.jbcodeCppEnabled !== true || !report.groups.length) process.exitCode = 1;
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
