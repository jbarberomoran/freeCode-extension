/* Type-aware completions from conventional interview parameter documentation. */
(() => {
  "use strict";
  const word = /\$?[A-Za-z_][\w!?]*$/;
  const controls = new Set("if else elsif unless while until for do end def function fn return case when cond let let* lambda define class module try catch rescue begin receive after".split(" "));
  const methods = {
    python:{list:["append(value)","extend(values)","pop()","remove(value)","sort()","reverse()"],readonlyList:["count(value)","index(value)"],deque:["append(value)","appendleft(value)","pop()","popleft()"],set:["add(value)","discard(value)","remove(value)"],map:["get(key)","keys()","values()","items()","pop(key)"],string:["split(separator)","strip()","lower()","upper()","replace(old, new)"],tree:["val","left","right"],listNode:["val","next"]},
    javascript:{list:["push(value)","pop()","slice(start, end)","map(callback)","filter(callback)","reduce(callback)"],readonlyList:["slice(start, end)","map(callback)","filter(callback)","reduce(callback)"],set:["add(value)","delete(value)","has(value)","clear()","values()"],map:["get(key)","set(key, value)","has(key)","keys()","values()"],object:["hasOwnProperty(key)","toString()","valueOf()"],string:["includes(value)","slice(start, end)","split(separator)","toLowerCase()","toUpperCase()"],tree:["val","left","right"],listNode:["val","next"]},
    ruby:{list:["push(value)","pop()","each(block)","map(block)","select(block)","sort()"],map:["fetch(key)","keys","values","each(block)","delete(key)"],string:["downcase","upcase","strip","split(separator)","include?(value)"],tree:["val","left","right"],listNode:["val","next"]}
  };
  const language = value => {
    const name=String(value||"").toLowerCase();
    if(["python","python3"].includes(name))return "python";
    if(["javascript","typescript","react","vanillajs","vanilla-javascript"].includes(name))return "javascript";
    if(["ruby","php","erlang","elixir","racket"].includes(name))return name;
    return "";
  };
  const tidy = value => String(value||"").replace(/\s+/g," ").trim();
  function balanced(text,start) { let depth=0;for(let index=start;index<text.length;index++){if(text[index]==="(")depth++;else if(text[index]===")"&&!--depth)return text.slice(start+1,index);}return ""; }
  // Read the outside constructor. Element types never define the receiver API.
  function typeOf(annotation) {
    let value=tidy(annotation).toLowerCase().replace(/^['"]|['"]$/g,"")
      .replace(/^[a-z_]\w*\s*::\s*/, "").replace(/^(?:typing|collections)\./,"");
    if (!value || value.includes("|")) return "";
    const optional=/^optional\[(.*)\]$/.exec(value);
    if (optional) return typeOf(optional[1]);
    const readonly=/^readonly\s+/.test(value);
    value=value.replace(/^readonly\s+/,"");
    if (/^\[/.test(value) || /\[\]$/.test(value)) return readonly?"readonlyList":"list";
    if (/^[%#]\{/.test(value)) return "map";
    const name=value.replace(/^\(/,"").match(/^[a-z_]+/)?.[0];
    switch(name) {
      case "array": case "list": case "listof": return readonly?"readonlyList":"list";
      case "sequence": case "readonlyarray": case "tuple": return "readonlyList";
      case "deque": return "deque";
      case "set": return "set";
      case "map": case "dict": case "dictionary": case "hash": case "hashof": return "map";
      case "record": case "object": return "object";
      case "str": case "string": case "binary": return "string";
      case "treenode": return "tree";
      case "listnode": return "listNode";
      case "int": case "integer": case "number": case "float": case "bool": case "boolean": return "scalar";
      default: return "";
    }
  }
  function current(source) {
    const line=source.slice(source.lastIndexOf("\n")+1);
    const match=word.exec(line);
    const prefix=match?.[0]||"";
    return {line,prefix,prior:line.slice(0,line.length-prefix.length)};
  }
  const result=(prefix,entries)=>globalThis.FreeCodeParameters.result(prefix,entries);
  const mute=prefix=>globalThis.FreeCodeParameters.mute(prefix);
  const parts=text=>globalThis.FreeCodeParameters.split(String(text||""));
  function racketParts(text) { const output=[],current=[];let depth=0;for(const char of String(text||"")){if(char==="(")depth++;else if(char===")")depth--;if(/\s/.test(char)&&depth===0){if(current.join("").trim())output.push(current.join("").trim());current.length=0;}else current.push(char);}if(current.join("").trim())output.push(current.join("").trim());return output; }
  function bind(map,name,annotation) {
    const type=typeOf(annotation), key=String(name||"").replace(/^\$/,""), display=String(name||"");
    if(key)map.set(key,{type:type||"unknown",name:display.startsWith("$")?display:key});
  }
  function last(source,pattern) { let match,chosen=null;while((match=pattern.exec(source)))chosen=match;return chosen; }
  function parsePython(source,map) {
    const head=last(source,/\bdef\s+\w+\s*\(([^)]*)\)/g);if(!head)return;
    for(const parameter of parts(head[1])) {
      const typed=/^([A-Za-z_]\w*)\s*:\s*(.+?)(?:\s*=.*)?$/.exec(parameter);if(typed)bind(map,typed[1],typed[2]);
      else bind(map,parameter.replace(/\s*=.*$/,"").trim(),"");
    }
    const body=source.slice(head.index);
    for(const match of body.matchAll(/:type\s+([A-Za-z_]\w*)\s*:\s*([^\n*]+)/g))applyDocumentation(map,match[1],match[2]);
  }
  function precedingDocs(source, index) {
    const before=source.slice(0,index).trimEnd();
    const start=before.lastIndexOf("/*");
    return before.endsWith("*/") && before.startsWith("/**",start) ? before.slice(start) : "";
  }
  function applyDocumentation(map,name,type) {
    const parameter=map.get(name.replace(/^\$/,""));
    if (parameter && parameter.type==="unknown") bind(map,name,type);
  }
  function parseJavaScript(source,map) {
    const head=last(source,/(?:function\s+\w+|(?:var|let|const)\s+\w+\s*=\s*function)\s*\(([^)]*)\)/g);if(!head)return;
    for(const parameter of parts(head[1])) {
      const typed=/^([A-Za-z_]\w*)\s*:\s*(.+?)(?:\s*=.*)?$/.exec(parameter);if(typed)bind(map,typed[1],typed[2]);
      else bind(map,parameter.replace(/\s*=.*$/,"").trim(),"");
    }
    const docs=precedingDocs(source,head.index);
    for(const match of docs.matchAll(/@param\s*\{([^}]+)\}\s+\$?([A-Za-z_]\w*)/g))applyDocumentation(map,match[2],match[1]);
  }
  function parseRuby(source,map) {
    const head=last(source,/^\s*def\s+\w+\s*\(([^)]*)\)/gm);if(!head)return;
    for(const name of parts(head[1]))bind(map,name.replace(/\s*=.*$/,"").trim(),"");
    const lines=source.slice(0,head.index).trimEnd().split("\n");
    let start=lines.length;
    while(start>0 && lines[start-1].trimStart().startsWith("#"))start--;
    const docs=lines.slice(start).join("\n");
    for(const match of docs.matchAll(/@param\s*\[([^\]]+)\]\s+([A-Za-z_]\w*)/g))applyDocumentation(map,match[2],match[1]);
    for(const match of docs.matchAll(/@param\s+\{([^}]+)\}\s+([A-Za-z_]\w*)/g))applyDocumentation(map,match[2],match[1]);
    for(const match of docs.matchAll(/@param\s+([A-Za-z_]\w*)\s+\[([^\]]+)\]/g))applyDocumentation(map,match[1],match[2]);
  }
  function parsePhp(source,map) {
    const head=last(source,/function\s+\w+\s*\(([^)]*)\)/g);if(!head)return;
    for(const raw of parts(head[1])) { const typed=/(?:^|\s)([A-Za-z_\\][\w\\]*(?:\[\])?)\s+(\$[A-Za-z_]\w*)$/.exec(raw.trim());bind(map,typed?.[2]||raw.trim().replace(/\s*=.*$/,"").replace(/^.*?(\$[A-Za-z_]\w*)$/,"$1"),typed?.[1]||""); }
    const docs=precedingDocs(source,head.index);
    for(const match of docs.matchAll(/@param\s+([^\s*]+)\s+(\$[A-Za-z_]\w*)/g))applyDocumentation(map,match[2],match[1]);
  }
  function parameterNames(head) { return parts(head).map(value=>value.trim().replace(/^\$/,"").replace(/\s*=.*$/,"")).filter(value=>/^[A-Za-z_]\w*$/.test(value)); }
  function parseErlang(source,map) {
    const specs=[...source.matchAll(/-spec\s+([a-z][\w@]*)\s*\(([\s\S]*?)\)\s*->/g)];
    for(const spec of specs){const names=parameterNames(source.slice(spec.index+spec[0].length).match(new RegExp("\\b"+escapeRegExp(spec[1])+"\\s*\\(([^)]*)\\)"))?.[1]);const types=parts(spec[2]);names.forEach((name,index)=>bind(map,name,types[index]));}
  }
  function parseElixir(source,map) {
    const specs=[...source.matchAll(/@spec\s+([a-z_]\w*[!?]?)\s*\(([\s\S]*?)\)\s*::/g)];
    for(const spec of specs){const tail=source.slice(spec.index+spec[0].length);const head=tail.match(new RegExp("\\bdef\\s+"+escapeRegExp(spec[1])+"\\s*\\(([^)]*)\\)"))?.[1];parameterNames(head).forEach((name,index)=>bind(map,name,parts(spec[2])[index]));}
  }
  function parseRacket(source,map) {
    for(const spec of source.matchAll(/\(\:\s*([\w!?-]+)\s+\(->\s+(.+?)\)\)/g)){
      const head=source.slice(spec.index+spec[0].length).match(new RegExp("\\(define\\s+\\("+escapeRegExp(spec[1])+"\\s+([^)]*)\\)"))?.[1];
      parameterNames(head).forEach((name,index)=>bind(map,name,parts(spec[2])[index]));
    }
    for(const contract of source.matchAll(/\(define\/contract\s+\(([\w!?-]+)\s+([^)]*)\)\s*\n?\s*\(->/g)){
      const arrow=source.indexOf("(",contract.index+contract[0].lastIndexOf("(->"));
      const types=balanced(source,arrow).replace(/^->\s*/,"");
      String(contract[2]).trim().split(/\s+/).filter(name=>/^[A-Za-z_]\w*$/.test(name)).forEach((name,index)=>bind(map,name,racketParts(types)[index]));
    }
  }
  function parameters(kind,source) {
    const map=new Map();
    if(kind==="python")parsePython(source,map);
    if(kind==="javascript")parseJavaScript(source,map);
    if(kind==="ruby")parseRuby(source,map);
    if(kind==="php")parsePhp(source,map);
    if(kind==="erlang")parseErlang(source,map);
    if(kind==="elixir")parseElixir(source,map);
    if(kind==="racket")parseRacket(source,map);
    return map;
  }
  // Each rule lists the parameter family accepted at that zero-based argument.
  // Slots omitted here include callbacks, keys and values of unknown type.
  const argumentRules={
    php:{
      count:["list map"], strlen:["string"], sort:["list"], in_array:["","list"],
      array_push:["list"], array_pop:["list"], array_shift:["list"], array_reverse:["list"],
      array_key_exists:["","list map"], array_map:["","list"]
    },
    erlang:{
      "lists:reverse":["list","list"],"lists:sort":["list"],"lists:member":["","list"],
      "lists:map":["","list"],"lists:filter":["","list"],"lists:foldl":["","","list"],
      "lists:foldr":["","","list"],"lists:nth":["","list"],"maps:keys":["map"],
      "maps:values":["map"],"maps:get":["","map"],"maps:put":["","","map"],
      "string:length":["string"],"string:reverse":["string"]
    },
    elixir:{
      "Enum.map":["list map set"],"Enum.filter":["list map set"],"Enum.reduce":["list map set"],
      "Enum.reverse":["list map set"],"Enum.sort":["list map set"],"Enum.count":["list map set"],
      "Enum.member?":["list map set"],"Map.get":["map"],"Map.put":["map"],"Map.keys":["map"],
      "Map.values":["map"],"Map.has_key?":["map"],"String.length":["string"],
      "String.reverse":["string"],"String.split":["string","string"]
    },
    racket:{
      reverse:["list"],length:["list"],sort:["list"],map:["","list"],filter:["","list"],
      foldl:["","","list"],foldr:["","","list"],"hash-ref":["map"],"hash-set":["map"]
    }
  };
  function argumentTypes(kind,prior) {
    const rules=argumentRules[kind];
    if(!rules)return null;
    const call=kind==="racket" ? /\(([\w!?-]+)\s+([^()]*)$/.exec(prior) :
      /([\w]+(?:[.:][\w!?]+)?)\s*\(([^()]*)$/.exec(prior);
    if(!call || !Object.hasOwn(rules,call[1]))return null;
    const slot=kind==="racket" ? racketParts(call[2]).length : parts(call[2]+"_").length-1;
    return (rules[call[1]][slot] || "").split(" ").filter(Boolean);
  }
  function reassigned(map,source) {
    for(const [name,value] of map) {
      const matches=[...source.matchAll(new RegExp("(?:^|\\n)\\s*"+escapeRegExp(name)+"\\s*=\\s*([^\\n;]+)","g"))];
      const latest=matches.at(-1)?.[1]?.trim();
      if(!latest)continue;
      value.type=/^(?:[-+]?\d|['\"]|true\b|false\b|null\b|nil\b|none\b)/i.test(latest)?"scalar":"unknown";
    }
  }
  function escapeRegExp(value) {
    return value.replace(/[.*+?^$|{}()\[\]\\]/g, "\\$&");
  }
  function suggest(rawLanguage,source) {
    const kind=language(rawLanguage);if(!kind)return null;
    const {line,prefix,prior}=current(source);
    if((!prefix && !/(?:\.|->)\s*$/.test(prior)) || controls.has(prefix.toLowerCase()) || /^\s*(?:#|\/\/|;)/.test(line))return null;
    const known=parameters(kind,source);
    if(!known.size)return null;
    reassigned(known,source);
    const receiver=/(\$?[A-Za-z_]\w*)\s*(?:\.|->)\s*$/.exec(prior);
    if(receiver) {
      const parameter=known.get(receiver[1].replace(/^\$/,""));
      if(!parameter)return null;
      if(parameter.type==="unknown")return mute(prefix);
      const library=methods[kind]?.[parameter.type];
      return library ? result(prefix,library) : mute(prefix);
    }
    const wanted=argumentTypes(kind,prior);
    if(wanted) {
      const names=[...known.values()].filter(value=>wanted.includes(value.type)).map(value=>value.name);
      return names.length ? result(prefix,names) : mute(prefix);
    }
    return null;
  }
  globalThis.FreeCodeDocumentedParameters={suggest};
})();
