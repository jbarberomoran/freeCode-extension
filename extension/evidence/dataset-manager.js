(() => {
  "use strict";
  const file=document.getElementById("file"), remove=document.getElementById("remove");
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
    current.textContent=metadata ? (metadata.sources || [metadata.source]).map(source=>source.name+" · "+source.updated).join(", ")+" · "+
      metadata.problems.toLocaleString()+" problems · "+metadata.companies.toLocaleString()+" companies" : "No imported dataset.";
    const attribution=document.getElementById("attribution");
    attribution.replaceChildren();
    attribution.hidden=!metadata;
    for (const source of metadata?.sources || (metadata ? [metadata.source] : [])) {
      const link=document.createElement("a");
      link.href=source.url;link.target="_blank";link.rel="noopener noreferrer";
      link.textContent=source.name;
      attribution.append(link,document.createTextNode(" · "+source.origin+" · "+source.license),document.createElement("br"));
    }
    remove.hidden=!metadata;
    remove.parentElement.hidden=!metadata;
  }
  async function change(task,success) {
    file.disabled=remove.disabled=true;
    status.textContent="";
    try {show(await task());status.textContent=success;}
    catch(error){status.textContent=error.message || "Could not update the local dataset.";}
    finally {file.value="";file.disabled=remove.disabled=false;}
  }
  file.addEventListener("change",()=>{
    const selected=Array.from(file.files);
    if (!selected.length) return;
    change(async()=>{
      if (selected.length>8 || selected.reduce((size,item)=>size+item.size,0)>20*1024*1024) throw new Error("Select up to eight datasets totaling at most 20 MiB.");
      const snapshots=await Promise.all(selected.map(async item=>JSON.parse(await item.text())));
      return globalThis.FreeCodeDatasetStore.replace(snapshots.length===1 ? snapshots[0] : {schemaVersion:2,snapshots});
    },"Dataset imported.");
  });
  remove.onclick=()=>change(()=>globalThis.FreeCodeDatasetStore.clear(),"Dataset removed.");
  globalThis.FreeCodeDatasetStore.read().then(({metadata})=>show(metadata))
    .catch(()=>{current.textContent="Could not read local storage.";}).finally(()=>{file.disabled=false;});
})();
