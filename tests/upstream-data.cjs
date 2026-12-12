const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function tarFile(name, text) {
  const header = Buffer.alloc(512);
  Buffer.from(name).copy(header, 0);
  Buffer.from(text.length.toString(8).padStart(11, "0") + "\0").copy(header, 124);
  header[156] = 48;
  return Buffer.concat([
    header,
    Buffer.from(text),
    Buffer.alloc((512 - (text.length % 512)) % 512),
    Buffer.alloc(1024),
  ]);
}
const sha = "a".repeat(40),
  root = path.resolve(__dirname, "..");
require(path.join(root, "extension/evidence/dataset-format.js"));
const originalFetch = global.fetch;
let relevantFiles = [];
let downloaded = 0;
let dataDate = "2026-11-20";
const archive = tarFile(
  "repo/Acme/1. Thirty Days.csv",
  "URL,Frequency\nhttps://leetcode.com/problems/two-sum/,12.5\n",
);
global.fetch = async (url) => {
  const value = String(url);
  if (value.includes("/compare/"))
    return new Response(JSON.stringify({ status: "ahead", files: relevantFiles }));
  if (value.includes("/tarball/")) {
    downloaded++;
    return new Response(archive, { status: 200 });
  }
  if (value.endsWith("/commits?per_page=1")) return new Response(JSON.stringify([{ sha }]));
  if (value.includes("/commits?"))
    return new Response(
      JSON.stringify([{ commit: { committer: { date: dataDate+"T00:00:00Z" } } }]),
    );
  if (value.endsWith("/contents/LICENSE-CONTENT.md?ref="+sha)) return new Response("changed terms");
  if (value.includes("/repos/liquidslr/leetcode-company-wise-problems"))
    return new Response(JSON.stringify({ default_branch: "main", sha }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  throw new Error("unexpected request " + value);
};
(async () => {
  try {
    require(path.join(root, "extension/evidence/upstream-data.js"));
    const snapshot = {
      schemaVersion: 1,
      source: {
        name: "Test",
        url: "https://github.com/liquidslr/leetcode-company-wise-problems/tree/" + sha,
        origin: "Test",
        updated: "2026-01-01",
        license: "Test",
        frequencyUnit: "score",
      },
      problems: { "two-sum": { Acme: { "30d": 12.5 } } },
    };
    const same = await FreeCodeUpstreamData.refresh(snapshot, sha);
    assert.strictEqual(
      same,
      snapshot,
      "unchanged parsed data keeps the existing snapshot and timestamp",
    );
    const changed = await FreeCodeUpstreamData.refresh(
      { ...snapshot, problems: { "two-sum": { Acme: { all: 1 } } } },
      sha,
    );
    assert.deepEqual(JSON.parse(JSON.stringify(changed.problems)), {
      "two-sum": { Acme: { "30d": 12.5 } },
    });
    assert.equal(changed.schemaVersion, 1);
    await assert.rejects(() => FreeCodeUpstreamData.refresh(snapshot, "main"), /exact lowercase/);
    const before = downloaded;
    relevantFiles = [{ filename: "README.md", status: "modified" }];
    assert.strictEqual(await FreeCodeUpstreamData.refresh(snapshot, "b".repeat(40)), snapshot);
    assert.equal(downloaded, before, "documentation-only commits skip the archive");
    relevantFiles = [{ filename: "Acme/1. Thirty Days.csv", status: "modified" }];
    const fresh = await FreeCodeUpstreamData.refresh(snapshot, "b".repeat(40));
    assert.equal(fresh.source.updated, "2026-11-20");
    assert.ok(fresh.source.url.endsWith("b".repeat(40)));
    const latest = await FreeCodeUpstreamData.head(snapshot);
    assert.equal(latest.sha, sha);
    dataDate = "2026-02-29";
    const invalid = await FreeCodeUpstreamData.refresh(snapshot, "b".repeat(40));
    assert.equal(invalid.source.updated, snapshot.source.updated, "Invalid history dates cannot advance the cutoff");
    const pin = require("../datasets/trueinterview-source.json");
    const bank = {...snapshot, source:{...snapshot.source,
      url:`https://github.com/${pin.repository}/tree/${pin.revision}`}};
    relevantFiles = [{filename:"LICENSE-CONTENT.md",status:"modified"}];
    await assert.rejects(() => FreeCodeUpstreamData.refresh(bank,sha), /content license has changed/);
  } finally {
    global.fetch = originalFetch;
  }
  console.log(
    "Public upstream refreshes use exact SHA archives, bounded parsing, and normalized CSV windows.",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
