// A release must keep the same Safari identity and leave toolbar placement to the browser.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const manifest = require("../extension/manifest.json");
assert.deepEqual(manifest.permissions,["storage","alarms"]);
const pages=["https://leetcode.com/*","https://www.leetcode.com/*"];
assert.deepEqual(manifest.host_permissions,[...pages,"https://api.github.com/*",
  "https://api.mwmbl.org/*","https://api.pullpush.io/*"]);
for(const entry of [...manifest.content_scripts,...manifest.web_accessible_resources])
  assert.deepEqual(entry.matches,pages);
assert.deepEqual(manifest.web_accessible_resources.flatMap(group=>group.resources),
  ["desk.css","icons/bulb-on.svg","icons/bulb-off.svg"]);
assert.deepEqual(manifest.content_scripts.map(entry=>entry.world || "ISOLATED"),["MAIN","ISOLATED"]);
for (const key of ["action", "browser_action", "page_action"]) {
  assert(!Object.hasOwn(manifest,key), "Unexpected toolbar action: "+key);
}
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const project = read("safari/freeCode/freeCode.xcodeproj/project.xcproj");
const settings = key => new Set([...project.matchAll(new RegExp('"'+key+'":\\s*"([^"]+)"','g'))].map(match=>match[1]));
assert.deepEqual(settings("MARKETING_VERSION"),new Set([manifest.version]),"Safari and the web manifest must agree");
assert.equal(settings("CURRENT_PROJECT_VERSION").size,1,"Both Safari targets must share a build number");
assert(Number([...settings("CURRENT_PROJECT_VERSION")][0])>23,"Advance the Safari build number beyond 2.0.6");
assert.deepEqual(settings("ENABLE_APP_SANDBOX"),new Set(["YES"]));
assert.deepEqual(settings("ENABLE_HARDENED_RUNTIME"),new Set(["YES"]));
const ids = [...project.matchAll(/"PRODUCT_BUNDLE_IDENTIFIER":\s*"([^"]+)"/g)].map(match=>match[1]);
assert.deepEqual(ids, ["com.interviewdesk.practice", "com.interviewdesk.practice.Extension"]);
assert(!read("safari/freeCode/freeCode Extension/Info.plist").includes("SFSafariToolbarItem"));
console.log("Toolbar configuration and Safari update identity verified.");
