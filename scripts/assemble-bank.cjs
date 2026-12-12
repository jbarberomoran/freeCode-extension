// Use the browser's bounded archive reader and CSV normalization for release data too.
// The parent process verifies the complete output before writing it into the extension.
const fs = require("node:fs");
const path = require("node:path");
const registry = require("../extension/evidence/upstreams.json");
const live = require("../datasets/trueinterview-bank.json");
require("../extension/evidence/dataset-format.js");
require("../extension/evidence/dataset-collection.js");
require("../extension/evidence/upstream-data.js");

async function assemble(folder) {
  const snapshots = [];
  for (const entry of registry) {
    const owner = entry.repository.split("/")[0];
    if (!/^[a-z0-9_-]+$/i.test(owner)) throw new Error("Invalid archive owner");
    const archive = path.join(folder, owner + ".tar.gz");
    if (fs.statSync(archive).size > 16 * 1024 * 1024) throw new Error("Archive too large for " + owner);
    const data = await FreeCodeUpstreamData.localArchive(fs.readFileSync(archive), [entry]);
    snapshots.push({...data, bundledOnly:true});
  }
  snapshots.push(live);
  const bank = {schemaVersion:2, snapshots};
  FreeCodeDatasetCollection.index(bank);
  process.stdout.write(JSON.stringify(bank) + "\n");
}

assemble(process.argv[2]).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
