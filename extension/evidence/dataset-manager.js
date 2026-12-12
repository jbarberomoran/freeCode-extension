(() => {
  "use strict";
  const file=document.getElementById("file"), libraries=document.getElementById("libraries"), remove=document.getElementById("remove");
  const status=document.getElementById("status"), current=document.getElementById("current");
  const api=globalThis.browser || globalThis.chrome;
  const frequency=document.getElementById("update-frequency");
  const updateStatus=document.getElementById("update-status");
  const frequencyKey="freecodeDatasetUpdateFrequency", statusKey="freecodeDatasetUpdateStatus";
  let preference="daily", latest={}, settingsRevision=0;
  function paintSettings(){
    frequency.value=preference;
    const details=[];
    if(preference==="off") details.push("Automatic checks are off.");
    if(latest.lastChecked) details.push("Last checked "+new Date(latest.lastChecked).toLocaleString()+".");
    if(latest.lastUpdated) details.push("Data updated "+new Date(latest.lastUpdated).toLocaleString()+".");
    if(latest.error) details.push("The last check failed. Your saved data is still available.");
    if(!details.length) details.push("Waiting for the first check.");
    updateStatus.textContent=details.join(" ");
  }
  function applySettings(data){
    if(Object.hasOwn(data,frequencyKey)) preference=["weekly","off"].includes(data[frequencyKey]) ? data[frequencyKey] : "daily";
    if(Object.hasOwn(data,statusKey)) latest=data[statusKey] || {};
    paintSettings();
  }
  api.storage.onChanged.addListener((changes,area)=>{
    if(area!=="local" || !(frequencyKey in changes || statusKey in changes))return;
    settingsRevision++;
    applySettings(Object.fromEntries(Object.entries(changes).map(([key,change])=>[key,change.newValue])));
  });
  async function loadSettings(){
    const revision=settingsRevision;
    try {
      const data=await api.storage.local.get([frequencyKey,statusKey]);
      if(revision===settingsRevision)applySettings(data);
      else return loadSettings();
      frequency.disabled=false;
    }catch{updateStatus.textContent="Could not read the update settings.";}
  }
  frequency.onchange=async()=>{
    const next=frequency.value;
    frequency.disabled=true;
    try {
      await api.storage.local.set({[frequencyKey]:next});
      preference=next;
      paintSettings();
    }catch{
      frequency.value=preference;
      updateStatus.textContent="Could not save the update frequency.";
    }finally{frequency.disabled=false;}
  };
  loadSettings();
  function show(metadata) {
    remove.hidden=remove.parentElement.hidden=!metadata;
    current.textContent="No imported dataset.";
    if(!metadata)return;
    const mode=metadata.supplemental ? "Alongside built-in data" : "Imported data only";
    current.textContent=mode+" · "+metadata.problems.toLocaleString()+" problems · "+metadata.companies.toLocaleString()+" companies";
    const list=document.createElement("ul");
    list.className="attribution";
    for (const source of metadata.sources || [metadata.source]) {
      const row=document.createElement("li"), date=document.createElement("time");
      date.dateTime=date.textContent=source.updated;
      const link=document.createElement("a");
      link.href=source.url;link.target="_blank";link.rel="noopener noreferrer";
      link.textContent=source.name;
      row.append(link,date);
      list.append(row);
    }
    current.append(list);
  }
  async function change(task,success) {
    file.disabled=libraries.disabled=remove.disabled=true;
    status.textContent="";
    try {show(await task());status.textContent=success;}
    catch(error){status.textContent=error.message || "Could not update the local dataset.";}
    finally {file.value=libraries.value="";file.disabled=libraries.disabled=remove.disabled=false;}
  }
  function importFiles(input) {
    const selected=Array.from(input.files);
    if (!selected.length) return;
    const supplemental=input===libraries;
    change(async()=>{
      if (selected.length>8 || selected.reduce((size,item)=>size+item.size,0)>20*1024*1024) throw new Error("Select up to eight datasets totaling at most 20 MiB.");
      const snapshots=[];
      // Read one archive at a time, all before the IndexedDB transaction.
      for(const item of selected) {
        if(supplemental && /\.(?:tar\.gz|tgz)$/i.test(item.name))
          snapshots.push(await globalThis.FreeCodeUpstreamData.localArchive(item));
        else {
          if(supplemental && !/\.json$/i.test(item.name))
            throw new Error("Choose a .json file or a reviewed .tar.gz or .tgz archive.");
          try {snapshots.push(JSON.parse(await item.text()));}
          catch {throw new Error("Choose a valid freeCode JSON file.");}
        }
      }
      const collection=globalThis.FreeCodeDatasetCollection;
      const data=supplemental ? collection.additional(snapshots,await globalThis.FreeCodeBundledDataset.snapshots()) : collection.asDocument(snapshots);
      return globalThis.FreeCodeDatasetStore.replace(data,{supplemental});
    },supplemental ? "Local sources added." : "Dataset imported.");
  }
  for(const input of [file,libraries])input.addEventListener("change",()=>importFiles(input));
  remove.onclick=()=>change(()=>globalThis.FreeCodeDatasetStore.clear(),"Dataset removed.");
  globalThis.FreeCodeDatasetStore.read().then(({metadata})=>show(metadata))
    .catch(()=>{current.textContent="Could not read local storage.";}).finally(()=>{file.disabled=libraries.disabled=false;});
})();
