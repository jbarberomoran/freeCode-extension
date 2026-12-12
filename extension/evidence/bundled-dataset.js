// Only the updateable part of the shipped index has a browser-side cache.
// Release-pinned rows must remain available with a 2.0.6 cache, even offline.
(() => {
  "use strict";
  const api=globalThis.browser || globalThis.chrome;
  const collection=globalThis.FreeCodeDatasetCollection;
  let loading;
  const index=parts=>parts.length ? collection.index(collection.asDocument(parts)) : null;

  async function load() {
    if (!loading) loading=(async () => {
      const response=await fetch(api.runtime.getURL("evidence/company-dataset.json"));
      if (!response.ok) throw new Error("No bundled company dataset is available.");
      const inputs=collection.snapshotsOf(await response.json());
      const updateable=inputs.filter(part=>!part.bundledOnly);
      const pinned=index(inputs.filter(part=>part.bundledOnly));
      const live=index(updateable);
      return {inputs,updateable,pinned,live};
    })().catch(error => { loading=undefined; throw error; });
    return loading;
  }

  function row(bank,slug) {
    return {metadata:{...bank.metadata,bundled:true},...(bank.rows.get(slug) || {companies:{},sources:[]})};
  }

  async function read(slug,automatic) {
    let bank;
    try { bank=await load(); }
    catch(error) {
      if (automatic?.metadata) return automatic;
      throw error;
    }
    const {live,pinned,updateable}=bank;
    let current=live && row(live,slug);
    if (automatic?.metadata) {
      const cached=automatic.metadata.source;
      const active=updateable.find(part=>part.source.name===cached?.name);
      // Older custom installations may have a complete automatic bank of their own.
      if (!active) return automatic;
      if (cached.updated>=active.source.updated) current=automatic;
    }
    if (!pinned) return current;
    const fixed=row(pinned,slug);
    return current ? collection.alongside(fixed,current) : fixed;
  }

  async function snapshots({updatesOnly=false}={}) {
    const {inputs,updateable}=await load();
    return updatesOnly ? updateable : inputs;
  }
  globalThis.FreeCodeBundledDataset={read,snapshots};
})();
