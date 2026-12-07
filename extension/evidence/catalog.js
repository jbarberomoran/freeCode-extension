/* Shared, validated high-confidence catalog for problem matches. */
(() => {
  "use strict";
  const api = globalThis.browser || globalThis.chrome;
  // Repair only recognizable UTF-8-as-Windows-1252 fragments at external-text boundaries.
  // URLs and editor code never pass through this function.
  const windows1252="\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f"+
                    "\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178";
  const continuation="[\\u0080-\\u00bf"+windows1252+"]";
  const garbled=new RegExp("[\\u00c2\\u00c3]"+continuation+"|\\u00e2"+continuation+"{2}","g");
  const byteOf=char=>char.charCodeAt(0)<=255 ? char.charCodeAt(0) : 128+windows1252.indexOf(char);
  function repairText(value) {
    if (typeof value!=="string") return "";
    if (!/[\u00c2\u00c3\u00e2]/.test(value) || /^[a-z][a-z\d+.-]*:\/\//i.test(value)) return value;
    return value.replace(garbled, fragment=>{
      const bytes=Uint8Array.from(fragment,byteOf);
      try {return new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
      catch {return fragment;}
    });
  }
  globalThis.FreeCodeText={repair:repairText};
  const DISCOVERY_PREFIXES = ["freecodeStrong:", "jbcodeStrong:"];
  let bundledPromise;
  const slugOf = value => String(value || "").toLowerCase().trim();
  const validSlug = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  const text = (value, maximum = 180) => typeof value === "string" ? repairText(value).replace(/\s+/g, " ").trim().slice(0, maximum) : "";
  const titleFor = slug => slug.split("-").map(word => word ? word[0].toUpperCase() + word.slice(1) : "").join(" ");
  function sourceUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password) return "";
      url.hash = "";
      for (const key of [...url.searchParams.keys()]) if (/^(utm_|ref$|fbclid$)/i.test(key)) url.searchParams.delete(key);
      return url.href;
    } catch { return ""; }
  }
  function source(value) {
    const url = sourceUrl(value?.url);
    if (!url) return null;
    const {date:rawDate,...sourceValue}=value || {};
    const date=globalThis.FreeCodeEvidenceClassifier?.reportMonth?.(rawDate) || "";
    return {...sourceValue, title:text(value.title || "Interview report"), url, match:text(value.match, 40), author:text(value.author, 80),
      ...(date ? {date} : {}), direct:value?.direct !== false, snippetOnly:Boolean(value?.snippetOnly), reviewed:Boolean(value?.reviewed)};
  }
  function sources(values) {
    const unique = new Map();
    for (const value of Array.isArray(values) ? values : []) {
      const normalized = source(value);
      if (!normalized) continue;
      const prior=unique.get(normalized.url);
      if (!prior) unique.set(normalized.url, normalized);
      else if (!prior.date && normalized.date) unique.set(normalized.url,{...prior,date:normalized.date});
    }
    return [...unique.values()];
  }
  function row(value, fallbackCompany = "") {
    const slug = slugOf(value?.slug);
    const company = text(value?.company || fallbackCompany, 100);
    const evidence = sources(value?.sources);
    const exact = evidence.filter(item => item.match === "Named problem" && item.direct && !item.snippetOnly && item.origin !== "user");
    if (!validSlug(slug) || !company || value?.level !== "High" || !globalThis.FreeCodeEvidenceClassifier.independentAuthors(exact)) return null;
    return {slug, title:text(value?.title || titleFor(slug), 160), company, level:"High", sources:evidence};
  }
  function isDiscoveryKey(key) { return DISCOVERY_PREFIXES.some(prefix => key.startsWith(prefix)); }
  async function bundled() {
    bundledPromise ||= fetch(api.runtime.getURL("evidence/queue-index.json"))
      .then(response => response.ok ? response.json() : Promise.reject(new Error("catalog unavailable")))
      .then(value => {
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid catalog");
        const result = Object.create(null);
        for (const [company, entries] of Object.entries(value)) {
          const rows = (Array.isArray(entries) ? entries : []).map(entry => row({...entry, company}, company)).filter(Boolean);
          if (rows.length) result[company] = rows;
        }
        return result;
      }).catch(error=>{bundledPromise=null;throw error;});
    return bundledPromise;
  }
  async function stored() {
    const values = await api.storage.local.get(null).catch(() => ({}));
    const result = [];
    for (const [key, value] of Object.entries(values || {})) {
      if (!isDiscoveryKey(key)) continue;
      const normalized = row(value);
      if (!normalized) continue;
      const expected = DISCOVERY_PREFIXES.some(prefix => key === prefix + normalized.company + ":" + normalized.slug);
      if (expected) result.push(normalized);
    }
    return result;
  }
  function combine(rows) {
    const grouped = new Map();
    for (const candidate of rows) {
      const normalized = row(candidate);
      if (!normalized) continue;
      const key = normalized.company + "\u0000" + normalized.slug;
      const prior = grouped.get(key);
      if (!prior) { grouped.set(key, normalized); continue; }
      grouped.set(key, {...prior, title:prior.title || normalized.title, sources:sources([...prior.sources, ...normalized.sources])});
    }
    return [...grouped.values()];
  }
  function asGroups(rows) {
    return combine(rows).map(entry => ({company:entry.company, level:"High", reason:"Independent source-linked reports support this exact problem.", sources:entry.sources})).sort((a,b) => a.company.localeCompare(b.company));
  }
  async function companyIndex() {
    const [base, discoveries] = await Promise.all([bundled().catch(()=>({})), stored()]);
    const rows = Object.values(base).flat().concat(discoveries);
    const result = Object.create(null);
    for (const entry of combine(rows)) (result[entry.company] ||= []).push(entry);
    for (const entries of Object.values(result)) entries.sort((a,b) => a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug));
    return result;
  }
  async function forProblem(slug) {
    const target = slugOf(slug);
    if (!validSlug(target)) return [];
    const index = await companyIndex();
    const catalogGroups=asGroups(Object.values(index).flat().filter(entry => entry.slug === target));
    const reports=globalThis.FreeCodeReviewedReports || {};
    const reviewed=(Object.hasOwn(reports,target) ? reports[target] : []).map(source=>({...source,origin:"curated",direct:true,reviewed:true,provider:"Reviewed report"}));
    const reviewedGroups=globalThis.FreeCodeEvidenceClassifier?.summarize ? globalThis.FreeCodeEvidenceClassifier.summarize(reviewed) : [];
    return mergedGroups(reviewedGroups, catalogGroups);
  }
  function mergedGroups(groups, catalogGroups) {
    const byCompany = new Map();
    const rank = {Low:1, Moderate:2, High:3};
    for (const group of [...(groups || []), ...(catalogGroups || [])]) {
      if (!group?.company) continue;
      const prior = byCompany.get(group.company);
      const sourcesMerged = sources([...(prior?.sources || []), ...(group.sources || [])]);
      const strongest = prior && rank[prior.level] >= rank[group.level] ? prior : group;
      byCompany.set(group.company, {...strongest, sources:sourcesMerged});
    }
    return [...byCompany.values()].sort((a,b) => a.company.localeCompare(b.company));
  }
  async function mergeDiscovery(value) {
    const candidate = row(value);
    if (!candidate) return null;
    const key = "freecodeStrong:" + candidate.company + ":" + candidate.slug;
    const existing = await api.storage.local.get([key, "jbcodeStrong:" + candidate.company + ":" + candidate.slug]).catch(() => ({}));
    const old = [existing[key], existing["jbcodeStrong:" + candidate.company + ":" + candidate.slug]].map(row).filter(Boolean);
    const merged = combine([...old, candidate])[0];
    await api.storage.local.set({[key]:merged});
    return merged;
  }
  globalThis.FreeCodeCatalog = {forProblem, companyIndex, mergeDiscovery, mergeGroups:mergedGroups, validate:row};
})();
