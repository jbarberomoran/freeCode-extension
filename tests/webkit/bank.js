// Runs against the actual packaged bank in a clean extension profile.
(() => {
  const expected=FREECODE_BANK_CASE;
  // A live update may have completed by the time the first problem loads.
  // Prepare the bundled fallback in the disposable options view only.
  if (location.pathname.endsWith("/dataset-manager.html")) {
    if (!window.bankSetup) {
      window.bankSetup = {pending:true};
      (async () => {
        await (globalThis.browser || globalThis.chrome).storage.local.set({freecodeDatasetUpdateFrequency:"off"});
        await FreeCodeDatasetStore.clearAutomatic();
        window.bankSetup = {pending:true,nextProblem:true,slug:expected.slug};
      })().catch(error => { window.bankSetup = {error:error.message}; });
    }
    return window.bankSetup;
  }
  const root=document.querySelector("#freecode-panel")?.shadowRoot;
  if (!root)return {pending:true};
  const internal=root.querySelector("#freecode-view-internal");
  if(root.querySelector(".panel").hidden) { root.querySelector(".bulb").click(); return {pending:true}; }
  const internalTab=root.querySelector("#freecode-tab-internal");
  if(internalTab.getAttribute("aria-selected")!=="true") { internalTab.click(); return {pending:true}; }
  if(internal.getAttribute("aria-busy")!=="false")return {pending:true};
  const names=[...internal.querySelectorAll("li")].map(row=>row.querySelector("span")?.textContent);
  const help=root.querySelector(".match-help");
  if(help.getAttribute("aria-expanded")!=="true")help.click();
  const source=root.querySelector(".source-info");
  const provenance=[...source.querySelectorAll("a")].map(link=>({name:link.textContent,url:link.href}));
  const expectedSources=expected.sources;
  const intervals=[...internal.querySelectorAll(".recency-group h3")].map(heading=>heading.firstChild.textContent);
  return {nativeInserted:!internal.hidden && !source.hidden &&
    JSON.stringify(provenance)===JSON.stringify(expectedSources) && source.childNodes.length===expectedSources.length &&
    JSON.stringify([...names].sort())===JSON.stringify([...expected.names].sort()) &&
    intervals.length>0 && new Set(intervals).size===intervals.length && !internal.querySelector("details,button,a"),
    companies:names.length,slug:expected.slug,sources:provenance.map(item=>item.name),
    names,provenance,intervals};
})()
