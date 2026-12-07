/* Source-linked company matches for the current LeetCode problem. */
(() => {
  "use strict";
  const api=globalThis.browser || globalThis.chrome;
  const safeUrl = value => { try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : ""; } catch { return ""; } };
  const displayText = value => globalThis.FreeCodeText?.repair ? globalThis.FreeCodeText.repair(String(value || "")) : String(value || "");
  const element = (tag, text, className) => { const node = document.createElement(tag); if (text) node.textContent = displayText(text); if (className) node.className = className; return node; };
  const style = `
    .desk-evidence{color:var(--desk-text);font:inherit;min-width:0}
    .desk-evidence__state{margin:4px 0 8px;color:var(--desk-muted);font-size:12px;line-height:1.45}
    .desk-evidence__card + .desk-evidence__card{border-top:1px solid var(--desk-line)}
    .desk-evidence__company{display:grid;grid-template-columns:8px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:38px;cursor:pointer;font-weight:600;list-style:none;border-radius:4px}
    .desk-evidence__company:hover{background:var(--desk-raised)}
    .desk-evidence__company::-webkit-details-marker{display:none}
    .desk-evidence__company::before{content:"";width:5px;height:5px;border-right:1.5px solid var(--desk-muted);border-bottom:1.5px solid var(--desk-muted);transform:rotate(-45deg)}
    details[open]>.desk-evidence__company::before{transform:rotate(45deg)}
    .desk-evidence__company:focus-visible{outline:2px solid var(--desk-focus);outline-offset:1px;border-radius:3px}
    .desk-evidence__company>span:first-child,.desk-evidence__sources a{overflow-wrap:anywhere}
    .desk-evidence__sources{list-style:none;margin:0;padding:0 0 8px 16px}
    .desk-evidence__sources li{padding:5px 0}
    .desk-evidence__sources a{font-size:13px;text-decoration:underline;text-underline-offset:2px}
    .desk-evidence__sources small{display:block;color:var(--desk-muted);font-size:11px;overflow-wrap:anywhere}
    .desk-evidence__level{flex:none;font-size:11px;font-weight:600;border:1px solid currentColor;border-radius:999px;padding:1px 6px;line-height:1.35}
    .desk-evidence__level.high{color:var(--desk-high)}.desk-evidence__level.moderate{color:var(--desk-moderate)}.desk-evidence__level.low{color:var(--desk-low)}
    .recency-group h3{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 8px;margin:0;padding:7px 0 2px;font-size:12px;font-weight:600}
    .recency-group+.recency-group{margin-top:6px;border-top:1px solid var(--desk-line)}
    .recency-group small{font-size:11px;color:var(--desk-muted);font-weight:400}
    .desk-evidence__matches{list-style:none;margin:0;padding:0}
    .desk-evidence__matches li{padding:9px 0;font-weight:600;overflow-wrap:anywhere}
    .desk-evidence__matches li:has(small){display:flex;align-items:baseline;justify-content:space-between;gap:8px}
    .desk-evidence__matches li small{flex:none}
    .desk-evidence__matches li+li{border-top:1px solid var(--desk-line)}
    @media (max-width:480px){.desk-evidence__company{align-items:center}.desk-evidence__level{white-space:nowrap}}
  `;
  // Keep existing disclosures and links mounted when live or stored results arrive.
  function reconcile(parent, children) {
    const keep = new Set(children);
    for (const child of [...parent.children]) if (!keep.has(child)) child.remove();
    children.forEach((child,index) => {
      if (parent.children[index] !== child) parent.insertBefore(child,parent.children[index] || null);
    });
  }

  function companyCard(group, sources, card) {
    if (!card) {
      card = element("details", "", "desk-evidence__card");
      card.dataset.company = group.company;
      const row = element("summary", "", "desk-evidence__company");
      row.append(element("span",group.company),element("span"));
      const list = element("ul", "", "desk-evidence__sources");
      list.setAttribute("aria-label","Sources for " + displayText(group.company));
      card.append(row,list);
    }
    const badge = card.querySelector("summary > span:last-child");
    badge.textContent = group.level + " confidence";
    badge.className = "desk-evidence__level " + group.level.toLowerCase();
    const list = card.querySelector("ul");
    const previous = new Map([...list.children].map(item => [item.firstElementChild.href,item]));
    const entries = sources.map(source => {
      const href = safeUrl(source.url);
      const item = previous.get(href) || element("li");
      if (!item.firstElementChild) {
        const link = element("a");
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        item.append(link,element("small"));
      }
      item.firstElementChild.textContent = displayText(source.title || "Interview report");
      const kind = source.match === "Variant" ? "Related variant" : "Exact problem";
      const date = globalThis.FreeCodeEvidenceClassifier.reportMonthLabel(source.date);
      item.lastElementChild.textContent = [new URL(href).hostname, kind, date || "Date unavailable"].join(" \u00b7 ");
      return item;
    });
    reconcile(list,entries);
    return card;
  }

  const snapshotMonth=new Intl.DateTimeFormat("en-US",{month:"short",year:"numeric",timeZone:"UTC"});
  function internalGroups(data) {
    const stamp=month=>month ? "As of "+snapshotMonth.format(new Date(month+"-01T00:00:00Z")) : "Snapshot date unknown";
    return globalThis.FreeCodeDatasetFormat.groupCompanies(data).map(({label,companies})=>{
      const section=element("section","","recency-group");
      const heading=element("h3",label);
      const months=new Set(companies.map(company=>company.updated?.slice(0,7)));
      if(months.size===1)heading.append(" ",element("small",stamp(months.values().next().value)));
      const list=element("ul","","desk-evidence__matches");
      list.setAttribute("role","list");
      for(const {name,updated} of companies) {
        const row=element("li");
        row.append(element("span",name));
        if(months.size>1)row.append(" ",element("small",stamp(updated?.slice(0,7))));
        list.append(row);
      }
      section.append(heading,list);
      return section;
    });
  }

  function mountDeskEvidence(container, slug, footer) {
    if (!container || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug || "")) return {setPanelOpen(){},dispose(){}};
    let active = true;
    let panelOpen = false;
    let emptyMessage = "No local web matches found yet.";
    let webSearchEnabled = false;
    let searchedThisProblem = false;
    let webLookupPending = false;
    const reviewed = (Object.hasOwn(globalThis.FreeCodeReviewedReports, slug) ? globalThis.FreeCodeReviewedReports[slug] : []).map(source =>
      ({...source, origin:"curated", reviewed:true, direct:true}));
    let results = globalThis.FreeCodeEvidenceClassifier.summarize(reviewed);
    let catalog = [];
    let datasetSources=[];
    let datasetRevision=0;
    let storageRevision = 0;
    const root = element("section", "", "desk-evidence");
    root.setAttribute("aria-label", "Company matches");
    container.replaceChildren(root);

    const bar=element("div","","match-bar");
    const tabs=element("div","","match-tabs");
    tabs.setAttribute("role","tablist");
    tabs.setAttribute("aria-label","Match sources");
    const help=element("button","?","match-help");
    help.type="button";
    help.title="Sources for Internal matches";
    help.setAttribute("aria-label",help.title);
    help.setAttribute("aria-controls","freecode-source-info");
    const info=element("div","","source-info");
    info.id="freecode-source-info";
    info.hidden=true;
    const views={};
    let selected="web";
    for (const [id,label] of [["web","Web matches"],["internal","Internal matches"]]) {
      const tab=element("button",label);
      tab.type="button";
      tab.id="freecode-tab-"+id;
      tab.setAttribute("role","tab");
      const pane=element("div");
      pane.id="freecode-view-"+id;
      pane.tabIndex=0;
      pane.setAttribute("role","tabpanel");
      pane.setAttribute("aria-labelledby",tab.id);
      tab.setAttribute("aria-controls",pane.id);
      views[id]={tab,pane};
      tab.onclick=()=>select(id);
      tab.onkeydown=event=>{
        if (!["Home","End","ArrowLeft","ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const next=event.key==="Home" ? "web" : event.key==="End" ? "internal" : id==="web" ? "internal" : "web";
        select(next);
        views[next].tab.focus();
      };
      tabs.append(tab);
    }
    bar.append(tabs,help);
    const webToggle=element("button","", "setting web-search-toggle");
    webToggle.type="button";
    webToggle.setAttribute("role","switch");
    const webTrack=element("span","","track");
    webTrack.setAttribute("aria-hidden","true");
    webToggle.append(element("span","Auto web search"),webTrack);
    footer.append(webToggle);
    const search=element("button","Search web matches","desk-evidence__search-button");
    search.type="button";
    search.onclick=event=>{ if (event.isTrusted && !webSearchEnabled) lookupWeb(true); };
    root.append(bar,info,views.web.pane,views.internal.pane);

    function updateHelp() {
      help.hidden=selected!=="internal";
      const sources=new Map(datasetSources.map(source=>[source.name,source.url]));
      help.disabled=sources.size===0;
      if(help.disabled)info.hidden=true;
      help.setAttribute("aria-expanded",String(!info.hidden));
      if(info.hidden)return;
      const contentsKey=JSON.stringify([...sources]);
      if(info.dataset.contents===contentsKey)return;
      info.dataset.contents=contentsKey;
      info.replaceChildren();
      for(const [name,href] of sources){
        const link=element("a",name);
        link.href=href;
        link.target="_blank";
        link.rel="noopener noreferrer";
        info.append(link);
      }
    }
    function select(id) {
      if(id!==selected)info.hidden=true;
      selected=id;
      for(const [key,{tab,pane}] of Object.entries(views)){
        tab.setAttribute("aria-selected",String(id===key));
        tab.tabIndex=id===key ? 0 : -1;
        pane.hidden=id!==key;
      }
      if (id === "internal" && panelOpen) readDataset();
      if (id === "web") {
        clearInternal();
        if (panelOpen) readCatalog();
      }
      updateHelp();
    }
    help.onclick=()=>{info.hidden=!info.hidden;updateHelp();};
    select(selected);

    function render() {
      const pane=views.web.pane;
      const groups=globalThis.FreeCodeCatalog.mergeGroups(results,catalog);
      const previous=new Map([...pane.querySelectorAll("details")].map(card=>[card.dataset.company,card]));
      const cards=[];
      for(const group of groups){
        const sources=group.sources.filter(item=>!item.snippetOnly &&
          ["Variant","Named problem"].includes(item.match) && safeUrl(item.url));
        if(sources.length)cards.push(companyCard(group,sources,previous.get(group.company)));
      }
      if(!cards.length && !webLookupPending){
        const state=pane.querySelector("[role=status]") || element("p","","desk-evidence__state");
        state.setAttribute("role","status");
        state.textContent=emptyMessage;
        cards.push(state);
      }
      if (webLookupPending) {
        const state=element("p","Searching public interview reports…","desk-evidence__state");
        state.setAttribute("role","status");
        cards.push(state);
      }
      search.disabled=webLookupPending;
      reconcile(pane,webSearchEnabled ? cards : [search,...cards]);
      updateHelp();
    }

    async function readCatalog() {
      const revision = ++storageRevision;
      try {
        const saved = await globalThis.FreeCodeCatalog.forProblem(slug);
        if (active && revision === storageRevision) {
          catalog = saved;
          render();
        }
      } catch { /* The bundled reviewed reports are still available. */ }
    }

    async function readDataset() {
      if (!panelOpen || selected !== "internal") return;
      const revision=++datasetRevision;
      views.internal.pane.setAttribute("aria-busy","true");
      let groups=[];
      try {
        const data=await api.runtime.sendMessage({type:"freecode:dataset",slug});
        if (!active || revision!==datasetRevision) return;
        if (!data || data.error) throw new Error("Local lookup unavailable");
        datasetSources=data.sources ?? (data.metadata?.source && Object.keys(data.companies || {}).length ? [data.metadata.source] : []);
        groups=internalGroups(data);
      } catch {
        if (!active || revision!==datasetRevision) return;
        datasetSources=[];
      }
      const pane=views.internal.pane;
      pane.replaceChildren(...groups);
      pane.setAttribute("aria-busy","false");
      updateHelp();
    }

    function clearInternal() {
      ++datasetRevision;
      views.internal.pane.removeAttribute("aria-busy");
      views.internal.pane.replaceChildren();
      datasetSources=[];
      updateHelp();
    }

    function onStorage(changes, area) {
      if (area==="local" && Object.hasOwn(changes,"freecodeDatasetRevision")) readDataset();
      const belongsToProblem = key => (key.startsWith("freecodeStrong:") || key.startsWith("jbcodeStrong:")) && key.endsWith(":" + slug);
      if (area === "local" && Object.keys(changes).some(belongsToProblem)) readCatalog();
    }

    function applyWebSearchPreference(value,{committed=true}={}) {
      webSearchEnabled=value;
      webToggle.setAttribute("aria-checked",String(webSearchEnabled));
      webToggle.title="Search public reports automatically when you visit a problem";
      if (committed && webSearchEnabled && !searchedThisProblem) lookupWeb();
      else render();
    }
    const webSearchSetting=globalThis.FreeCodeSettingSync.create({
      api,key:"freecodeWebSearchEnabled",defaultValue:false,normalize:value=>value===true,
      write:value=>api.storage.local.set({freecodeWebSearchEnabled:value}),
      apply:applyWebSearchPreference
    });
    webSearchSetting.load();
    const setWebSearch=value=>webSearchSetting.request(value).catch(()=>{webToggle.title="Could not save this preference.";});
    webToggle.onclick=event=>{ if (event.isTrusted) setWebSearch(!webSearchSetting.value); };
    webToggle.onkeydown=event=>{
      if (!event.isTrusted) return;
      if(event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); setWebSearch(event.key === "ArrowRight"); }
    };
    async function lookupWeb(force=false) {
      if (webLookupPending) return;
      searchedThisProblem=true;
      webLookupPending=true;
      render();
      try {
        const result = await api.runtime.sendMessage({type:"freecode:evidence", force, problem:{slug, title:pageTitle()}});
        if (!active) return;
        if (result?.error || !Array.isArray(result?.groups) ||
            (result.coverage?.length && result.coverage.every(provider => provider.status === "error"))) {
          throw new Error("Lookup unavailable");
        }
        results = result.groups;
        emptyMessage = "No company matches found yet.";
      } catch {
        emptyMessage = "Company matches are currently unavailable.";
      }
      webLookupPending=false;
      if (active) render();
    }
    function pageTitle() {
      const labelled = [...document.querySelectorAll("h1,[data-cy='question-title']")].map(node => node.textContent.trim()).find(Boolean);
      const fallback = document.title.replace(/^\d+\.\s*/, "").replace(/\s*-\s*LeetCode\s*$/i, "").trim();
      const canonical=slug.replace(/-/g," ");
      const normalized=t=>t.replace(/^\d+\.\s*/,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
      return [labelled,fallback].find(t=>t && normalized(t)===canonical)?.replace(/^\d+\.\s*/,"") || canonical;
    }
    api.storage.onChanged.addListener(onStorage);
    return {
      setPanelOpen(value) {
        panelOpen=value === true;
        if (!panelOpen) { clearInternal(); return; }
        if (selected === "internal") readDataset();
        else readCatalog();
      },
      dispose() { active = false; webSearchSetting.dispose(); api.storage.onChanged.removeListener(onStorage); container.replaceChildren(); webToggle.remove(); }
    };
  }
  globalThis.FreeCodeEvidenceStyle = style;
  globalThis.mountDeskEvidence = mountDeskEvidence;
})();
