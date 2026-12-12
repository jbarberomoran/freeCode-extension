// Uses native pointer events from the offscreen WebKit harness. Synthetic
// DOM events are deliberately insufficient because Web matches requires a
// trusted user action before it can search.
(() => {
  const root=document.querySelector("#freecode-panel")?.shadowRoot;
  if(!root)return {pending:true,stage:"mount"};
  const state=JSON.parse(sessionStorage.getItem("freecode-toggle-test") || "{\"stage\":0}");
  // Session storage survives the reload. Window properties only survive until
  // the new document commits, which can take longer than the harness poll.
  if(state.stage===5 && window.freeCodeNativeClicks)return {pending:true,stage:"waiting for reload"};
  const save=(stage,extra={})=>sessionStorage.setItem("freecode-toggle-test",JSON.stringify({...state,...extra,stage}));
  const panel=root.querySelector(".panel");
  const autocomplete=root.querySelector('.setting[role="switch"]:not(.web-search-toggle)');
  const web=root.querySelector('.web-search-toggle[role="switch"]');
  if(!panel || !autocomplete || !web)return {pending:true,stage:"controls"};
  if(panel.hidden){root.querySelector(".bulb").click();return {pending:true,stage:"open"};}
  if(autocomplete.disabled)return {pending:true,stage:"autocomplete load"};
  const layout=()=>{
    const box=node=>{const rect=node.getBoundingClientRect();return [rect.x,rect.y,rect.width,rect.height];};
    const footer=root.querySelector(".settings-footer"), body=root.querySelector(".body");
    return {panel:box(panel),footer:box(footer),web:box(web),autocomplete:box(autocomplete),viewport:[innerWidth,innerHeight],scrolls:body.scrollHeight>body.clientHeight,bodyOverflow:getComputedStyle(body).overflowY};
  };
  const stable=(before,after)=>["panel","footer","web","autocomplete"].every(key=>
    before[key].every((value,index)=>Math.abs(value-after[key][index])<1)) &&
    after.panel[0]>=0 && after.panel[1]>=0 && after.panel[0]+after.panel[2]<=after.viewport[0] && after.panel[1]+after.panel[3]<=after.viewport[1] &&
    after.footer[1]>=after.panel[1] && after.footer[1]+after.footer[3]<=after.panel[1]+after.panel[3] &&
    ["auto","scroll"].includes(after.bodyOverflow);
  if(state.stage===0){
    if(web.getAttribute("aria-checked")!=="false")return {pending:true,stage:"web default"};
    if(autocomplete.getAttribute("aria-checked")!=="true")return {nativeInserted:false,error:"Fresh autocomplete default"};
    window.freeCodeNativeClicks={web:0,autocomplete:0};
    for(const [name,button] of [["web",web],["autocomplete",autocomplete]])
      button.addEventListener("click",event=>{if(event.isTrusted)++window.freeCodeNativeClicks[name];});
    save(1,{layout:layout()});
    return {pending:true,action:{selector:".web-search-toggle",count:1}};
  }
  if(state.stage===1){
    if(web.getAttribute("aria-checked")!=="true")return {pending:true,stage:"enable web search"};
    if(!stable(state.layout,layout()))return {nativeInserted:false,error:"Enabling automatic search moved the panel"};
    save(2);
    // Two physical clicks must resolve to the starting state. This catches a
    // controller that calculates each click from a stale persisted value.
    return {pending:true,action:{selector:".web-search-toggle",count:2}};
  }
  if(state.stage===2){
    if(web.getAttribute("aria-checked")!=="true")return {pending:true,stage:"rapid web updates"};
    if(!stable(state.layout,layout()))return {nativeInserted:false,error:"Rapid web changes moved the panel"};
    save(3);
    return {pending:true,action:{selector:'.setting[role="switch"]:not(.web-search-toggle)',count:1}};
  }
  if(state.stage===3){
    if(autocomplete.disabled || autocomplete.getAttribute("aria-checked")!=="false")return {pending:true,stage:"disable autocomplete"};
    save(4);
    return {pending:true,action:{selector:'.setting[role="switch"]:not(.web-search-toggle)',count:2}};
  }
  if(state.stage===4){
    if(autocomplete.disabled || autocomplete.getAttribute("aria-checked")!=="false")return {pending:true,stage:"rapid autocomplete updates"};
    if(!stable(state.layout,layout()))return {nativeInserted:false,error:"Rapid autocomplete changes moved the panel"};
    const clicks=window.freeCodeNativeClicks;
    if(clicks.web!==3 || clicks.autocomplete!==3)return {nativeInserted:false,error:"Switch click missed",clicks};
    save(5);
    return {pending:true,reload:true};
  }
  if(state.stage===5){
    if(autocomplete.disabled || web.getAttribute("aria-checked")!=="true" || autocomplete.getAttribute("aria-checked")!=="false")
      return {pending:true,stage:"restore persisted settings"};
    if(!stable(state.layout,layout()))return {nativeInserted:false,error:"Reload changed the panel height"};
    root.querySelector("#freecode-tab-internal").addEventListener("click",event=>{
      if(event.isTrusted)window.freeCodeInternalClicked=true;
    });
    save(6);
    return {pending:true,action:{selector:"#freecode-tab-internal",count:1}};
  }
  if(state.stage===6){
    const internal=root.querySelector("#freecode-view-internal");
    if(!window.freeCodeInternalClicked)return {pending:true,stage:"Internal matches click"};
    if(root.querySelector("#freecode-tab-internal")?.getAttribute("aria-selected")!=="true")
      return {nativeInserted:false,error:"Internal matches did not open"};
    if(internal?.getAttribute("aria-busy")!=="false")
      return {pending:true,stage:"Internal matches loading"};
    if(!stable(state.layout,layout()))return {nativeInserted:false,error:"Internal matches moved the footer"};
    return {nativeInserted:true,web:true,autocomplete:false};
  }
  return {nativeInserted:false,error:"unknown stage"};
})()
