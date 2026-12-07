/* Parameter-only completion for languages whose editor syntax is statically legible. */
(() => {
  "use strict";
  const identifier = /[A-Za-z_]\w*$/;
  const control = new Set("if else for while switch case when return throw catch try do class fun func fn def function".split(" "));
  const empty = prefix => ({items:[], prefix:prefix || "", details:{}});
  const tools = () => globalThis.FreeCodeParameters;
  const split = (text,family) => tools().split(text,family);
  const nativeResult = (prefix, signatures) => tools()?.result ? tools().result(prefix,signatures) : empty(prefix);
  const muted = prefix => tools()?.mute ? tools().mute(prefix) : empty(prefix);
  const groups={
    java:["java"], csharp:["csharp","c#"], kotlin:["kotlin"], swift:["swift"], rust:["rust"], dart:["dart"], scala:["scala"], c:["c"], go:["go","golang"]
  };
  const aliases=new Map(Object.entries(groups).flatMap(([family,names])=>names.map(name=>[name,family])));
  const members={
    java:{list:["add(value)","get(index)","set(index, value)","remove(index)","contains(value)","size()","isEmpty()","clear()"],queue:["offer(value)","poll()","peek()","size()","isEmpty()"],deque:["offerFirst(value)","offerLast(value)","pollFirst()","pollLast()","peekFirst()","peekLast()"],array:["length"],map:["get(key)","getOrDefault(key, value)","computeIfAbsent(key, mappingFunction)","put(key, value)","containsKey(key)","remove(key)","keySet()","values()","size()","isEmpty()"],set:["add(value)","contains(value)","remove(value)","size()","isEmpty()"],string:["charAt(index)","substring(begin, end)","contains(value)","indexOf(value)","startsWith(prefix)","endsWith(suffix)","length()"],tree:["val","left","right"],node:["val","next"]},
    csharp:{list:["Add(value)","Remove(value)","Contains(value)","Clear()","Count"],queue:["Enqueue(value)","Dequeue()","Peek()","Count"],stack:["Push(value)","Pop()","Peek()","Count"],array:["Length"],map:["TryGetValue(key, value)","Add(key, value)","ContainsKey(key)","Remove(key)","Keys","Values","Count"],set:["Add(value)","Remove(value)","Contains(value)","Count"],string:["Contains(value)","IndexOf(value)","Substring(start, length)","StartsWith(prefix)","EndsWith(suffix)","Length"],tree:["val","left","right"],node:["val","next"]},
    kotlin:{list:["get(index)","contains(value)","size","isEmpty()","map(transform)","filter(predicate)"],array:["size","get(index)","map(transform)","filter(predicate)"],mutableList:["add(value)","remove(value)","clear()","get(index)","contains(value)","size","isEmpty()"],map:["get(key)","containsKey(key)","keys","values","size","isEmpty()"],mutableMap:["put(key, value)","remove(key)","clear()","get(key)","containsKey(key)","keys","values"],set:["contains(value)","size","isEmpty()"],mutableSet:["add(value)","remove(value)","clear()","contains(value)","size"],string:["contains(value)","indexOf(value)","substring(start, end)","startsWith(prefix)","endsWith(suffix)","length"],tree:["val","left","right"],node:["val","next"]},
    swift:{array:["contains(value)","sorted()","map(transform)","filter(predicate)","count","isEmpty"],mutableArray:["append(value)","removeLast()","removeAll()","contains(value)","count","isEmpty"],map:["keys","values","count","isEmpty"],mutableMap:["updateValue(value, forKey: key)","removeValue(forKey: key)","keys","values","count","isEmpty"],set:["contains(value)","union(values)","count","isEmpty"],mutableSet:["insert(value)","remove(value)","contains(value)","count","isEmpty"],string:["contains(value)","hasPrefix(prefix)","hasSuffix(suffix)","split(separator)","count","isEmpty"],tree:["val","left","right"],node:["val","next"]},
    rust:{vec:["len()","is_empty()","iter()","contains(value)"],mutableVec:["push(value)","pop()","clear()","len()","is_empty()","iter()"],map:["get(key)","contains_key(key)","len()","is_empty()","iter()"],mutableMap:["insert(key, value)","remove(key)","get(key)","contains_key(key)","len()"],set:["contains(value)","len()","is_empty()","iter()"],mutableSet:["insert(value)","remove(value)","contains(value)","len()","is_empty()"],string:["len()","is_empty()","contains(value)","split(value)","trim()"],mutableString:["push(value)","push_str(value)","clear()","len()","is_empty()"],tree:["val","left","right"],node:["val","next"]},
    dart:{list:["add(value)","remove(value)","clear()","contains(value)","map(callback)","where(predicate)","length","isEmpty"],map:["containsKey(key)","putIfAbsent(key, value)","remove(key)","keys","values","clear()"],set:["add(value)","remove(value)","contains(value)","clear()","length","isEmpty"],string:["contains(value)","startsWith(prefix)","endsWith(suffix)","substring(start, end)","split(separator)","length","isEmpty"]},
    scala:{seq:["map(function)","filter(function)","foreach(function)","contains(value)","size","isEmpty","head","last"],array:["length","apply(index)","map(function)","filter(predicate)"],mutableSeq:["addOne(value)","remove(index)","clear()","map(function)","size","isEmpty"],map:["get(key)","contains(key)","keys","values","size","isEmpty"],mutableMap:["put(key, value)","remove(key)","get(key)","contains(key)","keys","values"],set:["contains(value)","size","isEmpty"],string:["contains(value)","indexOf(value)","substring(start, end)","startsWith(prefix)","endsWith(suffix)","length"],tree:["val","left","right"],node:["val","next"]},
    go:{tree:["Val","Left","Right"],node:["Val","Next"]},
    c:{tree:["val","left","right"],node:["val","next"]}
  };
  function strip(source, family) {
    let output="", state="code";
    for (let i=0;i<source.length;i+=1) {
      const c=source[i], n=source[i+1];
      if (state==="line") { output+=c==="\n" ? (state="code","\n") : " "; continue; }
      if (state==="block") { if (c==="*"&&n==="/") { output+="  "; i+=1; state="code"; } else output+=c==="\n"?"\n":" "; continue; }
      if (state==="quote") { if (c==="\\") { output+="  "; i+=1; } else if (c==='"') { output+=" "; state="code"; } else output+=c==="\n"?"\n":" "; continue; }
      if (c==="/"&&n==="/") { output+="  "; i+=1; state="line"; }
      else if (c==="/"&&n==="*") { output+="  "; i+=1; state="block"; }
      else if ((family==="swift"||family==="dart")&&c==="#") { output+=" "; state="line"; }
      else if (c==='"') { output+=" "; state="quote"; }
      else output+=c;
    }
    return state === "code" ? output : null;
  }
  function topLevelColon(text) {
    let depth=0;
    for(const char of text){if("[<({".includes(char))depth+=1;else if("]>)}".includes(char))depth-=1;else if(char===":"&&depth===1)return true;}
    return false;
  }
  function rangeEnd(source,start,open="{") { let depth=0; for(let i=start;i<source.length;i+=1){if(source[i]===open)depth+=1; else if(source[i]==="}"){depth-=1;if(depth===0)return i;}}return source.length; }
  function functionAt(source,family) {
    if (family==="c") {
      const pattern=/\b[\w\s*]+\s+\w+\s*\(([^)]*)\)\s*\{/g; let match, active=null;
      while((match=pattern.exec(source))) {
        const open=source.indexOf("{",match.index+match[0].length-1);
        const end=rangeEnd(source,open);
        if(source.length>=open+1&&source.length<=end)active={raw:match[1] || "",bodyStart:open+1,bodyEnd:end};
      }
      return active;
    }
    const patterns={
      java:/\b(?:public|private|protected|static|final|synchronized|\s)*[\w<>\[\], ?]+\s+(\w+)\s*\(([^)]*)\)\s*\{/g,
      csharp:/\b(?:public|private|protected|internal|static|async|virtual|override|\s)*[\w<>\[\],?. ]+\s+(\w+)\s*\(([^)]*)\)\s*\{/g,
      kotlin:/\bfun\s+\w+(?:<[^>]*>)?\s*\(([^)]*)\)\s*(?::[^={]+)?\s*\{/g,
      swift:/\bfunc\s+\w+(?:<[^>]*>)?\s*\(([^)]*)\)\s*(?:->[^\{]+)?\{/g,
      rust:/\bfn\s+\w+(?:<[^>]*>)?\s*\(([^)]*)\)\s*(?:->[^\{]+)?\{/g,
      dart:/\b(?:[\w<>?]+\s+)?(\w+)\s*\(([^)]*)\)\s*\{/g,
      scala:/\bdef\s+\w+(?:\[[^\]]*\])?\s*\(([^)]*)\)\s*(?::[^={]+)?(?:=)?\s*\{/g,
      go:/\bfunc\s+(?:\([^)]*\)\s*)?\w+\s*\(([^)]*)\)\s*(?:\([^)]*\)|[\w\[\]*]+)?\s*\{/g
    };
    const pattern=patterns[family]; if(!pattern)return null;
    let match, active=null;
    while((match=pattern.exec(source))) {
      const open=source.indexOf("{",match.index+match[0].length-1), end=rangeEnd(source,open);
      if(["java","csharp","dart"].includes(family)&&control.has(match[1]))continue;
      const group=["java","csharp","dart"].includes(family)?2:1;
      if (open>=0 && source.length>=open+1 && source.length<=end) active={raw:match[group] || "", bodyStart:open+1, bodyEnd:end};
    }
    return active;
  }
  function category(raw, family) {
    const text=raw.replace(/\b(?:final|var|val|let|mut|inout|const|ref|out|in)\b/g,"").replace(/[?&*]/g,"").trim();
    const mutable=family==="rust" ? /^\s*(?:&\s*(?:'[a-z_]\w*\s+)?mut\b|mut\s+(?!&))/.test(raw) :
      family==="swift" ? /^\s*inout\b/.test(raw) :
      family==="scala" ? /\bmutable\./.test(raw.split("[")[0]) :
      family==="kotlin" && /^(?:Mutable\w+|ArrayList|HashMap|HashSet)\b/.test(text);
    if (family==="c") return /TreeNode/.test(raw)?"tree":/ListNode/.test(raw)?"node":/\bchar\s*\*/.test(raw)?"string":/\bint\s*\*/.test(raw)?"intPointer":"";
    if (family==="go") { if(/^\s*\*TreeNode\b/.test(raw))return "tree"; if(/^\s*\*ListNode\b/.test(raw))return "node"; if(/^\s*\[\]/.test(raw))return "slice"; if(/^\s*map\s*\[/.test(raw))return "map"; if(/^\s*string\b/.test(raw))return "string"; return ""; }
    if (/^TreeNode$/.test(text))return "tree";
    if (/^ListNode$/.test(text))return "node";
    if (family==="swift") { if(/^\s*\[/.test(text)&&topLevelColon(text))return mutable?"mutableMap":"map"; if(/^\s*\[/.test(text)||/^\s*Array\s*</.test(text))return mutable?"mutableArray":"array"; if(/^\s*Dictionary\s*</.test(text))return mutable?"mutableMap":"map"; if(/^\s*Set\s*</.test(text))return mutable?"mutableSet":"set"; if(/^\s*String\b/.test(text))return "string"; return ""; }
    const outer=text.replace(/^'[a-z_]\w*\s+/,"").replace(/^(?:java\.util\.|System\.Collections\.Generic\.|(?:scala\.collection\.)?(?:mutable|immutable)\.|std::collections::)/,"");
    if ((family==="java" || family==="csharp") && /\[\s*\]$/.test(outer))return "array";
    if (/^(?:TreeNode)\b/.test(outer))return "tree";
    if (/^(?:ListNode)\b/.test(outer))return "node";
    if (/^(?:Deque)\b/.test(outer))return "deque";
    if (/^(?:PriorityQueue|Queue)\b/.test(outer))return "queue";
    if (/^(?:Stack)\b/.test(outer))return "stack";
    if (/^MutableMap\b/.test(outer))return "mutableMap";
    if (/^MutableSet\b/.test(outer))return "mutableSet";
    if (/^(?:Map|Dictionary|HashMap|BTreeMap)\b/.test(outer)) return mutable ? "mutableMap" : "map";
    if (/^(?:Set|HashSet|BTreeSet)\b/.test(outer)) return mutable ? "mutableSet" : "set";
    if (/^(?:IntArray|LongArray|DoubleArray|ByteArray|BooleanArray|CharArray|Array)\b/.test(outer))return "array";
    if (/^(?:List|IList|ArrayList|LinkedList|Vector|Vec|Seq|Buffer|ArrayBuffer)\b/.test(outer)) return mutable ? (family==="rust"?"mutableVec":family==="scala"?"mutableSeq":family==="kotlin"?"mutableList":"list") : (family==="rust"?"vec":family==="scala"?"seq":"list");
    if (/^(?:String|CharSequence)\b/.test(outer)) return family==="rust"&&mutable?"mutableString":"string";
    if (family==="kotlin"&&/\bMutableList\b/.test(raw))return "mutableList";
    if (family==="dart"&&/^\s*List\b/.test(text))return "list";
    return outer==="string"?"string":"";
  }
  function parseParameter(raw,family) {
    const text=raw.trim(); if(!text)return null;
    let match;
    if (["kotlin","swift","rust","dart","scala"].includes(family)) {
      match=/^(?:[_A-Za-z]\w*\s+)?([A-Za-z_]\w*)\s*:\s*(.+)$/.exec(text);
      if(match)return {name:match[1],type:category((/^\s*mut\s+/.test(text)?"mut ":"")+match[2],family)};
    }
    if(family==="go") { match=/^([A-Za-z_]\w*)\s+(.+)$/.exec(text); if(match)return {name:match[1],type:category(match[2],family)}; }
    if(family==="c") {
      match=/^(.*?\*+)\s*([A-Za-z_]\w*)$/.exec(text) || /^(.*?)\s+([A-Za-z_]\w*)$/.exec(text);
    } else match=/^(.*?)\s+([A-Za-z_]\w*)$/.exec(text.replace(/\s*=.*$/,""));
    return match ? {name:match[2],type:category(match[1],family)} : null;
  }
  function shadowed(source,bodyStart,name) {
    const body=source.slice(bodyStart);
    const pattern=new RegExp("(?:^|[;{}\\n])\\s*(?:var|val|let|final|mut|auto|(?!(?:return|if|while|for)\\b)[A-Za-z_]\\w*(?:<[^;=(){}]*>)?|struct\\s+\\w+\\s*\\*)\\s+"+name+"\\b|\\b"+name+"\\s*:=", "m");
    return pattern.test(body);
  }
  function functionArgumentContext(line,prefix,family,parameters) {
    const call=/\b(len|cap|append|delete|strlen|qsort|memcpy)\s*\(([^()]*)$/.exec(line.slice(0,line.length-prefix.length));
    if(!call || (family==="c" ? !["strlen","qsort","memcpy"].includes(call[1]) : family==="go" ? !["len","cap","append","delete"].includes(call[1]) : true))return null;
    if(/,\s*$/.test(call[2])||split(call[2],family).length>1)return null;
    const compatible={len:new Set(["slice","map","string"]),cap:new Set(["slice"]),append:new Set(["slice"]),delete:new Set(["map"]),strlen:new Set(["string"]),qsort:new Set(["intPointer"]),memcpy:new Set(["intPointer"])}[call[1]];
    if(!compatible || (family!=="go"&&family!=="c"))return null;
    return parameters.filter(parameter=>compatible.has(parameter.type)).map(parameter=>parameter.name);
  }
  function suggest(language, source) {
    const family=aliases.get(String(language||"").toLowerCase());
    if(!family || typeof source!=="string")return null;
    const code=strip(source,family); if(code===null)return muted("");
    const line=code.slice(code.lastIndexOf("\n")+1), prefix=(identifier.exec(line)||[""])[0];
    if(control.has(prefix))return null;
    const active=functionAt(code,family); if(!active)return null;
    const parameters=split(active.raw,family).map(part=>parseParameter(part,family)).filter(Boolean);
    if(!parameters.length)return null;
    const prior=line.slice(0,line.length-prefix.length);
    const functionArgs=functionArgumentContext(line,prefix,family,parameters);
    if(functionArgs) return nativeResult(prefix,functionArgs);
    const receiver=/([A-Za-z_]\w*)\s*(?:\?|\!)?(?:\.|->)\s*$/.exec(prior);
    if(!receiver)return null;
    if (family!=="c" && receiver[0].includes("->"))return empty(prefix);
    const parameter=parameters.find(item=>item.name===receiver[1]);
    if(!parameter)return null;
    if(shadowed(code,active.bodyStart,parameter.name))return empty(prefix);
    if(!parameter.type)return empty(prefix);
    if(family==="c" && ((receiver[0].includes("->")&&parameter.type!=="tree"&&parameter.type!=="node") || receiver[0].includes("."))) return empty(prefix);
    return nativeResult(prefix,members[family]?.[parameter.type] || []);
  }
  globalThis.FreeCodeTypedParameters={suggest};
})();
