const assert=require("node:assert/strict");
const cases=require("./documented-cases.json");
require("../extension/evidence/parameters.js");
require("../extension/evidence/documented-parameters.js");
for(const sample of cases){
  const result=global.FreeCodeDocumentedParameters.suggest(sample.lang,sample.source);
  assert(result,`${sample.lang} should claim its documented parameter context`);
  assert(result.items.includes(sample.label),`${sample.lang} should suggest ${sample.label}: ${JSON.stringify(result)}`);
  for(const label of sample.forbidden||[])assert(!result.items.includes(label),`${sample.lang} must not suggest ${label}`);
}
assert.deepEqual(global.FreeCodeDocumentedParameters.suggest("python3","def solve(value):\n  value.ap").items,[],"untyped active parameters are safely muted");
assert.deepEqual(global.FreeCodeDocumentedParameters.suggest("python3","def solve(value: int):\n  value.bi").items,[],"documented scalar receivers are muted");
assert.equal(global.FreeCodeDocumentedParameters.suggest("javascript","/** @param {number[]} nums */\nfunction solve(nums) {\n  unknown.fi"),null,"unknown receivers are not claimed");
assert.equal(global.FreeCodeDocumentedParameters.suggest("ruby","if"),null,"control words are not completed");
assert.deepEqual(global.FreeCodeDocumentedParameters.suggest("python3","def helper(old: List[int]):\n  old.ap\ndef solve(value):\n  value.ap").items,[],"adjacent helper annotations do not leak into the active function");
assert.equal(global.FreeCodeDocumentedParameters.suggest("python3","def helper(old: List[int]):\n  old.ap\ndef solve(value):\n  old.ap"),null,"parameters from another function are not claimed");
assert.deepEqual(global.FreeCodeDocumentedParameters.suggest("python3","def solve(nums: List[int]):\n  nums = 1\n  nums.ap").items,[],"normal reassignment suppresses stale parameter methods");
assert(global.FreeCodeDocumentedParameters.suggest("python3","def solve(queue: Deque[int]):\n  queue.appe").items.includes("appendleft"),"deque methods stay distinct from list methods");
assert(global.FreeCodeDocumentedParameters.suggest("python3","def solve(seen: Set[int]):\n  seen.di").items.includes("discard"),"set methods stay distinct from list methods");
assert.deepEqual(global.FreeCodeDocumentedParameters.suggest("python3","def solve(value: Dict[str, List[int]]):\n  value.ap").items,[],"maps win over nested List generic arguments");
assert(global.FreeCodeDocumentedParameters.suggest("javascript","function solve(seen: Set<number>) {\n  seen.ad").items.includes("add"),"JavaScript Set members are available");
assert(global.FreeCodeDocumentedParameters.suggest("php","function solve(array $nums, string $word) {\n  strlen($wo").items.includes("$word"),"inline PHP string types select strlen arguments");
assert.deepEqual(global.FreeCodeDocumentedParameters.suggest("php","function solve(array $nums, string $word) {\n  count($wo").items,[],"PHP count excludes string parameters");
assert.deepEqual(global.FreeCodeDocumentedParameters.suggest("erlang","-spec f([integer()], #{atom()=>integer()}) -> ok.\nf(Nums, M) ->\n maps:keys(N"),{items:[],prefix:"N",details:{}},"Erlang maps calls reject list parameters");
assert(global.FreeCodeDocumentedParameters.suggest("erlang","-spec f([integer()], #{atom()=>integer()}) -> ok.\nf(Nums, M) ->\n maps:keys(M").items.includes("M"),"Erlang maps calls select map parameters");
assert.deepEqual(global.FreeCodeDocumentedParameters.suggest("racket","(define/contract (f nums target)\n (-> (listof exact-integer?) exact-integer? exact-integer?)\n (map nu"),{items:[],prefix:"nu",details:{}},"Racket map first argument does not receive list values");


const items=(lang,code)=>global.FreeCodeDocumentedParameters.suggest(lang,code)?.items || [];
assert(items("python3","def solve(values: List[Dict[str,int]]):\n values.ap").includes("append"));
assert.deepEqual(items("typescript","/** @param {number[]} x */\nfunction solve(x: number) {\n x.fi"),[]);
assert(items("python3","def solve(nums: List[int]):\n nums.").includes("append"));
assert(items("erlang","-spec f([integer()]) -> ok.\nf(Nums) ->\n lists:map(F, Nu").includes("Nums"));
assert.deepEqual(items("erlang","-spec f([integer()]) -> ok.\nf(Nums) ->\n lists:map(Nu"),[]);
assert(items("racket","(define/contract (f nums)\n (-> (listof integer?) integer?)\n (filter even? nu").includes("nums"));
console.log("Documented parameter completions passed.");
