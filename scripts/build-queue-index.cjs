#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const evidencePath = path.resolve(__dirname, "..", "extension", "evidence");
const titles = require("./problem-titles.json");
require(path.join(evidencePath, "reports.js"));
require(path.join(evidencePath, "classifier.js"));
const index = {};
for (const [slug, reports] of Object.entries(globalThis.FreeCodeReviewedReports)) {
  const sources = reports.map(source => ({...source, origin:"curated", direct:true, reviewed:true}));
  for (const group of globalThis.FreeCodeEvidenceClassifier.summarize(sources)) {
    if (group.level !== "High") continue;
    const title = titles[slug];
    if (!title) throw new Error("Missing problem title: " + slug);
    const exact = group.sources.filter(source => source.match === "Named problem" && source.direct);
    const rows = index[group.company] ||= [];
    rows.push({slug, title, level:group.level, sources:exact.map(({title,url,match,author,date}) => ({title,url,match,author,...(date ? {date} : {})}))});
  }
}
for (const rows of Object.values(index)) {
  rows.sort((a,b) => b.sources.length-a.sources.length || a.title.localeCompare(b.title));
}
const json = JSON.stringify(index, null, 2) + "\n";
if (process.argv.includes("--print")) {
  process.stdout.write(json);
} else {
  fs.writeFileSync(path.join(evidencePath, "queue-index.json"), json);
  console.log(Object.fromEntries(Object.entries(index).map(([name,rows]) => [name,rows.length])));
}
