// Shared Chrome and WebKit fixture. Only the disposable options page can
// install the invented snapshots. The problem page sees just its own rows.
(() => {
  const slug="daily-temperatures";
  if (location.pathname.endsWith("/dataset-manager.html")) {
    const picker=document.querySelector("#libraries"),status=document.querySelector("#status");
    if(!picker)return {error:"Missing the additional company sources picker"};
    if(picker.disabled)return {pending:true};
    if(picker.accept!==".json,.tar.gz,.tgz")return {error:"Picker must match the JSON and reviewed TAR archive formats"};
    const make=(name,updated,companies)=>({schemaVersion:1,
      source:{name,url:"https://example.org/"+name,origin:"Local fixture",updated,
        license:"Test data",frequencyUnit:"score"},problems:{[slug]:companies}});
    const extras=[make("one","2026-10-20",{"Acme Labs":{"90d":0},First:{all:1}}),
      make("two","2026-07-12",{"acme_labs":{"30d":1},Second:{all:1}}),
      make("three","2026-08-27",{Third:{all:1}})];
    const choose=items=>{
      const transfer=new DataTransfer();
      for(const [i,item] of items.entries())
        transfer.items.add(item instanceof File ? item : new File([JSON.stringify(item)],i+".json",{type:"application/json"}));
      picker.files=transfer.files;
      picker.dispatchEvent(new Event("change",{bubbles:true}));
    };
    const step=window.localLibraryTest ||= {stage:0};
    if(step.error)return {error:step.error};
    if(!step.stage) {
      step.stage=1;
      (async()=>{
        await (globalThis.browser || globalThis.chrome).storage.local.set({freecodeDatasetUpdateFrequency:"off"});
        await FreeCodeDatasetStore.replaceAutomatic(make("base","2026-12-06",{BuiltIn:{all:null}}));
        choose(extras);
        step.stage=2;
      })().catch(e=>{step.error=e.message;});
      return {pending:true};
    }
    if(step.stage===1)return {pending:true};
    if(!document.querySelector("#current").textContent.includes("three"))
      return {error:"Additional sources were not saved: "+status.textContent};
    const shown=[...document.querySelectorAll("#current a")].map(link=>link.textContent);
    if(shown.join("|")!=="one|two|three" || document.querySelectorAll("#current time").length!==3)
      return {error:"Each active source should have one link and date"};
    if(step.stage===2) {
      choose([extras[0],extras[0]]);
      step.stage=3;
      return {pending:true};
    }
    if(step.stage===3) {
      if(!status.textContent.includes("same source"))return {error:"Duplicate was not rejected"};
      // Simulate a user overriding the file filter. JSON inside a .gz is not a supported format.
      choose([new File([JSON.stringify(extras[0])],"unexpected.gz",{type:"application/gzip"})]);
      step.stage=4;
      return {pending:true};
    }
    if(step.stage===4) {
      if(!status.textContent.includes(".tgz"))return {error:"A bare .gz should explain the supported formats"};
      choose([new File(["not a reviewed archive"],"unknown.TGZ",{type:"application/gzip"})]);
      step.stage=5;
      return {pending:true};
    }
    if(!status.textContent.includes("reviewed archive"))return {error:"TGZ should be checked against archive pins"};
    return {nextProblem:true,pending:true,slug};
  }
  const root=document.getElementById("freecode-panel")?.shadowRoot;
  if(!root)return {pending:true};
  if(root.querySelector(".panel").hidden) {root.querySelector(".bulb").click();return {pending:true};}
  const tab=root.querySelector("#freecode-tab-internal");
  if(tab.getAttribute("aria-selected")!=="true"){tab.click();return {pending:true};}
  const pane=root.querySelector("#freecode-view-internal");
  if(pane.getAttribute("aria-busy")!=="false")return {pending:true};
  const help=root.querySelector(".match-help");
  if(help.getAttribute("aria-expanded")!=="true")help.click();
  const names=[...pane.querySelectorAll("li span")].map(node=>node.textContent);
  const sources=[...root.querySelectorAll(".source-info a")].map(link=>link.textContent);
  return {names,sources,nativeInserted:names.join("|")==="Acme Labs|BuiltIn|First|Third|Second" &&
    sources.join("|")==="one|two|three|base" && pane.querySelector("h3").textContent.includes("Last 3 months") &&
    !root.querySelector('#freecode-view-web [data-company="First"]')};
})()
