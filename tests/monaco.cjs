const assert=require("node:assert/strict");
global.window=global;
global.location={pathname:"/problems/two-sum/description/"};
const listeners={};
global.document={
  documentElement:{dataset:{freecodeSuggestions:"on"}},
  querySelector:()=>({dataset:{e2eLang:"python3"}}),
  addEventListener:(name,fn)=>{listeners[name]=fn;}
};
global.MutationObserver=class {observe(){}};
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.addEventListener=()=>{};
require("../extension/cpp-engine.js");
require("../extension/cpp-insert.js");
require("../extension/evidence/parameters.js");
require("../extension/evidence/typed-parameters.js");
require("../extension/evidence/documented-parameters.js");
require("../extension/evidence/language-engine.js");
const providers=new Map();
global.monaco={
  languages:{
    CompletionItemKind:{Method:1,Field:2,Function:3,Class:4,Variable:5},
    CompletionItemInsertTextRule:{InsertAsSnippet:4},
    registerCompletionItemProvider:(language,provider)=>providers.set(language,provider)
  },
  Range:class {constructor(...value){this.value=value;}},
  editor:{onDidCreateEditor:()=>{},getEditors:()=>[]}
};
require("../extension/cpp-native.js");
for(const id of ["cpp","python3","javascript","mysql","golang","pgsql","html","css","cangjie"])assert(providers.has(id),id);
function model(language,source){return {getLanguageId:()=>language,getValue:()=>source,getOffsetAt:()=>source.length};}
let result=providers.get("python3").provideCompletionItems(model("python3","items = []\nitems.ap"),{lineNumber:2,column:9});
assert(result.suggestions.some(item=>item.label==="append"&&item.insertText==="append($0)"));
result=providers.get("javascript").provideCompletionItems(model("javascript","const values = [];\nvalues.fi"),{lineNumber:2,column:10});
assert(result.suggestions.some(item=>item.label==="filter"&&item.insertText==="filter($0)"));
result=providers.get("mysql").provideCompletionItems(model("mysql","SEL"),{lineNumber:1,column:4});
assert(result.suggestions.some(item=>item.label==="SELECT"));
result=providers.get("cpp").provideCompletionItems(model("cpp","std::vector<int> nums;\nnums.pu"),{lineNumber:2,column:8});
assert(result.suggestions.some(item=>item.label==="push_back"));
console.log("Native completion providers register for delayed language grammars and produce C++, Python, JavaScript and SQL edits.");
