/* Shared message boundary for the Safari background page and Chrome worker. */
(() => {
  "use strict";
  const api=globalThis.browser || globalThis.chrome;
  const CACHE_MS = 10 * 60 * 1000;
  const cache = new Map();
  const inFlight = new Map();
  // Serialize changes across tabs. A failed write must not poison the queue.
  let pendingSetting = Promise.resolve();
  function saveAutocomplete(enabled) {
    const change = pendingSetting.then(async () => {
      await api.storage.local.set({jbcodeCppEnabled:enabled});
      return {enabled};
    });
    pendingSetting = change.catch(() => {});
    return change;
  }
  const cleanSlug = value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const title = value => String(value || "").replace(/\s+/g, " ").trim().slice(0, 120);
  function safeProblem(value) {
    const problem = {slug:cleanSlug(value?.slug), title:title(value?.title)};
    return problem.slug && problem.title ? problem : null;
  }
  function ready() {
    if (!globalThis.FreeCodeSearchPosts || !globalThis.FreeCodeEvidenceClassifier || !globalThis.FreeCodeReviewedReports || !globalThis.FreeCodeCatalog) throw new Error("The evidence modules did not load.");
  }
  async function companyDataset(slug) {
    const imported=await globalThis.FreeCodeDatasetStore.read(slug);
    if (imported.metadata && !imported.metadata.supplemental) return imported;
    const automatic=await globalThis.FreeCodeDatasetStore.readAutomatic(slug);
    const base=automatic.metadata ? automatic : await globalThis.FreeCodeBundledDataset.read(slug);
    return imported.metadata ? globalThis.FreeCodeDatasetCollection.alongside(imported,base) : base;
  }
  async function lookup(input, {force = false} = {}) {
    const problem = safeProblem(input);
    if (!problem) throw new Error("A LeetCode problem title and slug are required.");
    ready();
    if (inFlight.has(problem.slug)) return inFlight.get(problem.slug);
    const prior = cache.get(problem.slug);
    if (!force && prior && Date.now() - prior.checkedAt < CACHE_MS) return withCatalog(prior);
    const pending = search(problem).finally(() => inFlight.delete(problem.slug));
    inFlight.set(problem.slug, pending);
    return pending;
  }
  async function withCatalog(result) {
    const catalog = await globalThis.FreeCodeCatalog.forProblem(result.problem.slug);
    return {...result, groups:globalThis.FreeCodeCatalog.mergeGroups(result.groups, catalog)};
  }
  async function search(problem) {
    const providers = [], live = [], failures = [];
    await globalThis.FreeCodeSearchPosts({
      ...problem,
      onProvider(result) {
        providers.push({provider:result.provider, status:result.status, screened:result.screened || 0, message:result.message || ""});
        if (result.status === "ok" || result.status === "partial") live.push(...result.posts.flatMap(post => globalThis.FreeCodeEvidenceClassifier.classifyPost(post, problem)));
        else failures.push(result.provider + " · " + (result.message || "Unavailable"));
      }
    });
    const curated = globalThis.FreeCodeCatalog.reviewed(problem.slug);
    const groups = globalThis.FreeCodeEvidenceClassifier.summarize([...curated, ...live]);
    const result = {problem, groups, coverage:providers, failures, checkedAt:Date.now()};
    const discoveries = [];
    for (const group of groups) {
      if (group.level !== "High" || !group.sources.some(source => source.origin === "live" && source.direct && source.match === "Named problem")) continue;
      const sources = group.sources.filter(source => source.direct && source.match === "Named problem" && !source.snippetOnly);
      discoveries.push({
        ...problem, company:group.company, level:"High",
        sources:sources.map(({title,url,match,author,date})=>({title,url,match,author,...(date ? {date} : {})}))
      });
    }
    await Promise.all(discoveries.map(discovery => globalThis.FreeCodeCatalog.mergeDiscovery(discovery).catch(()=>null)));
    if (providers.some(p => p.status === "ok" || p.status === "partial")) {
      cache.delete(problem.slug);
      if (cache.size >= 60) cache.delete(cache.keys().next().value);
      cache.set(problem.slug, result);
    }
    return withCatalog(result);
  }
  function isLeetCodeSender(sender) {
    if (!sender || sender.id !== api.runtime.id) return false;
    try {
      const url=new URL(sender.url || sender.tab?.url || "");
      return url.protocol === "https:" && (url.hostname === "leetcode.com" || url.hostname === "www.leetcode.com");
    } catch { return false; }
  }
  function handleMessage(message, sender) {
    if (!isLeetCodeSender(sender)) return undefined;
    if (message?.type === "freecode-set-autocomplete" && typeof message.enabled === "boolean") {
      return saveAutocomplete(message.enabled);
    }
    if (message?.type === "freecode:dataset" && typeof message.slug==="string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(message.slug)) {
      return companyDataset(message.slug).catch(()=>({error:"Company dataset unavailable."}));
    }
    if (message?.type !== "freecode:evidence") return undefined;
    return lookup(message.problem, {force:Boolean(message.force)}).catch(error => ({error:error?.message || "Unable to search public interview reports.", groups:[], coverage:[], failures:[]}));
  }
  api.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const reply = handleMessage(message, sender);
    if (!reply || globalThis.browser) return reply;
    // Older Chrome versions only keep the callback channel open for true.
    reply.then(sendResponse, error => sendResponse({error:error?.message || String(error)}));
    return true;
  });
  globalThis.FreeCodeEvidenceBackground = {lookup, safeProblem, companyDataset, isLeetCodeSender};
})();
