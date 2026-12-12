// Build one local index while retaining the source and time basis of each listing.
(() => {
  "use strict";
  // Keep original snapshots (including their revision metadata) for updates.
  // The validated index only needs normalized sources and problem rows.
  const snapshotsOf=document=>document?.schemaVersion===2 ? document.snapshots : [document];
  const asDocument=snapshots=>snapshots.length===1 ? snapshots[0] : {schemaVersion:2,snapshots};
  function index(document) {
    const inputs=snapshotsOf(document);
    if (!Array.isArray(inputs) || inputs.length<1 || inputs.length>8) throw new Error("Select between one and eight company datasets.");
    const snapshots=inputs.map(input=>globalThis.FreeCodeDatasetFormat.validate(input));
    const sources=snapshots.map(snapshot=>snapshot.source);
    if (new Set(sources.map(source=>source.url)).size!==sources.length) throw new Error("The same source was selected twice.");
    const combined=snapshots.length>1;
    const rows=new Map(), uniqueCompanies=new Set();
    let associations=0;
    for (const {source,problems} of snapshots) {
      for (const [slug,companies] of Object.entries(problems)) {
        if (!rows.has(slug)) rows.set(slug,{companies:Object.create(null),recency:Object.create(null),recencyInfo:Object.create(null),sources:[],names:new Map()});
        const row=rows.get(slug);
        row.sources.push(source);
        for (const [company,windows] of Object.entries(companies)) {
          const key=combined ? company.toLowerCase().replace(/[\s_-]+/g," ") : company.toLowerCase();
          const name=row.names.get(key) || company;
          if (!row.names.has(key)) {
            row.names.set(key,name);
            uniqueCompanies.add(key);
            associations++;
          }
          const score=globalThis.FreeCodeDatasetFormat.recency(windows,source.updated);
          const priorUpdated=row.recencyInfo[name]?.updated || "";
          if (!Object.hasOwn(row.companies,name) || score>row.recency[name] ||
              (score===row.recency[name] && source.updated>priorUpdated)) {
            row.companies[name]=windows;
            row.recency[name]=score;
            row.recencyInfo[name]=globalThis.FreeCodeDatasetFormat.recencyInfo(windows,source.updated);
          }
        }
      }
    }
    for(const row of rows.values()) delete row.names;
    const metadata={source:sources[0],problems:rows.size,companies:uniqueCompanies.size,associations};
    if(combined) metadata.sources=sources;
    return {rows,metadata};
  }
  globalThis.FreeCodeDatasetCollection={index,snapshotsOf,asDocument};
})();
