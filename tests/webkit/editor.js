// The runner supplies the same parameter fixtures to each packaged browser extension.
(cases => {
  const m = window.monaco;
  if (!m?.editor || document.documentElement.dataset.freecodeAutocomplete !== "ready" ||
      document.documentElement.dataset.freecodeSuggestions !== "on") return {pending:true};
  const run = window.__freeCodeEditorTest ||= {index:0, results:[], editor:m.editor.getEditors().find(e => e.getModel())};
  if (!run.editor) return {pending:true};
  if (run.index === cases.length) return {nativeInserted:run.results.every(row => row.ok), results:run.results};
  const test = cases[run.index];
  const id = test.lang === "go" ? "golang" : test.lang;
  const suggest = code => id === "cpp" ? window.FreeCodeCpp.suggest(code) : window.freeCodeLanguage.suggest(id,code);
  const editor = run.editor;
  if (!run.waiting) {
    editor.trigger("keyboard","hideSuggestWidget",{});
    const last = run.model;
    run.model = m.editor.createModel(test.source.slice(0,-1),id);
    editor.setModel(run.model);
    last?.dispose();
    editor.focus();
    editor.setPosition(run.model.getPositionAt(run.model.getValueLength()));
    editor.trigger("keyboard","type",{text:test.source.slice(-1)});
    run.waiting=true;
    run.tries=0;
    return {pending:true};
  }
  const rows = [...document.querySelectorAll(".suggest-widget.visible .monaco-list-row")];
  const index = rows.findIndex(row => row.querySelector(".label-name")?.textContent === test.label);
  if (index < 0 && ++run.tries < (run.index === 0 ? 18 : 6)) {
    editor.focus();
    editor.trigger("keyboard","editor.action.triggerSuggest",{});
    return {pending:true};
  }
  if (index >= 0) {
    editor.trigger("keyboard","selectFirstSuggestion",{});
    for (let i=0; i<index; i++) editor.trigger("keyboard","selectNextSuggestion",{});
    editor.trigger("keyboard","acceptSelectedSuggestion",{});
  }
  const output = run.model.getLineContent(run.model.getLineCount());
  const items = suggest(test.source).items;
  const header = test.source.slice(0,test.source.lastIndexOf("\n")+1);
  const silent = ["if","while","untypedReceiver.ap"].every(input => !suggest(header+input).items.length);
  const ok = index>=0 && items.includes(test.label) && !(test.forbidden || []).some(x => items.includes(x)) &&
             output===test.line && silent && run.model.getLanguageId()===id;
  run.results.push({lang:test.lang,ok,output,silent,...(ok ? {} : {expected:test.line,items,model:run.model.getLanguageId(),visible:rows.map(r=>r.textContent).slice(0,5)})});
  run.index++;
  run.waiting=false;
  return {pending:true};
})(FREECODE_BROWSER_CASES)
