// Build one local index while retaining the source and time basis of each listing.
(() => {
  "use strict";
  // Keep original snapshots (including their revision metadata) for updates.
  // The validated index only needs normalized sources and problem rows.
  const snapshotsOf=document=>document?.schemaVersion===2 ? document.snapshots : [document];
  const asDocument=snapshots=>snapshots.length===1 ? snapshots[0] : {schemaVersion:2,snapshots};
  function checkedInputs(inputs) {
    if (!Array.isArray(inputs) || inputs.length<1 || inputs.length>8)
      throw new Error("Select between one and eight company datasets.");
    return inputs;
  }
  function additional(files,bundled) {
    // Older four-source exports also contain TrueInterview. Keep the browser's
    // updatable copy even when the export references a different revision.
    const identity=snapshot=>{
      const url=snapshot?.source?.url;
      if(typeof url!=="string")throw new Error("Missing dataset source URL.");
      const repo=url.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/tree\/[a-f0-9]{40}$/i);
      return repo ? repo[1].toLowerCase() : url;
    };
    const installed=new Set(bundled.map(identity));
    const inputs=checkedInputs(files.flatMap(file=>checkedInputs(snapshotsOf(file))));
    const extras=inputs.filter(item=>!installed.has(identity(item)));
    if(!extras.length)throw new Error("These sources are already included.");
    if(new Set(extras.map(identity)).size!==extras.length)throw new Error("The same source was selected twice.");
    return asDocument(extras);
  }
  function newRow() {
    return {companies:Object.create(null),recency:Object.create(null),recencyInfo:Object.create(null),sources:[],names:new Map()};
  }
  // Imports and cached rows follow the same tie-breaks. A duplicate listing is
  // never another interview report or another vote for a company.
  function add(row,company,windows,updated,combined) {
    const key=combined ? company.toLowerCase().replace(/[\s_-]+/g," ") : company.toLowerCase();
    const name=row.names.get(key) || company;
    row.names.set(key,name);
    const score=globalThis.FreeCodeDatasetFormat.recency(windows,updated);
    const priorUpdated=row.recencyInfo[name]?.updated || "";
    if (!Object.hasOwn(row.companies,name) || score>row.recency[name] ||
        (score===row.recency[name] && updated>priorUpdated)) {
      row.companies[name]=windows;
      row.recency[name]=score;
      row.recencyInfo[name]=globalThis.FreeCodeDatasetFormat.recencyInfo(windows,updated);
    }
    return key;
  }
  // Only combine the requested problem. Keep the two banks independent so
  // later automatic updates take effect without rewriting local imports.
  function alongside(local,base) {
    if (!Object.keys(local.companies).length) return base;
    if (!Object.keys(base.companies).length) return local;
    const row=newRow(), sources=new Map();
    for (const record of [local,base]) {
      for (const source of record.sources || [record.metadata.source]) sources.set(source.url,source);
      for (const [name,windows] of Object.entries(record.companies)) {
        const {updated}=globalThis.FreeCodeDatasetFormat.companyRecencyInfo(record,name);
        add(row,name,windows,updated,true);
      }
    }
    delete row.names;
    row.sources=[...sources.values()];
    return row;
  }
  function index(document) {
    const inputs=checkedInputs(snapshotsOf(document));
    const snapshots=inputs.map(input=>globalThis.FreeCodeDatasetFormat.validate(input));
    const sources=snapshots.map(snapshot=>snapshot.source);
    if (new Set(sources.map(source=>source.url)).size!==sources.length) throw new Error("The same source was selected twice.");
    const combined=snapshots.length>1;
    const rows=new Map(), uniqueCompanies=new Set();
    let associations=0;
    for (const {source,problems} of snapshots) {
      for (const [slug,companies] of Object.entries(problems)) {
        if (!rows.has(slug)) rows.set(slug,newRow());
        const row=rows.get(slug);
        row.sources.push(source);
        for (const [company,windows] of Object.entries(companies)) {
          uniqueCompanies.add(add(row,company,windows,source.updated,combined));
        }
      }
    }
    for(const row of rows.values()) {associations+=row.names.size;delete row.names;}
    const metadata={source:sources[0],problems:rows.size,companies:uniqueCompanies.size,associations};
    if(combined) metadata.sources=sources;
    return {rows,metadata};
  }
  globalThis.FreeCodeDatasetCollection={index,snapshotsOf,asDocument,alongside,additional};
})();
