// Optional fourth argument serves a pinned local Monaco build in the disposable profile.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {setTimeout:delay} = require("node:timers/promises");
const {chromium} = require(process.argv[3] ? path.resolve(process.argv[3]) : "playwright-core");

// The shared WebKit probes advance one step per evaluation. The options page
// returns nextProblem while the overall dataset check is still pending.
async function runProbe(page, script, {ready="nativeInserted", timeout=20_000, interval=150}={}) {
  const deadline=Date.now()+timeout;
  for (;;) {
    const result=await page.evaluate(script);
    assert.equal(result.error,undefined);
    if (result[ready] || !result.pending || Date.now()>=deadline) return result;
    await delay(interval);
  }
}

(async () => {
  const directory = path.resolve(process.argv[2]);
  const manifest = JSON.parse(fs.readFileSync(path.join(directory,"manifest.json")));
  assert.equal(manifest.name,"freeCode");
  assert(manifest.background.service_worker);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(),"freecode-chrome-test-"));
  const browser = await chromium.launchPersistentContext(profile, {
    executablePath:chromium.executablePath(), headless:true,
    ignoreDefaultArgs:["--disable-extensions"],
    // Keep fixture runs offline even when the updater beats Playwright routing.
    args:["--disable-extensions-except="+directory,"--load-extension="+directory,"--no-first-run",
      ...(process.argv[4] ? ["--host-resolver-rules=MAP * ~NOTFOUND"] : [])]
  });
  try {
    const tab=await browser.newPage();
    const cases=["cpp","typed","documented"].flatMap(family=>require("../tests/"+family+"-cases.json"));
    if (process.argv[4]) {
      const vs=path.resolve(process.argv[4]);
      const ids=JSON.stringify([...new Set(cases.map(c=>c.lang==="go"?"golang":c.lang))]);
      const page='<!doctype html><nav style="display:flex"><button aria-label="Debug">Debug</button></nav>'+
        '<div id="editor" style="height:500px"></div><script src="/vs/loader.js"></script><script>'+
        'require.config({paths:{vs:"/vs"}});require(["vs/editor/editor.main"],()=>{'+
        'for(const id of '+ids+') if(!monaco.languages.getLanguages().some(l=>l.id===id))monaco.languages.register({id});'+
        'monaco.editor.create(document.querySelector("#editor"),{language:"cpp",value:""});});</script>';
      await tab.route("**/*",route=>{
        const url=new URL(route.request().url());
        // Serve the extension's own stylesheet and bulb masks from its package.
        if(url.protocol==="chrome-extension:")return route.continue();
        const file=url.pathname;
        if(route.request().isNavigationRequest() && file.startsWith("/problems/"))
          return route.fulfill({contentType:"text/html",body:page});
        const target=path.resolve(vs,"."+file.slice(3));
        if(file.startsWith("/vs/") && target.startsWith(vs+path.sep) && fs.existsSync(target))
          return route.fulfill({path:target});
        return route.abort();
      });
    }
    await tab.goto("https://leetcode.com/problems/daily-temperatures/description/",{waitUntil:"domcontentloaded"});
    await tab.locator("#freecode-panel .bulb").waitFor().catch(async error=>{
      throw new Error("LeetCode editor unavailable ("+await tab.title()+", "+
        browser.serviceWorkers().length+" active extension workers)",{cause:error});
    });
    for (const name of ["panel","editor"]) {
      const script=fs.readFileSync(path.join(__dirname,"../tests/webkit",name+".js"),"utf8")
        .replace("FREECODE_BROWSER_CASES", () => JSON.stringify(cases));
      const result=await runProbe(tab,script,{timeout:120_000,interval:400});
      console.log(JSON.stringify(result));
      assert(result.nativeInserted,name+" checks failed");
      if (name === "panel") {
        await tab.locator("#freecode-panel .bulb").click();
        const summary=tab.locator("#freecode-panel details summary").first();
        await summary.waitFor();
        if (process.argv[4]) {
          // The fixture can move its toolbar without altering a real LeetCode page.
          const placement = await tab.evaluate(async () => {
            const nav=document.querySelector("nav"), host=document.querySelector("#freecode-panel");
            const pane=host.shadowRoot.querySelector(".panel"), bulb=host.shadowRoot.querySelector(".bulb");
            const style=nav.style.cssText;
            try {
              nav.style.position="fixed";
              nav.style.bottom="0";
              window.dispatchEvent(new Event("resize"));
              const summary=pane.querySelector("summary");
              summary.click();
              await new Promise(requestAnimationFrame);
              const expanded=pane.getBoundingClientRect(), anchor=bulb.getBoundingClientRect();
              summary.click();
              return {side:pane.dataset.placement,top:expanded.top,bottom:expanded.bottom,anchor:anchor.top};
            } finally {nav.style.cssText=style;window.dispatchEvent(new Event("resize"));}
          });
          assert(placement.side==="above" && placement.top>=7 && Math.abs(placement.bottom-(placement.anchor-8))<1,
            "Expanded panel must stay above the bulb: "+JSON.stringify(placement));
        }
        await summary.focus();
        await summary.press("Enter");
        const detail=tab.locator("#freecode-panel details").first();
        assert(await detail.evaluate(node=>node.open),"Enter should expand a company source list");
        await summary.press("Enter");
        assert(!(await detail.evaluate(node=>node.open)),"Enter should collapse a company source list");
      }
    }
    const bulb=tab.locator("#freecode-panel .bulb");
    if(await bulb.getAttribute("aria-expanded")!=="true")await bulb.click();
    const providerResponses=new Map([
      ["https://api.github.com/search/issues",{items:[],incomplete_results:false}],
      ["https://api.pullpush.io/reddit/search/submission/",{data:[]}],
      ["https://api.mwmbl.org/api/v2/search/",{results:[]}],
    ]);
    const endpoint=url=>url.origin+url.pathname;
    await browser.route(url=>providerResponses.has(endpoint(url)),route=>
      route.fulfill({json:providerResponses.get(endpoint(new URL(route.request().url())))})
    );
    const webSearchToggle=tab.getByRole("switch",{name:"Auto web search",exact:true});
    const manualWebSearch=tab.getByRole("button",{name:"Search web matches",exact:true});
    const waitForChecked=async (control,value,timeout=10_000)=>{
      const expected=String(value);
      await control.and(tab.locator('[aria-checked="'+expected+'"]')).waitFor({timeout});
      assert.equal(await control.getAttribute("aria-checked"),expected);
    };
    const waitForManualSearch=async ()=>{
      await manualWebSearch.and(tab.locator(":enabled")).waitFor({timeout:10_000});
      assert.equal(await manualWebSearch.isDisabled(),false,"Manual web search settles before it can be retried");
    };
    await webSearchToggle.waitFor();
    assert.equal(await webSearchToggle.getAttribute("aria-checked"),"false","Automatic web searches start off");
    const completionToggle=tab.getByRole("switch",{name:"Autocomplete",exact:true});
    const settingsWorker=browser.serviceWorkers()[0] || await browser.waitForEvent("serviceworker");
    async function checkPreferences(web,completion){
      for(const [control,expected] of [[webSearchToggle,web],[completionToggle,completion]]){
        await waitForChecked(control,expected,5_000);
        assert(await control.isEnabled(),"The switch remains operable");
      }
      await settingsWorker.evaluate(async({web,completion})=>{
        const deadline=Date.now()+5_000;
        do{
          const data=await chrome.storage.local.get(["freecodeWebSearchEnabled","jbcodeCppEnabled"]);
          if((data.freecodeWebSearchEnabled===true)===web && (data.jbcodeCppEnabled!==false)===completion)return;
          await new Promise(resolve=>setTimeout(resolve,40));
        }while(Date.now()<deadline);
        throw new Error("Storage did not settle to the last input");
      },{web,completion});
    }
    const panelLayout=async()=>tab.locator("#freecode-panel").evaluate(host=>{
      const root=host.shadowRoot, box=node=>{
        const rect=node.getBoundingClientRect();
        return [rect.x,rect.y,rect.width,rect.height];
      };
      const panel=root.querySelector(".panel"), footer=root.querySelector(".settings-footer");
      const auto=root.querySelector(".web-search-toggle"), autocomplete=root.querySelector('.setting[role="switch"]:not(.web-search-toggle)');
      const body=root.querySelector(".body");
      return {panel:box(panel),footer:box(footer),auto:box(auto),autocomplete:box(autocomplete),
        viewport:[innerWidth,innerHeight],bodyScroll:body.scrollHeight>body.clientHeight,bodyOverflow:getComputedStyle(body).overflowY};
    });
    const sameLayout=(before,after,label)=>{
      for(const key of ["panel","footer","auto","autocomplete"])
        assert(before[key].every((value,index)=>Math.abs(value-after[key][index])<1),
          label+" moved "+key+": "+JSON.stringify({before,after}));
      const [x,y,width,height]=after.panel;
      assert(x>=0 && y>=0 && x+width<=after.viewport[0] && y+height<=after.viewport[1],
        label+" panel must remain in the viewport: "+JSON.stringify(after));
      assert(after.footer[1]>=y && after.footer[1]+after.footer[3]<=y+height,
        label+" footer must remain inside the panel");
      assert(["auto","scroll"].includes(after.bodyOverflow),label+" must keep growing content inside the scrollable body");
    };
    for(const [count,web,completion] of [[2,false,true],[3,true,false],[3,false,true]]) {
      // Consecutive genuine clicks arrive without waiting for a setting write.
      await webSearchToggle.click({clickCount:count,position:{x:10,y:10}});
      await completionToggle.click({clickCount:count,position:{x:10,y:10}});
      await checkPreferences(web,completion);
      await tab.reload();
      await bulb.click();
      await checkPreferences(web,completion);
    }
    // Search controls and result rows may come and go, but they may not move a
    // switch beneath an in-progress click or resize the already open panel.
    const stableLayout=await panelLayout();
    await manualWebSearch.waitFor();
    await manualWebSearch.click();
    sameLayout(stableLayout,await panelLayout(),"Manual search pending");
    await waitForManualSearch();
    sameLayout(stableLayout,await panelLayout(),"Manual search completion");
    await webSearchToggle.click();
    await waitForChecked(webSearchToggle,true);
    sameLayout(stableLayout,await panelLayout(),"Enabling automatic search");
    assert.equal(await manualWebSearch.count(),0,"Manual search is hidden while automatic search is enabled");
    await tab.getByRole("tab",{name:"Internal matches"}).click();
    sameLayout(stableLayout,await panelLayout(),"Internal matches");
    assert(await webSearchToggle.isVisible(),"Auto web search stays in the shared footer on Internal matches");
    assert.equal(await webSearchToggle.evaluate(el=>el.closest("footer")?.querySelectorAll('[role="switch"]').length),2);
    assert.equal(await manualWebSearch.count(),0);
    await tab.getByRole("tab",{name:"Web matches"}).click();
    await webSearchToggle.waitFor();
    sameLayout(stableLayout,await panelLayout(),"Returning to web matches");
    await webSearchToggle.click();
    await waitForChecked(webSearchToggle,false);
    await waitForManualSearch();
    sameLayout(stableLayout,await panelLayout(),"Disabling automatic search");
    const dividerCount=await tab.locator("#freecode-panel .body").evaluate(body=>
      [...body.querySelectorAll(".match-bar,.web-search-toggle,.source-info")]
        .filter(node=>!node.hidden)
        .filter(node=>getComputedStyle(node).borderBottomWidth!=="0px").length);
    assert(dividerCount<=1,"Company-match controls use a single divider");
    await bulb.click();
    await bulb.click();
    sameLayout(stableLayout,await panelLayout(),"Reopening the panel");
    await webSearchToggle.click();
    await waitForChecked(webSearchToggle,true);
    await bulb.click();
    let automaticRequests=0;
    const countAutomaticRequest=request=>{
      if(providerResponses.has(endpoint(new URL(request.url()))))automaticRequests++;
    };
    browser.on("request",countAutomaticRequest);
    await tab.goto("https://leetcode.com/problems/coin-change/description/",{waitUntil:"domcontentloaded"});
    await tab.locator("#freecode-panel .bulb").waitFor();
    const automaticDeadline=Date.now()+10_000;
    while(automaticRequests===0 && Date.now()<automaticDeadline)await delay(100);
    browser.off("request",countAutomaticRequest);
    assert(automaticRequests>0,"Opting in preloads web matches when the next problem opens while the panel is closed");
    await tab.locator("#freecode-panel .bulb").click();
    await tab.getByRole("switch",{name:"Auto web search",exact:true}).waitFor();
    assert.equal(await tab.getByRole("button",{name:"Search web matches",exact:true}).count(),0);
    console.log("Auto web search control, manual fallback, closed-panel preload and single-divider layout passed.");
    const worker=browser.serviceWorkers()[0] || await browser.waitForEvent("serviceworker");
    const toolbar=await worker.evaluate(async()=>{
      const manifest=chrome.runtime.getManifest();
      return {declared:["action","page_action","browser_action"].some(key=>Object.hasOwn(manifest,key)),
        pinned:chrome.action?.getUserSettings ? (await chrome.action.getUserSettings()).isOnToolbar : null};
    });
    assert(!toolbar.declared && toolbar.pinned!==true,"Toolbar starts unpinned in a fresh profile");
    await tab.goto("https://leetcode.com/problems/daily-temperatures/description/",{waitUntil:"domcontentloaded"});
    const options=await worker.evaluate(()=>chrome.runtime.getURL(chrome.runtime.getManifest().options_ui.page));
    const manager=await browser.newPage();
    await manager.goto(options);
    const probe=fs.readFileSync(path.join(__dirname,"../tests/webkit/dataset.js"),"utf8");
    for (const [page,flag] of [[manager,"nextProblem"],[tab,"nativeInserted"]]) {
      const result=await runProbe(page,probe,{ready:flag});
      assert(result[flag],"Dataset probe failed: "+JSON.stringify(result));
    }
    // Exercise the extension's real IndexedDB stores in the disposable profile.
    await manager.evaluate(async()=>{
      await chrome.storage.local.set({freecodeDatasetUpdateFrequency:"off"});
      const snapshot={schemaVersion:1,source:{name:"Automatic bank",url:"https://example.org/automatic",
        origin:"Synthetic test fixture",updated:"2026-01-15",license:"Test data",frequencyUnit:"count"},
        problems:{"daily-temperatures":{Automatic:{all:null}},"valid-parentheses":{Automatic:{all:null}}}};
      await FreeCodeDatasetStore.replaceAutomatic(snapshot,{upstreamRevisions:{test:"fixture"}});
    });
    await tab.goto("https://leetcode.com/problems/valid-parentheses/description/",{waitUntil:"domcontentloaded"});
    await tab.locator("#freecode-panel .bulb").click();
    await tab.getByRole("tab",{name:"Internal matches"}).click();
    const empty=tab.locator('#freecode-view-internal[aria-busy="false"]');
    await empty.waitFor({state:"attached"});
    assert.equal(await empty.evaluate(pane=>pane.hidden),false);
    assert.equal(await empty.textContent(),"","An unlisted problem should have an empty results pane");
    assert(await tab.getByRole("button",{name:"Sources for Internal matches"}).isDisabled(),"Empty results have no contributing sources");
    await tab.goto("https://leetcode.com/problems/daily-temperatures/description/",{waitUntil:"domcontentloaded"});
    await tab.locator("#freecode-panel .bulb").click();
    await tab.getByRole("tab", {name:"Internal matches"}).click();
    await tab.locator("#freecode-view-internal li").filter({hasText:"Thirty A"}).waitFor({state:"attached"});
    await manager.getByRole("button",{name:"Remove dataset"}).click();
    await tab.getByText("Thirty A",{exact:true}).waitFor({state:"detached"});
    if (process.argv[4]) await require("../tests/chrome/updates.cjs")(browser,manager);
    await tab.locator("#freecode-view-internal li").filter({hasText:"Automatic"}).waitFor();
    assert.deepEqual(await manager.evaluate(async()=>{
      const saved=await FreeCodeDatasetStore.readAutomaticSources();
      return [saved.snapshots[0].source.name,saved.revisions.test];
    }),["Automatic bank","fixture"]);
    await manager.evaluate(()=>FreeCodeDatasetStore.clearAutomatic());
    await tab.getByText("Automatic",{exact:true}).waitFor({state:"detached"});
    console.log("Dataset benchmark",JSON.stringify(await manager.evaluate(fs.readFileSync(path.join(__dirname,"../tests/dataset-profile.js"),"utf8"))));
    const bank=JSON.parse(fs.readFileSync(path.join(directory,"evidence/company-dataset.json")));
    const snapshots=bank.schemaVersion===2 ? bank.snapshots : [bank];
    const slugs=new Set(snapshots.flatMap(snapshot=>Object.keys(snapshot.problems)));
    const first=slugs.has("two-sum") ? "two-sum" : slugs.values().next().value;
    const live=snapshots.filter(part=>!part.bundledOnly);
    for (const slug of new Set([first,"merge-intervals","insert-interval"])) {
      if (!slugs.has(slug)) continue;
      // Model a previous install with only its one-source automatic cache saved.
      if (slug==="merge-intervals" && live.length===1 && snapshots.length>1)
        await manager.evaluate(snapshot=>FreeCodeDatasetStore.replaceAutomatic(snapshot),live[0]);
      const example=require("./bank-expectations.cjs").fromDocument(bank,slug);
      await tab.goto("https://leetcode.com/problems/"+slug+"/description/",{waitUntil:"domcontentloaded"});
      const bankProbe=fs.readFileSync(path.join(__dirname,"../tests/webkit/bank.js"),"utf8")
        .replace("FREECODE_BANK_CASE",()=>JSON.stringify(example));
      const check=await runProbe(tab,bankProbe);
      assert(check.nativeInserted,"Bundled source missing after clearing import: "+JSON.stringify({expected:example,actual:check}));
      console.log("Bundled bank and question-mark attribution",slug,check.companies,check.sources);
    }
    await manager.evaluate(()=>FreeCodeDatasetStore.clearAutomatic());
    console.log("Local file import, previous snapshot retention, company-only rows and removal passed.");
    if (process.argv[4]) {
      await webSearchToggle.click();
      await checkPreferences(false,true);
      await require("../tests/chrome/navigation.cjs")(browser,tab,providerResponses);
      await require("../tests/chrome/hidden-navigation.cjs")(tab);
      const libraries=fs.readFileSync(path.join(__dirname,"../tests/webkit/libraries.js"),"utf8");
      const setup=await runProbe(manager,libraries,{ready:"nextProblem"});
      assert(setup.nextProblem);
      await tab.goto("https://leetcode.com/problems/"+setup.slug+"/description/",{waitUntil:"domcontentloaded"});
      const combined=await runProbe(tab,libraries);
      assert(combined.nativeInserted,"Additional sources failed: "+JSON.stringify(combined));
      console.log("Additional local sources with an automatic bank",combined);
    }
  } finally {
    await browser.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
