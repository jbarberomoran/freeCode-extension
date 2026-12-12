// The manager and background share an extension-origin database. LeetCode pages
// only receive the metadata and rows for the problem they requested.
(() => {
  "use strict";
  const DATABASE_VERSION=2;
  let opening;
  function database() {
    if (!opening) opening = new Promise((resolve,reject) => {
      const request = indexedDB.open("freecode-company-dataset",DATABASE_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("index")) request.result.createObjectStore("index");
        if (!request.result.objectStoreNames.contains("automatic")) request.result.createObjectStore("automatic");
      };
      request.onerror = () => { opening=undefined; reject(request.error); };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {db.close(); opening=undefined;};
        resolve(db);
      };
    });
    return opening;
  }

  async function readFrom(storeName,slug) {
    const db = await database();
    return new Promise((resolve,reject) => {
      const tx=db.transaction(storeName,"readonly"), store=tx.objectStore(storeName);
      const meta=store.get("#metadata"), row=slug ? store.get(slug) : null;
      tx.oncomplete=()=>{
        const metadata=meta.result || null;
        // Existing installations store the original single-source rows directly.
        const record=metadata?.indexedRows ? row?.result : {companies:row?.result};
        resolve({metadata,companies:record?.companies || {},sources:record?.sources,recency:record?.recency,recencyInfo:record?.recencyInfo});
      };
      tx.onabort=()=>reject(tx.error || new Error("Dataset read failed"));
    });
  }

  async function saveTo(storeName,data,extraMetadata={},sourceSnapshots) {
    const rows=data?.rows || [];
    const metadata=data ? {...data.metadata,...extraMetadata,indexedRows:true} : null;
    const db=await database();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,"readwrite"), store=tx.objectStore(storeName);
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(tx.error || new Error("Dataset update interrupted"));
      try {
        store.clear();
        if (metadata) store.put(metadata,"#metadata");
        if (sourceSnapshots) store.put({snapshots:sourceSnapshots,revisions:extraMetadata.upstreamRevisions || {}},"#sources");
        for (const [slug,problem] of rows) store.put(problem,slug);
      } catch (error) {tx.abort(); reject(error);}
    });
    const api=globalThis.browser || globalThis.chrome;
    // The database commit succeeds independently of notifying other tabs.
    try {await api.storage.local.set({freecodeDatasetRevision:crypto.randomUUID()});}
    catch (error) {console.warn("Could not notify open freeCode panels of the dataset change.",error);}
    return metadata;
  }
  const read=slug=>readFrom("index",slug);
  const readAutomatic=slug=>readFrom("automatic",slug);
  async function readAutomaticSources() {
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("automatic","readonly"), store=tx.objectStore("automatic"), record=store.get("#sources");
      tx.oncomplete=()=>resolve(record.result || {snapshots:[],revisions:{}});
      tx.onabort=()=>reject(tx.error || new Error("Automatic dataset source read failed"));
    });
  }
  // The mode comes from the options page, never from a field in an imported file.
  const replace=(document,{supplemental=false}={})=>
    saveTo("index",globalThis.FreeCodeDatasetCollection.index(document),{supplemental});
  const replaceAutomatic=(document,metadata={})=>{
    const snapshots=globalThis.FreeCodeDatasetCollection.snapshotsOf(document);
    return saveTo("automatic",globalThis.FreeCodeDatasetCollection.index(document),{...metadata,automatic:true},snapshots);
  };
  const clear=()=>saveTo("index",null);
  const clearAutomatic=()=>saveTo("automatic",null);
  globalThis.FreeCodeDatasetStore={read,readAutomatic,readAutomaticSources,replace,replaceAutomatic,clear,clearAutomatic};
})();
