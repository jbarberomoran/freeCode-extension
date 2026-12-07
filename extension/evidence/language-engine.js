/* Conservative, type-aware suggestions for non-C++ LeetCode editors. */
(() => {
  "use strict";
  const control=new Set("if else elif for while switch case catch try except finally return break continue class def fn function let var const import from package public private protected static async await yield lambda do end then".split(" "));
  const word=/[A-Za-z_]\w*$/;
  const languageGroups={
    python:["python","python3","pandas"],
    javascript:["javascript","typescript","react","vanillajs","vanilla-javascript"],
    java:["java"],csharp:["csharp","c#"],c:["c"],go:["go","golang"],kotlin:["kotlin"],swift:["swift"],ruby:["ruby"],php:["php"],scala:["scala"],rust:["rust"],dart:["dart"],racket:["racket"],erlang:["erlang"],elixir:["elixir"],bash:["bash","shell"],sql:["mysql","mssql","oraclesql","oracle","postgresql","pgsql","sql"],html:["html","vue"],css:["css"],cangjie:["cangjie"]
  };
  const aliases=new Map(Object.entries(languageGroups).flatMap(([group,names])=>names.map(name=>[name,group])));
  const signatures={
    list:["append(value)","extend(values)","pop()","remove(value)","sort()","reverse()","copy()","clear()","count(value)","index(value)"],
    dictionary:["get(key)","keys()","values()","items()","pop(key)","update(values)","setdefault(key, value)","clear()"],
    set:["add(value)","discard(value)","remove(value)","update(values)","intersection(values)","union(values)","clear()"],
    string:["split(separator)","strip()","lower()","upper()","replace(old, new)","find(value)","startswith(prefix)","endswith(suffix)","join(values)"],
    array:["push(value)","pop()","shift()","unshift(value)","slice(start, end)","splice(start, count)","sort()","reverse()","map(callback)","filter(callback)","reduce(callback)","includes(value)","join(separator)"],
    object:["hasOwnProperty(key)","toString()","valueOf()"],
    map:["get(key)","set(key, value)","has(key)","delete(key)","keys()","values()","entries()","clear()"],
    jsSet:["add(value)","delete(value)","has(value)","clear()","values()"],
    jsString:["charAt(index)","includes(value)","indexOf(value)","slice(start, end)","split(separator)","replace(old, next)","toLowerCase()","toUpperCase()","startsWith(prefix)","endsWith(suffix)","trim()"],
    javaList:["add(value)","get(index)","set(index, value)","remove(index)","size()","isEmpty()","contains(value)","clear()","sort(comparator)"],
    javaMap:["get(key)","put(key, value)","getOrDefault(key, value)","containsKey(key)","remove(key)","keySet()","values()","entrySet()","size()","clear()"],
    javaSet:["add(value)","remove(value)","contains(value)","size()","isEmpty()","clear()"],
    javaString:["charAt(index)","substring(start, end)","length()","indexOf(value)","contains(value)","startsWith(prefix)","endsWith(suffix)","replace(old, next)","split(regex)"],
    csharpList:["Add(value)","Remove(value)","Contains(value)","Clear()","Sort()","Count"],
    csharpDictionary:["TryGetValue(key, value)","Add(key, value)","ContainsKey(key)","Remove(key)","Keys","Values","Clear()","Count"],
    csharpSet:["Add(value)","Remove(value)","Contains(value)","Clear()","Count"],
    csharpString:["Contains(value)","IndexOf(value)","Substring(start, length)","Replace(old, next)","Split(separator)","StartsWith(prefix)","EndsWith(suffix)","ToLower()","ToUpper()","Trim()","Length"],
    builder:["append(value)","insert(index, value)","delete(start, end)","reverse()","length()","toString()"],
    goSlice:["append(value)","len()","cap()"],goMap:["delete(key)","len()"],
    rustVec:["push(value)","pop()","len()","is_empty()","clear()","iter()","sort()","contains(value)"],
    rustMap:["insert(key, value)","get(key)","remove(key)","contains_key(key)","len()","clear()","entry(key)"],
    rustString:["push(value)","push_str(value)","len()","is_empty()","contains(value)","replace(from, to)","split(value)","trim()"],
    kotlinList:["add(value)","remove(value)","clear()","size","isEmpty()","contains(value)","get(index)","sorted()","filter(predicate)","map(transform)"],
    kotlinMap:["get(key)","put(key, value)","remove(key)","containsKey(key)","keys","values","clear()"],
    kotlinString:["contains(value)","indexOf(value)","substring(start, end)","replace(old, next)","split(separator)","startsWith(prefix)","endsWith(suffix)","lowercase()","uppercase()","trim()","length"],
    swiftArray:["append(value)","removeLast()","removeAll()","contains(value)","sorted()","map(transform)","filter(predicate)","count","isEmpty"],
    swiftDictionary:["updateValue(value, forKey: key)","removeValue(forKey: key)","keys","values","count","isEmpty"],
    swiftString:["contains(value)","hasPrefix(prefix)","hasSuffix(suffix)","split(separator)","lowercased()","uppercased()","trimmingCharacters(in: set)","count","isEmpty"],
    swiftSet:["insert(value)","remove(value)","contains(value)","union(values)","intersection(values)","count","isEmpty"],
    rubyArray:["push(value)","pop()","shift()","unshift(value)","each(block)","map(block)","select(block)","sort()","include?(value)","length"],
    rubyHash:["fetch(key)","keys","values","each(block)","delete(key)","key?(key)","merge(values)","length"],
    rubyString:["downcase","upcase","strip","split(separator)","include?(value)","start_with?(prefix)","end_with?(suffix)","gsub(pattern, replacement)","length"],
    rubySet:["add(value)","delete(value)","include?(value)","merge(values)","intersect(values)","clear","size"],
    phpArray:["count()","array_push(value)","array_pop()","array_shift()","array_unshift(value)","sort()","in_array(value)"],
    scalaSeq:["map(function)","filter(function)","foreach(function)","head","last","size","isEmpty","contains(value)","sorted"],
    scalaMap:["get(key)","updated(key, value)","removed(key)","contains(key)","keys","values","size","isEmpty"],
    scalaSet:["contains(value)","union(values)","intersect(values)","size","isEmpty"],
    scalaString:["contains(value)","indexOf(value)","substring(start, end)","replace(old, next)","split(regex)","startsWith(prefix)","endsWith(suffix)","toLowerCase()","toUpperCase()","length"],
    dartList:["add(value)","remove(value)","clear()","contains(value)","map(callback)","where(predicate)","sort()","length","isEmpty"],
    dartMap:["containsKey(key)","putIfAbsent(key, value)","remove(key)","keys","values","clear()"],
    dartString:["contains(value)","startsWith(prefix)","endsWith(suffix)","substring(start, end)","split(separator)","replaceAll(old, next)","toLowerCase()","toUpperCase()","trim()","length","isEmpty"],
    dartSet:["add(value)","remove(value)","contains(value)","clear()","length","isEmpty"],
    cTree:["left","right","val"],cList:["next","val"],
    erlangList:["map(function)","filter(function)","foldl(function, initial)","reverse()","keyfind(key, index, list)"],
    elixirEnum:["map(function)","filter(function)","reduce(function)","sort()","count()"],
    dataframe:["head(count)","tail(count)","groupby(columns)","sort_values(column)","drop(columns)","fillna(value)","merge(other)","copy()"],
    series:["sum()","mean()","max()","min()","sort_values()","value_counts()","fillna(value)","astype(type)"]
  };
  const sqlWords=["SELECT","FROM","WHERE","JOIN","LEFT JOIN","INNER JOIN","ON","GROUP BY","HAVING","ORDER BY","LIMIT","TOP","OFFSET","COUNT","SUM","AVG","MIN","MAX","DISTINCT","AS","CASE","WHEN","THEN","ELSE","END","WITH"];
  const bashWords=["echo","printf","read","mapfile","sort","uniq","grep","awk","sed","cut","tr"];
  const cWords=["calloc","free","malloc","memcpy","memset","qsort","strcmp","strlen"];
  const racketWords=["map","filter","foldl","foldr","length","reverse","sort","hash-ref","hash-set"];
  const htmlTags=["article","button","div","form","input","label","li","main","nav","option","section","select","span","table","textarea","ul"];
  const cssProperties=["align-items","background","border","color","display","flex","font-size","gap","grid-template-columns","height","justify-content","margin","max-width","padding","position","width"];
  const noArgs=new Set(["pop()","sort()","reverse()","copy()","clear()","keys()","values()","items()","isEmpty()","size()","toString()","length()","len()","cap()","is_empty()","iter()","count","isEmpty","length","head","last"]);
  const typeFromName=value=>{
    const key=String(value || "").split(/[<\[]/, 1)[0].split(".").at(-1).toLowerCase();
    if(new Set(["list","mutablelist","arraylist","linkedlist","deque","queue","stack","vector","slice","array","sequence","vec","arraybuffer"]).has(key))return "list";
    if(new Set(["map","mutablemap","dictionary","dict","hashmap","treemap","object","record"]).has(key))return "dictionary";
    if(new Set(["set","mutableset","hashset","treeset"]).has(key))return "set";
    if(new Set(["string","str","charsequence","text"]).has(key))return "string";
    if(new Set(["dataframe","frame"]).has(key))return "dataframe";
    if(key==="series")return "series";
    if(new Set(["builder","stringbuilder"]).has(key))return "builder";
    return "";
  };
  function family(group,type){
    if(type==="dataframe"||type==="series")return type;
    if(group==="python")return type==="list"?"list":type==="dictionary"?"dictionary":type==="set"?"set":type==="string"?"string":"";
    if(group==="javascript")return type==="list"?"array":type==="dictionary"?"object":type==="set"?"jsSet":type==="map"?"map":type==="string"?"jsString":"";
    if(group==="java")return type==="list"?"javaList":type==="dictionary"?"javaMap":type==="set"?"javaSet":type==="string"?"javaString":type==="builder"?"builder":"";
    if(group==="csharp")return type==="list"?"csharpList":type==="dictionary"?"csharpDictionary":type==="set"?"csharpSet":type==="string"?"csharpString":type==="builder"?"builder":"";
    if(group==="go")return "";
    if(group==="rust")return type==="list"?"rustVec":type==="dictionary"?"rustMap":type==="string"?"rustString":"";
    if(group==="kotlin")return type==="list"?"kotlinList":type==="dictionary"?"kotlinMap":type==="string"?"kotlinString":"";
    if(group==="swift")return type==="list"?"swiftArray":type==="dictionary"?"swiftDictionary":type==="set"?"swiftSet":type==="string"?"swiftString":"";
    if(group==="ruby")return type==="list"?"rubyArray":type==="dictionary"?"rubyHash":type==="set"?"rubySet":type==="string"?"rubyString":"";
    if(group==="php")return "";
    if(group==="scala")return type==="list"?"scalaSeq":type==="dictionary"?"scalaMap":type==="set"?"scalaSet":type==="string"?"scalaString":"";
    if(group==="dart")return type==="list"?"dartList":type==="dictionary"?"dartMap":type==="set"?"dartSet":type==="string"?"dartString":"";
    if(group==="c")return type==="tree"?"cTree":type==="node"?"cList":"";
    if(group==="cangjie")return type==="list"?"javaList":type==="dictionary"?"javaMap":type==="set"?"javaSet":type==="string"?"javaString":"";
    return "";
  }
  function declarations(source,group){
    const known=new Map(),bind=(name,type)=>{if(name&&type)known.set(name,type);};
    if(group==="c")for(const match of source.matchAll(/\b(?:struct\s+)?(TreeNode|ListNode)\s*\*?\s*([A-Za-z_]\w*)/g))bind(match[2],match[1]==="TreeNode"?"tree":"node");
    const declared=/\b([A-Za-z_]\w*(?:<[^=;\n]+>)?)\s+([A-Za-z_]\w*)\s*=/g;
    for(const match of source.matchAll(declared))bind(match[2],typeFromName(match[1]));
    const typed=/\b(?:final|var|let|const|val|mut|public|private|static|readonly|[A-Za-z_][\w<>,?\[\]]*)\s+([A-Za-z_]\w*)\s*(?::|=)/g;
    for(const match of source.matchAll(typed)){
      const before=source.slice(Math.max(0,match.index-100),match.index+match[0].length);
      bind(match[1],typeFromName(before.match(/([A-Za-z_][\w.<>,?\[\]]*)\s+[A-Za-z_]\w*\s*(?::|=)\s*$/)?.[1]));
    }
    const annotations=/\b([A-Za-z_]\w*)\s*:\s*([A-Za-z_][\w.<>,?\[\]]*)/g;
    for(const match of source.matchAll(annotations))bind(match[1],typeFromName(match[2]));
    for(const match of source.matchAll(/\b([A-Za-z_]\w*)\s*:\s*\[[^\]]+\]/g))bind(match[1],"list");
    for(const match of source.matchAll(/\b([A-Za-z_]\w*)\s*:\s*\[[^:]+:\s*[^\]]+\]/g))bind(match[1],"dictionary");
    const assignment=/\b([A-Za-z_]\w*)\s*=\s*([^\n;]+)/g;
    for(const match of source.matchAll(assignment)){
      const value=match[2].trim();
      if(/^\[/.test(value)||/^(?:list\(|Array\.from|new\s+(?:Array|List|ArrayList|Vector)|Vec::new)/.test(value))bind(match[1],"list");
      else if(/^new\s+Map/.test(value)&&group==="javascript")bind(match[1],"map");
      else if(/^\{/.test(value)||/^(?:dict\(|new\s+(?:Map|HashMap|Dictionary)|HashMap::new)/.test(value))bind(match[1],group==="javascript"?"object":"dictionary");
      else if(/^(?:set\(|new\s+(?:Set|HashSet)|HashSet::new)/.test(value))bind(match[1],"set");
      else if(value[0]==='"'||value[0]==="'"||/^(?:String\(|new\s+String|String::new)/.test(value))bind(match[1],"string");
      else if(/^(?:pd\.DataFrame|DataFrame\()/.test(value))bind(match[1],"dataframe");
      else if(/^(?:pd\.Series|Series\()/.test(value))bind(match[1],"series");
    }
    const shortAssignment=/\b([A-Za-z_]\w*)\s*:=\s*([^\n;]+)/g;
    for(const match of source.matchAll(shortAssignment)){
      const value=match[2].trim();
      if(/^\[/.test(value))bind(match[1],"list");
      else if(/^map\[/.test(value))bind(match[1],"dictionary");
      else if(/^["']/.test(value))bind(match[1],"string");
    }
    return known;
  }
  function prefixAt(source){const line=source.slice(source.lastIndexOf("\n")+1),prefix=(word.exec(line)||[""])[0];return {line,prefix,prior:line.slice(0,line.length-prefix.length)};}
  function itemsFor(prefix,entries){
    const lower=prefix.toLowerCase();
    return entries.filter(value=>value.toLowerCase().startsWith(lower)).slice(0,8).map(label=>{
      const withCall=/\)$/.test(label),plain=withCall?label.slice(0,label.indexOf("(")):label,insertText=withCall?plain+"()":label;
      return {label:plain,kind:withCall?"method":"field",insertText,cursorOffset:withCall&&!noArgs.has(label)?plain.length+1:insertText.length};
    });
  }
  function genericSuggest(language,source){
    const group=aliases.get(String(language||"").toLowerCase());if(!group)return {items:[],prefix:"",details:{}};
    const mode=String(language).toLowerCase();
    const {prefix,prior}=prefixAt(source);
    const keyword = prefix === "if" || prefix === "while" || (control.has(prefix) && !/[.>:]\s*$/.test(prior));
    if (keyword || globalThis.FreeCodeParameters?.inNonCode(source,mode)) return {items:[],prefix,details:{}};
    const parameterAnswer=globalThis.FreeCodeTypedParameters?.suggest(mode,source) ??
      globalThis.FreeCodeDocumentedParameters?.suggest(mode,source);
    if(parameterAnswer)return parameterAnswer;
    if(group==="sql"){
      if(prefix.length<2)return {items:[],prefix,details:{}};
      const entries=itemsFor(prefix,sqlWords);return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    // Limit the fallback for inferred locals to the most recent algorithm body.
    // Earlier helper parameters must not reappear via the older declaration scan.
    const headers={
      python:/^\s*(?:async\s+)?def\s+\w+\s*\(/gm,
      javascript:/\bfunction\s*(?:\w+\s*)?\(/g,
      ruby:/^\s*def\s+\w+\s*\(/gm,
      php:/\bfunction\s+\w+\s*\(/g
    };
    let localSource=source;
    if (headers[group]) {
      for (const header of source.matchAll(headers[group])) localSource=source.slice(header.index);
    }
    const known=declarations(localSource,group);
    if(group==="bash"&&!/[.>:]\s*$/.test(prior)&&prefix.length>1){
      const entries=itemsFor(prefix,bashWords);return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    if(group==="c"&&!/[.>:]\s*$/.test(prior)&&prefix.length>1){
      const entries=itemsFor(prefix,cWords);return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    if(group==="racket"&&/\([^()\s]*$/.test(prior+prefix)){
      const entries=itemsFor(prefix,racketWords);return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    if(group==="html"&&/<[A-Za-z-]*$/.test(prior+prefix)){
      const entries=itemsFor(prefix,htmlTags);return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    if(group==="css"&&prefix.length>1&&!/[.>:]\s*$/.test(prior)){
      const entries=itemsFor(prefix,cssProperties);return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    if(group==="php"&&!/[.>:]\s*$/.test(prior)&&prefix.length>1&&known.size){
      const entries=itemsFor(prefix,["count()","array_push()","array_pop()","array_key_exists()","in_array()","sort()"]);
      return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    if(group==="erlang"&&/lists\s*:\s*$/.test(prior)){
      const entries=itemsFor(prefix,signatures.erlangList);return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    if(group==="elixir"&&/Enum\s*\.\s*$/.test(prior)){
      const entries=itemsFor(prefix,signatures.elixirEnum);return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    if(group==="go"&&!/[.>:]\s*$/.test(prior)&&prefix.length>1&&known.size){
      const entries=itemsFor(prefix,["append()","delete()","len()","cap()"]);
      return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
    }
    const receiver=/\$?([A-Za-z_]\w*)\s*(?:\.|->|::)\s*$/.exec(prior);
    if(!receiver||prefix.length<1)return {items:[],prefix,details:{}};
    const key=family(group,known.get(receiver[1]));
    const entries=key?itemsFor(prefix,signatures[key]||[]):[];
    return {items:entries.map(item=>item.label),prefix,details:Object.fromEntries(entries.map(item=>[item.label,item]))};
  }
  globalThis.freeCodeLanguage={supports:language=>aliases.has(String(language||"").toLowerCase()),suggest:genericSuggest,languageIds:[...aliases.keys()]};
})();
