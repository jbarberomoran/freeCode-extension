// A release must keep the same Safari identity and leave toolbar placement to the browser.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const manifest = require("../extension/manifest.json");
for (const key of ["action", "browser_action", "page_action"]) {
  assert(!Object.hasOwn(manifest,key), "Unexpected toolbar action: "+key);
}
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const project = read("safari/freeCode/freeCode.xcodeproj/project.xcproj");
const ids = [...project.matchAll(/"PRODUCT_BUNDLE_IDENTIFIER":\s*"([^"]+)"/g)].map(match=>match[1]);
assert.deepEqual(ids, ["com.interviewdesk.practice", "com.interviewdesk.practice.Extension"]);
assert(!read("safari/freeCode/freeCode Extension/Info.plist").includes("SFSafariToolbarItem"));
console.log("Toolbar configuration and Safari update identity verified.");
