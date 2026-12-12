(() => {
  "use strict";
  const api=globalThis.browser || globalThis.chrome;
  let session, route="", keepOpen=false;
  const autocomplete=globalThis.FreeCodeSettingSync.create({
    api,key:"jbcodeCppEnabled",defaultValue:true,normalize:value=>value!==false,
    write:async value=>{
      const reply=await api.runtime.sendMessage({type:"freecode-set-autocomplete",enabled:value});
      if(!reply || reply.enabled!==value)throw new Error("Autocomplete setting was not saved.");
      return reply;
    },
    apply(value) {
      document.documentElement.dataset.freecodeSuggestions=value?"on":"off";
      session?.paint();
    }
  });
  autocomplete.load();

  function toolbarSlot() {
    const runSelector='[data-e2e-locator="console-run-button"]';
    const debugSelector=':is(button,[role="button"])[aria-label*="debug" i]';
    for(const bar of document.querySelectorAll('nav,[role="toolbar"],header')) {
      const control=bar.querySelector(runSelector) || bar.querySelector(debugSelector);
      if(!control || !bar.getClientRects().length)continue;
      const submit=bar.querySelector('[data-e2e-locator="console-submit-button"]');
      let fallback;
      for(let branch=control;branch!==bar;branch=branch.parentElement) {
        const row=branch.parentElement, style=getComputedStyle(row);
        if(!style.display.includes("flex") || !style.flexDirection.startsWith("row"))continue;
        if(!fallback)fallback=branch;
        // Leave the animated Run/Debug group intact. Use its slot in the outer action row.
        if(row!==bar && (!submit || branch.contains(submit)) && parseFloat(style.columnGap)>0)
          return branch;
      }
      if(fallback)return fallback;
    }
  }

  function mount(slug) {
    const host=document.createElement("div");
    host.id="freecode-panel";
    const root=host.attachShadow({mode:"open"});
    const lifetime=new AbortController();
    const {signal}=lifetime;
    const appearance=matchMedia("(prefers-color-scheme: dark)");
    function followTheme() {
      const themeElements=[document.documentElement,document.body].filter(Boolean);
      let theme;
      for(const el of themeElements) {
        const data=el.getAttribute("data-theme") || el.getAttribute("data-color-mode");
        theme=["dark","light"].includes(data) ? data : ["dark","light"].find(t=>el.classList.contains(t));
        if(theme)break;
      }
      host.dataset.theme=theme || (appearance.matches ? "dark" : "light");
      if(document.body)host.style.setProperty("--desk-font",getComputedStyle(document.body).fontFamily);
    }
    followTheme();
    const observer=new MutationObserver(followTheme);
    for(const el of [document.documentElement,document.body].filter(Boolean))
      observer.observe(el,{attributes:true,attributeFilter:["class","data-theme","data-color-mode"]});
    appearance.addEventListener("change",followTheme,{signal});

    const element=(tag,text,parent,cls)=>{
      const el=document.createElement(tag);
      if(text)el.textContent=text;
      if(cls)el.className=cls;
      parent.append(el);return el;
    };
    const button=(label,parent,cls)=>{
      const b=element("button",label,parent,cls);b.type="button";return b;
    };
    const sheet=element("link","",root);
    sheet.rel="stylesheet";sheet.href=api.runtime.getURL("desk.css");
    const bulb=button("",root,"bulb");
    bulb.setAttribute("aria-label","Open freeCode");
    bulb.setAttribute("aria-controls","freecode-reports");
    const glyph=element("span","",bulb,"bulb-glyph");glyph.setAttribute("aria-hidden","true");
    const pane=element("section","",root,"panel");pane.id="freecode-reports";
    pane.setAttribute("popover","manual");
    pane.setAttribute("aria-label","freeCode");
    const header=element("header","",pane), title=element("div","",header);
    element("small","freeCode",title);
    const problemTitle=slug.split("-").map(w=>w[0].toUpperCase()+w.slice(1)).join(" ");
    const heading=element("h2","Company matches",title);
    const close=button("\u00d7",header,"close");
    close.setAttribute("aria-label","Close freeCode");
    const evidence=element("div","",pane,"body");
    const footer=element("footer","",pane,"settings-footer");
    const toggle=button("",footer,"setting");toggle.setAttribute("role","switch");
    element("span","Autocomplete",toggle);
    const track=element("span","",toggle,"track");
    track.setAttribute("aria-hidden","true");
    function paint() {
      const on=autocomplete.value;
      toggle.setAttribute("aria-checked",String(on));
      bulb.title="freeCode \u00b7 Autocomplete "+(on?"on":"off");
      glyph.style.setProperty("--bulb-url",`url("${api.runtime.getURL("icons/bulb-"+(on?"on":"off")+".svg")}")`);
    }
    function setAutocomplete(value){
      autocomplete.request(value).catch(()=>{toggle.title="Could not save the setting. Click to retry.";});
    }
    let drag=null, ignoreClick=false;
    toggle.onclick=()=>{
      if(!ignoreClick)setAutocomplete(!autocomplete.value);
      ignoreClick=false;
    };
    track.onpointerdown=event=>{
      if(!event.isPrimary || event.button!==0)return;
      ignoreClick=false;
      drag={id:event.pointerId,start:event.clientX,offset:autocomplete.value?1:0};
      track.setPointerCapture(event.pointerId);
    };
    track.onpointermove=event=>{
      if(!drag || drag.id!==event.pointerId)return;
      const change=(event.clientX-drag.start)/16;
      track.style.setProperty("--thumb",Math.max(0,Math.min(1,drag.offset+change))*16+"px");
    };
    track.onpointerup=event=>{
      if(!drag || drag.id!==event.pointerId)return;
      const distance=event.clientX-drag.start;
      if(Math.abs(distance)>3){
        ignoreClick=true;
        setAutocomplete(distance>0);
        setTimeout(()=>{ignoreClick=false;},0);
      }
      drag=null;track.style.removeProperty("--thumb");
    };
    track.onpointercancel=()=>{drag=null;ignoreClick=false;track.style.removeProperty("--thumb");};
    toggle.onkeydown=event=>{
      if(event.key==="ArrowLeft" || event.key==="ArrowRight"){
        event.preventDefault();setAutocomplete(event.key==="ArrowRight");
      }
    };
    evidence.id="freecode-evidence";evidence.setAttribute("role","region");
    heading.id="freecode-matches-heading";evidence.setAttribute("aria-labelledby",heading.id);
    pane.setAttribute("aria-label","Company matches for "+problemTitle);
    const evidenceSession=globalThis.mountDeskEvidence(evidence,slug,footer);
    function positionPanel() {
      if(!pane.matches(":popover-open"))return;
      const bounds=bulb.getBoundingClientRect(), margin=8;
      const visualViewport=window.visualViewport;
      const viewportWidth=visualViewport?.width || document.documentElement.clientWidth;
      const viewportHeight=visualViewport?.height || document.documentElement.clientHeight;
      const minX=(visualViewport?.offsetLeft || 0)+margin;
      const minY=(visualViewport?.offsetTop || 0)+margin;
      const maxY=minY+viewportHeight-2*margin;
      pane.style.maxWidth=Math.max(0,viewportWidth-2*margin)+"px";
      pane.style.left=Math.max(minX,Math.min(bounds.left,minX+viewportWidth-2*margin-pane.offsetWidth))+"px";
      const belowAnchor=Math.max(minY,Math.min(maxY,bounds.bottom+margin));
      const aboveAnchor=Math.max(minY,Math.min(maxY,bounds.top-margin));
      const below=maxY-belowAnchor, above=aboveAnchor-minY;
      // Keep the switch under the pointer while the action button and results
      // change. Only the viewport and toolbar position determine panel size.
      const preferredHeight=400;
      const opensAbove=below<preferredHeight && above>below;
      pane.dataset.placement=opensAbove ? "above" : "below";
      pane.style.height=Math.min(preferredHeight,opensAbove ? above : below)+"px";
      pane.style.top=(opensAbove ? aboveAnchor : belowAnchor)+"px";
    }
    function place() {
      const slot=toolbarSlot();
      if(!slot) {
        if(host.isConnected){open(false,false);host.remove();}
        return;
      }
      if(host.nextElementSibling!==slot || host.parentElement!==slot.parentElement){
        slot.before(host);
        open(keepOpen,false);
      }
    }
    function open(value,focus=true,keyboardEntry=false) {
      close.toggleAttribute("data-keyboard-entry",value && keyboardEntry);
      keepOpen=value;pane.hidden=!value;bulb.setAttribute("aria-expanded",String(value));
      evidenceSession?.setPanelOpen(value);
      bulb.setAttribute("aria-label",value?"Close freeCode":"Open freeCode");
      if(value && host.isConnected){pane.showPopover();positionPanel();}
      else if(pane.matches(":popover-open"))pane.hidePopover();
      if(focus)(value?close:bulb).focus({preventScroll:true});
    }
    // Older browsers may have missed an in-page transition while hidden.
    // Never act on a link or search belonging to the previous problem.
    root.addEventListener("click",event=>{
      if(slugForLocation()===slug)return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if(event.composedPath().includes(bulb))keepOpen=true;
      sync();
    },{capture:true,signal});
    bulb.onclick=event=>open(!keepOpen,true,event.detail===0);
    close.onblur=()=>close.removeAttribute("data-keyboard-entry");
    close.onclick=()=>open(false);
    function outside(event) {
      if(keepOpen && !event.composedPath().includes(host))open(false,false);
    }
    document.addEventListener("pointerdown",outside,{capture:true,signal});
    root.addEventListener("keydown",e=>{
      if(e.key==="Escape" && keepOpen){open(false);e.preventDefault();}
      e.stopPropagation();
    });
    root.addEventListener("keyup",e=>e.stopPropagation());
    window.addEventListener("resize",positionPanel,{signal});
    window.addEventListener("scroll",positionPanel,{capture:true,signal});
    window.visualViewport?.addEventListener("resize",positionPanel,{signal});
    window.visualViewport?.addEventListener("scroll",positionPanel,{signal});
    paint();place();
    document.dispatchEvent(new Event("freecode-discover-cpp"));
    return {paint,place,dispose(){
      lifetime.abort();
      observer.disconnect();
      evidenceSession.dispose();
      host.remove();
    }};
  }
  function slugForLocation() {
    return location.pathname.match(/^\/(?:contest\/[\w-]+\/)?problems\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/|$)/)?.[1] || "";
  }
  function sync() {
    const slug=slugForLocation();
    if(slug===route){session?.place();return;}
    session?.dispose();session=null;route=slug;
    if(slug)session=mount(slug);else keepOpen=false;
  }
  sync();window.addEventListener("popstate",sync);window.addEventListener("pageshow",sync);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync();});
  window.navigation?.addEventListener("currententrychange",sync);
  setInterval(()=>{if(!document.hidden)sync();},600);
})();
