// Read a rights-cleared, project-maintained snapshot shipped with the extension.
// The file is optional while a release has no approved source. Imported snapshots
// are selected by background.js before this fallback is consulted.
(() => {
  "use strict";
  const api=globalThis.browser || globalThis.chrome;
  const file="evidence/company-dataset.json";
  let loading;

  async function load() {
    if (!loading) loading=(async () => {
      const response=await fetch(api.runtime.getURL(file));
      if (!response.ok) throw new Error("No bundled company dataset is available.");
      const snapshot=await response.json();
      const bank=globalThis.FreeCodeDatasetCollection.index(snapshot);
      bank.metadata.bundled=true;
      return {bank,snapshot};
    })().catch(error => { loading=undefined; throw error; });
    return loading;
  }

  async function read(slug) {
    const {bank:{rows,metadata}}=await load();
    return {metadata,...(rows.get(slug) || {companies:{},sources:[]})};
  }

  async function snapshots() {
    const {snapshot}=await load();
    return snapshot.schemaVersion===2 ? snapshot.snapshots : [snapshot];
  }
  globalThis.FreeCodeBundledDataset={read,snapshots};
})();
