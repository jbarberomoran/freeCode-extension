const assert=require("node:assert/strict");
require("../extension/cpp-insert.js");
const answer={details:{
  push_back:{kind:"method",insertText:"push_back()",cursorOffset:10},
  size:{kind:"method",insertText:"size()",cursorOffset:6},
  first:{kind:"field",insertText:"first",cursorOffset:5}
}};
const edit=(word,right)=>globalThis.freeCodeCppEdit(answer,word,right);
assert.deepEqual(edit("push_back",""),{kind:"method",text:"push_back()",caret:10,consume:0});
assert.deepEqual(edit("push_back","sh_old()"),{kind:"method",text:"push_back()",caret:10,consume:8});
assert.deepEqual(edit("size"," ()"),{kind:"method",text:"size ()",caret:7,consume:3});
assert.deepEqual(edit("push_back","(42)"),{kind:"method",text:"push_back",caret:9,consume:0});
assert.deepEqual(edit("first","st;"),{kind:"field",text:"first",caret:5,consume:2});
console.log("Completion edits preserve existing parenthesis pairs, arguments and identifier suffixes.");
