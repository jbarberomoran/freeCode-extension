#!/usr/bin/env node
/* Offline Chrome-MV3 worker smoke test for a generated freeCode unpacked build. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(process.argv[2] || "");
if (!fs.existsSync(path.join(root, "service-worker.js"))) {
  throw new Error("usage: node tests/chrome-worker.cjs UNPACKED_EXTENSION_DIRECTORY");
}
const listeners = [];
const store = {freecodeDatasetUpdateFrequency:"off"};
const manifest = JSON.parse(fs.readFileSync(path.join(root,"manifest.json")));
if (manifest.action) throw new Error("The packaged extension declares a toolbar action");
const chrome = {
  alarms: {get:async()=>undefined,clear:async()=>false,create:async()=>{},onAlarm:{addListener(){}}},
  storage: { onChanged:{addListener(){}}, local: {
    get: async key => typeof key === "string" ? {[key]: store[key]} : {...store},
    set: async values => Object.assign(store, values)
  }},
  runtime: {id:"test",getURL: name => "chrome-extension://test/" + name, onMessage: {addListener: listener => listeners.push(listener)}}
};
const context = vm.createContext({
  console, chrome, browser: chrome, globalThis: null,
  fetch: async url => String(url) === "chrome-extension://test/evidence/queue-index.json"
    ? new Response(fs.readFileSync(path.join(root,"evidence/queue-index.json"), "utf8"))
    : new Response("{}",{status:503}),
  setTimeout, clearTimeout, URL, Object, Map, Set, Date, Promise,
  String, Array, Math, RegExp, Error, Response, TextDecoder, ReadableStream
});
context.globalThis = context;
context.importScripts = (...scripts) => {
  for (const script of scripts) {
    vm.runInContext(fs.readFileSync(path.join(root, script), "utf8"), context, {filename: script});
  }
};
vm.runInContext(fs.readFileSync(path.join(root, "service-worker.js"), "utf8"), context, {filename: "service-worker.js"});

function message(request) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const reply = value => { if (!settled) { settled = true; resolve(value); } };
    for (const listener of listeners) {
      const result = listener(request, {id:"test",url:"https://leetcode.com/problems/daily-temperatures/"}, reply);
      if (result && typeof result.then === "function") result.then(reply, reject);
      else if (result !== true && result !== undefined) reply(result);
    }
    setTimeout(() => { if (!settled) reject(new Error("no runtime reply")); }, 500);
  });
}

(async () => {
  const off = await message({type: "freecode-set-autocomplete", enabled: false});
  const on = await message({type: "freecode-set-autocomplete", enabled: true});
  const report = await message({type: "freecode:evidence", problem: {slug: "daily-temperatures", title: "Daily Temperatures"}});
  const result = {listeners: listeners.length, off, on,
    stored: store.jbcodeCppEnabled, groups: report.groups.map(group => ({company: group.company, level: group.level, sources: group.sources.length}))};
  console.log(JSON.stringify(result, null, 2));
  if (off?.enabled !== false || on?.enabled !== true || store.jbcodeCppEnabled !== true || !report.groups.length) process.exitCode = 1;
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
