/* Strict offline import format for public company-frequency snapshots. */
(() => {
  "use strict";
  const MAX_BYTES=20*1024*1024, MAX_PROBLEMS=50000, MAX_COMPANIES_PER_PROBLEM=500,
    MAX_FIGURES=250000;
  // In display order. A null frequency still means the company was listed.
  const WINDOWS={
    "30d":{label:"Last 30 days",days:30},
    "90d":{label:"Last 3 months",days:90},
    "180d":{label:"Last 6 months",days:180},
    "365d":{label:"Last year",days:365},
    olderThan180d:{label:"Older than 6 months"},
    all:{label:"All time"}
  };
  const windowOrder=Object.keys(WINDOWS);
  const UNITS=new Set(["percent","score","count","unreported"]);
  const RESERVED=new Set(["__proto__","prototype","constructor"]);
  const plain=value=>value!==null && typeof value==="object" && !Array.isArray(value) &&
    (Object.getPrototypeOf(value)===Object.prototype || Object.getPrototypeOf(value)===null);
  const fail=message=>{throw new TypeError("Invalid company dataset: "+message);};
  const text=(value,field,maximum=180)=>{
    if(typeof value!=="string" || !value || value.length>maximum || /[\u0000-\u001f\u007f]/.test(value) || value!==value.trim())
      fail(field+" must be a trimmed, printable string");
    return value;
  };
  const safeKey=(value,field,maximum=180)=>{
    const result=text(value,field,maximum);
    if(RESERVED.has(result))fail(field+" uses a reserved key");
    return result;
  };
  const url=value=>{
    const result=text(value,"source.url",2048);
    let parsed;
    try {parsed=new URL(result);} catch {fail("source.url must be an HTTPS URL");}
    if(parsed.protocol!=="https:" || parsed.username || parsed.password || parsed.hash)fail("source.url must be a clean HTTPS URL");
    return parsed.href;
  };
  function validDate(value) {
    if(typeof value!=="string")return false;
    const parsed=new Date(value+"T00:00:00Z");
    return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0,10)===value;
  }
  const date=value=>{
    if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))fail("source.updated must be YYYY-MM-DD");
    if(!validDate(value))fail("source.updated is not a calendar date");
    return value;
  };
  function figure(value,unit,path) {
    if(value===null)return null;
    if(unit==="unreported")fail(path+" must be null when frequencyUnit is unreported");
    if(typeof value!=="number" || !Number.isFinite(value) || value<0 || value>1e9)fail(path+" must be a finite non-negative number");
    if(unit==="percent" && value>100)fail(path+" cannot exceed 100 percent");
    if(unit==="count" && !Number.isInteger(value))fail(path+" must be an integer count");
    return value;
  }
  function validate(document) {
    if(!plain(document))fail("document must be an object");
    let serialized;
    try {serialized=JSON.stringify(document);} catch {fail("document cannot be serialized");}
    if(new TextEncoder().encode(serialized).byteLength>MAX_BYTES)fail("document exceeds 20 MiB");
    if(document.schemaVersion!==1)fail("schemaVersion must be 1");
    if(!plain(document.source) || !plain(document.problems))fail("source and problems must be objects");
    const source={
      name:text(document.source.name,"source.name"), url:url(document.source.url),
      origin:text(document.source.origin,"source.origin",500), updated:date(document.source.updated),
      license:text(document.source.license,"source.license"),
      frequencyUnit:text(document.source.frequencyUnit,"source.frequencyUnit",20)
    };
    if(!UNITS.has(source.frequencyUnit))fail("source.frequencyUnit is unsupported");
    const problems=Object.create(null);
    let figures=0;
    const entries=Object.entries(document.problems);
    if(!entries.length)fail("snapshot contains no problems");
    if(entries.length>MAX_PROBLEMS)fail("too many problems");
    for(const [rawSlug,companies] of entries) {
      const slug=safeKey(rawSlug,"problem slug",160).toLowerCase();
      if(rawSlug!==slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))fail("problem slug is invalid");
      if(!plain(companies))fail("companies for "+slug+" must be an object");
      const normalized=Object.create(null), rows=Object.entries(companies);
      const companyCasefold=new Set();
      if(rows.length>MAX_COMPANIES_PER_PROBLEM)fail("too many companies for "+slug);
      for(const [rawCompany,windows] of rows) {
        const company=safeKey(rawCompany,"company",160);
        const folded=company.toLocaleLowerCase("en-US");
        if(companyCasefold.has(folded))fail("company case conflict for "+slug);
        companyCasefold.add(folded);
        if(!plain(windows))fail("windows for "+company+" must be an object");
        const output=Object.create(null);
        for(const [window,value] of Object.entries(windows)) {
          if(!Object.hasOwn(WINDOWS,window))fail("unsupported time window "+window);
          figures++;
          if(figures>MAX_FIGURES)fail("too many frequency figures");
          output[window]=figure(value,source.frequencyUnit,slug+"/"+company+"/"+window);
        }
        if(!Object.keys(output).length)fail("company "+company+" has no time window");
        normalized[company]=output;
      }
      if(!Object.keys(normalized).length)fail("problem "+slug+" has no companies");
      problems[slug]=normalized;
    }
    return {source,problems};
  }
  function observedAt(updated) {
    if(typeof updated!=="string")return null;
    const month=updated.match(/^(\d{4})-(\d{2})$/);
    if(month) {
      const year=Number(month[1]), index=Number(month[2]);
      if(index<1 || index>12)return null;
      return Date.UTC(year,index,0);
    }
    if(!/^\d{4}-\d{2}-\d{2}$/.test(updated))return null;
    const parsed=Date.parse(updated+"T00:00:00Z");
    return Number.isFinite(parsed) ? parsed : null;
  }
  function firstWindow(windows) {
    return plain(windows) ? windowOrder.find(key=>Object.hasOwn(windows,key)) : undefined;
  }
  function windowForAge(days) {
    if(days<0)return null;
    return windowOrder.find(key=>WINDOWS[key].days>=days) || "olderThan180d";
  }
  function recency(windows,updated) {
    const window=firstWindow(windows);
    if(!window || window==="all")return 0;
    if(window==="olderThan180d")return 1;
    // Without a date, rank by window alone. With a date, compare the lower
    // bounds of the reporting windows across snapshots.
    const observed=observedAt(updated);
    return observed===null ? windowOrder.length-1-windowOrder.indexOf(window)
      : observed-WINDOWS[window].days*86400000;
  }
  function recencyInfo(windows,updated) {
    const window=firstWindow(windows);
    if(!window)return {window:"unknown",label:"Time period unavailable",updated:null};
    return {window,label:WINDOWS[window].label,updated:observedAt(updated)===null ? null : updated};
  }
  function sourceCandidates(data) {
    const candidates=[];
    const add=source=>{
      if(!plain(source) || observedAt(source.updated)===null)return;
      const key=String(source.url || "")+"\u0000"+source.updated;
      if(!candidates.some(item=>item.key===key))candidates.push({key,updated:source.updated});
    };
    if(Array.isArray(data?.sources))data.sources.forEach(add);
    else if(Array.isArray(data?.metadata?.sources))data.metadata.sources.forEach(add);
    else add(data?.metadata?.source);
    return candidates;
  }
  // Old IndexedDB records contain a score but not the source selected for each
  // company. Recover the date only when the record leaves one defensible
  // candidate. New records carry recencyInfo directly.
  function companyRecencyInfo(data,name) {
    const windows=data?.companies?.[name];
    const stored=data?.recencyInfo?.[name];
    if(stored && Object.hasOwn(WINDOWS,stored.window) && (stored.updated===null || observedAt(stored.updated)!==null))
      return {window:stored.window,label:WINDOWS[stored.window].label,updated:stored.updated || null};
    const base=recencyInfo(windows,null);
    const candidates=sourceCandidates(data);
    if(candidates.length===1)return {...base,updated:candidates[0].updated};
    const score=data?.recency?.[name];
    if(!Number.isFinite(score))return base;
    const attributable=candidates.filter(source=>recency(windows,source.updated)===score);
    const dates=[...new Set(attributable.map(source=>source.updated))];
    return {...base,updated:dates.length===1 ? dates[0] : null};
  }
  function rankCompanies(companies,updated,recencyOverrides) {
    return Object.keys(companies || {}).sort((left,right)=>{
      const leftOverride=recencyOverrides?.[left], rightOverride=recencyOverrides?.[right];
      const leftScore=Number.isFinite(leftOverride) ? leftOverride : recency(companies[left],updated);
      const rightScore=Number.isFinite(rightOverride) ? rightOverride : recency(companies[right],updated);
      return rightScore-leftScore || left.localeCompare(right,"en-US");
    });
  }
  function groupCompanies(data) {
    const groups=new Map();
    for(const name of Object.keys(data.companies || {})) {
      const {window,label,updated}=companyRecencyInfo(data,name);
      if(!groups.has(window))groups.set(window,{label,companies:[]});
      groups.get(window).companies.push({name,updated});
    }
    const result=[];
    for(const window of [...windowOrder,"unknown"]) {
      const group=groups.get(window);
      if(!group)continue;
      group.companies.sort((a,b)=>(b.updated || "").localeCompare(a.updated || "") || a.name.localeCompare(b.name,"en-US"));
      result.push(group);
    }
    return result;
  }
  globalThis.FreeCodeDatasetFormat={validate,validDate,windowForAge,recency,recencyInfo,companyRecencyInfo,rankCompanies,groupCompanies};
})();
