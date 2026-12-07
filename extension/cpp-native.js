/* Main-world LeetCode adapter. Uses Monaco's public completion/editor APIs. */
(() => {
  "use strict";
  const engine=globalThis.FreeCodeCpp;
  const languageEngine=globalThis.freeCodeLanguage;
  if(!engine&&!languageEngine) return;
  const state=globalThis.FreeCodeCppNativeState ||= {
    monacos:new WeakSet(), editors:new WeakSet(), timers:new WeakMap(), providers:new WeakMap()
  };
  const allowed=()=>/^\/(?:problems|contest\/[^/]+\/problems)\//.test(location.pathname);
  const enabled=()=>document.documentElement.dataset.freecodeSuggestions==="on";
  let recentEditor;
  const analysisCache = new WeakMap();
  function suggestionsFor(model,position,fallbackLanguage="") {
    const modelLanguage=model.getLanguageId?.()||fallbackLanguage;
    const pickerLanguage=document.querySelector?.('[data-e2e-locator="lang-selector-button"]')?.dataset.e2eLang||"";
    const language=["cpp","c++"].includes(String(modelLanguage).toLowerCase()) ? modelLanguage :
      languageEngine?.supports(modelLanguage)?modelLanguage:pickerLanguage||modelLanguage;
    const offset=model.getOffsetAt(position);
    const version=model.getVersionId?.();
    const previous=analysisCache.get(model);
    if(version!==undefined && previous?.version===version && previous.offset===offset && previous.language===language) return previous.answer;
    const before=model.getValue().slice(0,offset);
    const answer=["cpp","c++"].includes(String(language).toLowerCase()) && engine
      ? engine.suggest(before) : languageEngine?.suggest(language,before) || {items:[],prefix:"",details:{}};
    if(version!==undefined)analysisCache.set(model,{version,offset,language,answer});
    return answer;
  }
  function attachEditor(editor) {
    if(!editor?.onDidChangeModelContent || state.editors.has(editor)) return;
    state.editors.add(editor);
    const suggest=()=>{
      const model=editor.getModel?.(), position=editor.getPosition?.();
      if(!enabled() || !allowed() || !editor.hasTextFocus?.() || !model || !position) return;
      const answer=suggestionsFor(model,position);
      if(answer.items.length) {
        recentEditor=editor;
        editor.trigger("freecode","editor.action.triggerSuggest",{});
      }
    };
    editor.onDidChangeModelContent(event=>{
      const typing=event.changes?.some(change=>/^[A-Za-z_.>:]+$/.test(change.text));
      if(!typing || !enabled()) return;
      clearTimeout(state.timers.get(editor));
      state.timers.set(editor,setTimeout(suggest,70));
    });
    editor.onDidDispose?.(()=>clearTimeout(state.timers.get(editor)));
  }
  function install(monaco) {
    if(!allowed() || !monaco?.languages?.registerCompletionItemProvider) return false;
    if(state.monacos.has(monaco)) return false;
    state.monacos.add(monaco);
    const providers=state.providers.get(monaco)||new Set();
    state.providers.set(monaco,providers);
    // LeetCode loads Monaco grammars asynchronously. Registering against each known
    // language ID here ensures a later grammar load still receives this provider.
    const targets=languageEngine ? ["cpp","plaintext","html","css","vue","golang","pgsql",...languageEngine.languageIds] : ["cpp"];
    const uniqueTargets=targets.filter((language,index,list)=>list.indexOf(language)===index);
    for(const language of uniqueTargets) {
      if(providers.has(language))continue;
      providers.add(language);
      monaco.languages.registerCompletionItemProvider(language,{
      triggerCharacters:[".",">",":"],
      provideCompletionItems(model,position) {
        if(!enabled() || !allowed()) return {suggestions:[]};
        const offset=model.getOffsetAt(position);
        const answer=suggestionsFor(model,position,language);
        const right=model.getLineContent ? model.getLineContent(position.lineNumber).slice(position.column-1) :
          model.getValue().slice(offset).split("\n",1)[0];
        const kinds=monaco.languages.CompletionItemKind;
        const icon={method:kinds.Method,field:kinds.Field,algorithm:kinds.Function,type:kinds.Class,local:kinds.Variable};
        return {suggestions:answer.items.map((label,index)=>{
          const edit=globalThis.freeCodeCppEdit(answer,label,right);
          const item={
            label,kind:icon[edit.kind] ?? kinds.Variable,insertText:edit.text,
            sortText:String(index).padStart(2,"0"),preselect:false,
            range:new monaco.Range(position.lineNumber,position.column-answer.prefix.length,
              position.lineNumber,position.column+edit.consume)
          };
          if(edit.caret<edit.text.length){
            item.insertText=edit.text.slice(0,edit.caret)+"$0"+edit.text.slice(edit.caret);
            item.insertTextRules=monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
          }
          return item;
        })};
      }
      });
    }
    monaco.editor?.onDidCreateEditor?.(attachEditor);
    monaco.editor?.getEditors?.().forEach(attachEditor);
    document.documentElement.dataset.freecodeCpp="ready";
    document.documentElement.dataset.freecodeAutocomplete="ready";
    return true;
  }
  new MutationObserver(()=>{
    if(!enabled() && recentEditor){
      recentEditor.trigger("freecode","hideSuggestWidget",{});
      recentEditor=undefined;
    }
  }).observe(document.documentElement,{attributes:true,attributeFilter:["data-freecode-suggestions"]});
  let timer=0, attempts=0;
  function discover() {
    clearTimeout(timer);
    if(!allowed()) return;
    if(state.monacos.has(globalThis.monaco) || install(globalThis.monaco)) return;
    if(attempts++<240) timer=setTimeout(discover,250);
  }
  // Capture client-side navigation without polling unrelated pages forever.
  document.addEventListener("click",()=>{attempts=0;setTimeout(discover,0);},true);
  globalThis.addEventListener("popstate",()=>{attempts=0;discover();});
  document.addEventListener("freecode-discover-cpp",()=>{attempts=0;discover();});
  globalThis.FreeCodeInstallCppMonaco=install;
  discover();
})();
