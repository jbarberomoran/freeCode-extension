// An invented fixture in a disposable browser profile. Exercise the real file
// picker change handler, then the same background lookup used by the panel.
(() => {
  if (location.pathname.endsWith("/dataset-manager.html")) {
    const file=document.querySelector("#file"),status=document.querySelector("#status");
    if (!file || file.disabled) return {pending:true,stage:"file input",status:status?.textContent};
    const state=window.datasetSmoke ||= {step:0};
    const updateFrequency=document.getElementById("update-frequency");
    if (!updateFrequency || updateFrequency.disabled) return {pending:true,stage:"update settings"};
    if (!state.settingsDone) {
      const intervals=["daily","weekly","off","daily"];
      const stage=state.settingsStage || 0;
      if (updateFrequency.value!==intervals[stage]) return {error:"Unexpected update frequency "+updateFrequency.value};
      if (stage<intervals.length-1) {
        updateFrequency.value=intervals[stage+1];
        updateFrequency.dispatchEvent(new Event("change",{bubbles:true}));
        state.settingsStage=stage+1;
        return {pending:true};
      }
      state.settingsDone=true;
    }
    const source={name:"QA interview survey",url:"https://example.org/qa",origin:"Synthetic integration test",
      updated:"2026-01-15",license:"Test fixture",frequencyUnit:"percent"};
    const doc={schemaVersion:1,source,problems:{"daily-temperatures":{
      "All only":{all:null},"Older listing":{olderThan180d:null},"Ninety null":{"90d":null},
      "Thirty Z":{all:1,"30d":0},"Thirty A":{"30d":null},"Six months":{"180d":1},
      Year:{"365d":1},Amazon:{"30d":19}}, "two-sum":{"Other problem only":{all:null}}}};
    const choose=value=>{
      const transfer=new DataTransfer();
      transfer.items.add(new File([JSON.stringify(value)],"sample.json",{type:"application/json"}));
      file.files=transfer.files; file.dispatchEvent(new Event("change",{bubbles:true}));
    };
    const earlier={schemaVersion:1,source:{...source,name:"Earlier survey",url:"https://example.org/earlier",updated:"2025-05-10"},
      problems:{"daily-temperatures":{"Earlier 30-day company":{"30d":null}}}};
    if (!state.step) {choose({schemaVersion:2,snapshots:[doc,earlier]});state.step=1;return {pending:true};}
    if (state.step===1) {
      if (!status.textContent.includes("Dataset imported")) return {nativeInserted:false,error:status.textContent};
      choose({...doc,schemaVersion:77});state.step=2;return {pending:true};
    }
    if (!document.querySelector("#current").textContent.includes(source.name) || !status.textContent) {
      return {nativeInserted:false,error:"Invalid import did not preserve the last dataset"};
    }
    return {nextProblem:true,pending:true};
  }
  const root=document.querySelector("#freecode-panel")?.shadowRoot;
  if (!root) return {pending:true,stage:"panel mount",location:location.href};
  const internal=root.querySelector("#freecode-view-internal"),web=root.querySelector("#freecode-view-web");
  if(root.querySelector(".panel").hidden) { root.querySelector(".bulb").click(); return {pending:true,stage:"open panel"}; }
  const internalTab=root.querySelector("#freecode-tab-internal");
  if(internalTab.getAttribute("aria-selected")!=="true") { internalTab.click(); return {pending:true,stage:"select internal"}; }
  if(internal.getAttribute("aria-busy")!=="false") return {pending:true,stage:"local dataset"};
  const names=[...internal.querySelectorAll("li")].map(row=>row.querySelector("span")?.textContent);
  const amazon=web.querySelector('[data-company="Amazon"]');
  if(!names.includes("Thirty A") || !amazon)return {pending:true,stage:"imported rows",names};
  const help=root.querySelector(".match-help");
  if(help.getAttribute("aria-expanded")!=="true")help.click();
  const info=root.querySelector(".source-info");
  const ordered=["Amazon","Thirty A","Thirty Z","Earlier 30-day company","Ninety null","Six months","Year","Older listing","All only"];
  return {nativeInserted:JSON.stringify(names)===JSON.stringify(ordered) &&
    [...internal.querySelectorAll("h3")].map(h=>h.firstChild.textContent).join("|")==="Last 30 days|Last 3 months|Last 6 months|Last year|Older than 6 months|All time" &&
    [...internal.querySelectorAll("h3 small")].every(el=>el.textContent==="As of Jan 2026") &&
    [...internal.querySelectorAll(".recency-group:first-child li small")].map(node=>node.textContent).join("|")==="As of Jan 2026|As of Jan 2026|As of Jan 2026|As of May 2025" &&
    !internal.querySelector(".recency-group:first-child h3 small,details,button,a") &&
    amazon.querySelector("summary").textContent.includes("confidence") &&
    !web.querySelector('[data-company="Thirty A"]') &&
    info.querySelectorAll("a").length===2 && info.querySelector("a")?.href==="https://example.org/qa",names};
})()
