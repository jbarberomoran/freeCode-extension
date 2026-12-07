const assert=require("node:assert/strict");
globalThis.window=globalThis;
require("../extension/cpp-engine.js");
require("../extension/cpp-insert.js");
const list=code=>globalThis.FreeCodeCpp.suggest(code).items;
assert(list("void f(std::vector<int>& nums) {\n nums.p").includes("push_back"));
assert(list("std::string label;\nlabel.sub").includes("substr"));
assert(list("TreeNode* root;\nroot->l").includes("left"));
assert(list("std::vector<std::vector<int>>& grid;\ngrid.p").includes("push_back"));
assert(list("std::vec").includes("vector"));
assert.deepEqual(list("if"),[]);
assert.deepEqual(list("// nums.p"),[]);
assert.deepEqual(list("std::vector<int> nums; // nums.p"),[]);
assert.deepEqual(list("std::string text;\n\"text.s"),[]);
assert.deepEqual(list("void f(){std::vector<int> local;}\nlocal"),[]);
let provider, registrations=0;
globalThis.location={pathname:"/problems/two-sum/description/"};
globalThis.document={documentElement:{dataset:{freecodeSuggestions:"on"}},addEventListener:()=>{}};
globalThis.monaco={
  languages:{CompletionItemInsertTextRule:{InsertAsSnippet:4},CompletionItemKind:{Method:1,Field:2,Function:3,Class:4,Variable:5},registerCompletionItemProvider(language,item){assert.equal(language,"cpp");provider=item;registrations+=1;}},
  editor:{
    onDidCreateEditor(callback){globalThis.newEditor=callback;},
    getEditors(){return [globalThis.fakeEditor];}
  },
  Range:class Range {constructor(...values){this.values=values;}}
};
const listeners=[];
const eventModel={getLanguageId:()=> "cpp",getValue:()=> "std::vector<int> values;\nvalues.",getOffsetAt:()=>40};
globalThis.fakeEditor={
  onDidChangeModelContent(listener){listeners.push(listener);},
  getModel:()=>eventModel,getPosition:()=>({lineNumber:2,column:8}),
  hasTextFocus:()=>true,
  trigger(...args){globalThis.lastTrigger=args;}
};
globalThis.setTimeout=callback=>{globalThis.queuedTimeout=callback;return 1;};
globalThis.clearTimeout=()=>{};
globalThis.addEventListener=()=>{};
globalThis.MutationObserver=class {observe(){}};
require("../extension/cpp-native.js");
assert(provider);
const source="std::vector<int> values;\nvalues.pu";
const model={getValue:()=>source,getOffsetAt:()=>source.length};
const outcome=provider.provideCompletionItems(model,{lineNumber:2,column:10});
assert(outcome.suggestions.some(item=>item.label==="push_back"));
assert.deepEqual(outcome.suggestions[0].range.values,[2,8,2,10]);
assert(outcome.suggestions.every(item=>item.preselect===false));
assert.deepEqual(provider.provideCompletionItems({getValue:()=>"// values.p",getOffsetAt:()=>11},{lineNumber:1,column:12}).suggestions,[]);
assert.deepEqual(provider.provideCompletionItems({getValue:()=>"\"values.p",getOffsetAt:()=>9},{lineNumber:1,column:10}).suggestions,[]);
assert.equal(document.documentElement.dataset.freecodeCpp,"ready");
listeners[0]({changes:[{text:"."}]});
queuedTimeout();
assert.deepEqual(globalThis.lastTrigger,["freecode","editor.action.triggerSuggest",{}]);
listeners[0]({changes:[{text:"x"}]});
queuedTimeout();
assert.deepEqual(globalThis.lastTrigger,["freecode","editor.action.triggerSuggest",{}]);
assert.equal(globalThis.FreeCodeInstallCppMonaco(globalThis.monaco),false);
assert.equal(registrations,1);
console.log("C++ engine and native Monaco adapter checks passed.");
