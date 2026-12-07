(()=>{
 const host=document.getElementById("freecode-panel"),root=host?.shadowRoot;
 if(!root)return {pending:true,title:document.title,url:location.href};
 const state=window.__panelCase ||= {step:0};
 const pane=root.querySelector('.panel'),bulb=root.querySelector('.bulb'),switcher=root.querySelector('.setting[role=switch]'),heading=root.querySelector('h2');
 const pending=()=>({pending:true,step:state.step});
 if(!state.step){
   const detail=root.querySelector('details.desk-evidence__card');
   if(!root.querySelector('.desk-evidence__company') || !detail)return pending();
   state.preloaded=pane.hidden && !root.querySelector('#freecode-view-internal li');
   state.punctuation=root.querySelector(".close").textContent==="\u00d7" && !bulb.title.includes("\u00c2");
   const labels=[...root.querySelectorAll('[role=tab]')].map(el=>el.textContent);
   state.tabs=labels.join('|')==='Web matches|Internal matches' && ![...root.querySelectorAll('button')].some(el=>/Manage dataset/i.test(el.textContent));
   state.heading=heading?.textContent;
   state.noRefresh=!root.querySelector('button[aria-label="Refresh company matches"]');
   state.collapsed=!detail.open;
   bulb.click();state.step++;return pending();
 }
 if(state.step===1){
   if(!pane.matches(':popover-open'))return pending();
   state.focused=root.activeElement?.classList.contains('close');
   const web=root.querySelector('#freecode-tab-web'),internal=root.querySelector('#freecode-tab-internal');
   const help=root.querySelector('.match-help'),info=root.querySelector('.source-info');
   const webToggle=root.querySelector('.web-search-toggle[role=switch]');
   const manualSearch=[...root.querySelectorAll('.desk-evidence__search-button')].find(button=>button.textContent==='Search web matches');
   const dividerCount=[root.querySelector('.match-bar'),webToggle]
     .filter(Boolean)
     .filter(node=>parseFloat(getComputedStyle(node).borderBottomWidth)>0).length;
   state.webSearchControl=Boolean(webToggle &&
     webToggle.closest('footer')===switcher.closest('footer') && webToggle.closest('footer')?.previousElementSibling===root.querySelector('.body') &&
     webToggle.textContent.includes('Auto web search') &&
     webToggle.getAttribute('aria-checked')==='false');
   state.manualSearch=Boolean(manualSearch && !manualSearch.hidden);
   state.singleWebDivider=dividerCount===1;
   state.webHelp=help.hidden && info.hidden;
   const amazon=root.querySelector('details[data-company="Amazon"]');
   amazon.querySelector('summary').click();
   const notes=[...amazon.querySelectorAll('li small')];
   state.sourceDates=amazon.open && notes.some(note=>note.textContent.includes("Jul 2025")) && notes.every(note=>
     / · (?:[A-Z][a-z]{2} \d{4}|Date unavailable)$/.test(note.textContent));
   amazon.querySelector('summary').click();
   web.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
   state.internal=!help.hidden && info.hidden && webToggle.getClientRects().length>0 && internal.getAttribute('aria-selected')==='true' && !root.querySelector('#freecode-view-internal').hidden && root.querySelector('#freecode-view-web').hidden && help.getAttribute('aria-label').includes('Internal') && !root.querySelector('#freecode-view-internal .web-search-toggle') && !root.querySelector('#freecode-view-internal .desk-evidence__search-button');
   internal.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));
   state.keyboard=web.getAttribute('aria-selected')==='true' && help.hidden && info.hidden && !root.querySelector('#freecode-view-web').hidden;
   switcher.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));state.step++;return pending();
 }
 if(state.step===2){
   if(switcher.disabled || switcher.getAttribute('aria-checked')!=='false')return pending();
   state.off=document.documentElement.dataset.freecodeSuggestions==='off';
   switcher.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));state.step++;return pending();
 }
 if(state.step===3){
   if(switcher.disabled || switcher.getAttribute('aria-checked')!=='true')return pending();
   root.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));state.step++;return pending();
 }
 if(pane.matches(':popover-open'))return pending();
 return {nativeInserted:state.preloaded&&state.punctuation&&state.sourceDates&&state.tabs&&state.webHelp&&state.webSearchControl&&state.manualSearch&&state.singleWebDivider&&state.internal&&state.keyboard&&state.heading==='Company matches'&&state.noRefresh&&state.collapsed&&state.focused&&state.off,...state};
})()
