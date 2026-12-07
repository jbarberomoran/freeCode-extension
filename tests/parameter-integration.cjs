// Run the complete shipped MAIN-world pipeline against every picker language.
const assert = require("node:assert/strict");
const path = require("node:path");
const manifest = require("../extension/manifest.json");
for (const script of manifest.content_scripts.find(entry => entry.world === "MAIN").js) {
  if (script !== "cpp-native.js") require(path.join(__dirname, "../extension", script));
}
const cases = ["cpp","typed","documented"].flatMap(family => require("./"+family+"-cases.json"));
const expected = ["cpp","java","python3","python","javascript","typescript","csharp","c","go","kotlin",
  "swift","rust","ruby","php","dart","scala","elixir","erlang","racket"];
assert.deepEqual([...new Set(cases.map(c => c.lang))].sort(),expected.sort());
for (const c of cases) {
  const ask = src => c.lang==="cpp" ? FreeCodeCpp.suggest(src) : freeCodeLanguage.suggest(c.lang,src);
  const answer = ask(c.source);
  assert(answer.items.includes(c.label), c.lang + ": missing " + c.label);
  const edit = freeCodeCppEdit(answer,c.label,"");
  assert.equal(c.source.slice(0, c.source.length-answer.prefix.length).split("\n").at(-1)+edit.text, c.line, c.lang);
  for (const name of c.forbidden || []) assert(!answer.items.includes(name), c.lang + " unexpected " + name);
  for (const tail of ["if","while","unknownReceiver.ap"]) {
    assert.deepEqual(ask(c.source.slice(0,c.source.lastIndexOf("\n")+1)+tail).items,[],c.lang + " " + tail);
  }
}
assert.deepEqual(FreeCodeParameters.split("a: Map<String,List<Int>>, b: (Int, Int), c: [String: [Int]]"),
  ["a: Map<String,List<Int>>","b: (Int, Int)","c: [String: [Int]]"]);
assert.deepEqual(FreeCodeParameters.split("items: &'a [i32], target: i32", "rust"), ["items: &'a [i32]","target: i32"]);
for (const [lang, sample] of [
  ["javascript","function x(nums) { /*\n nums.fi"],
  ["python3",'def x(nums: list):\n    """example\n    nums.ap'],
  ["racket","(define (f nums) #|\n(reverse nu"],
  ["elixir","def f(nums), do: nums # Enum.ma"],
  ["erlang","solve(Nums) -> % lists:ma"]
]) assert.deepEqual(freeCodeLanguage.suggest(lang,sample).items,[],lang+" inside comment or string");
assert.deepEqual(freeCodeLanguage.suggest("python3","def helper(old: list[int]):\n    pass\ndef active(target: int):\n    old.ap").items,[]);
console.log("Parameter completion, edit ranges and control-flow suppression passed for 19 modes.");
