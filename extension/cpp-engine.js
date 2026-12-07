/* Stateless C++20 completion analysis shared by the page-world adapter. */
(() => {
  "use strict";
  const control=new Set("alignas auto break case catch class const continue do else enum for if namespace return struct switch template try typename using while".split(" "));
  const methods=(names,signatures={},noArg=[])=>names.map(label=>{
    const insertText=label+"()";
    const requiresArgs=!noArg.includes(label);
    return {label,kind:"method",insertText,signature:signatures[label]||insertText,cursorOffset:requiresArgs?label.length+1:insertText.length};
  });
  const fields=names=>names.map(label=>({label,kind:"field",insertText:label,cursorOffset:label.length}));
  const TYPE_INFO={
    vector:methods(["push_back","emplace_back","size","empty","back","front","pop_back","clear","reserve","resize","begin","end","at","insert","erase","capacity","data"],
      {push_back:"push_back(value)",emplace_back:"emplace_back(args)",at:"at(index)",insert:"insert(position, value)",erase:"erase(position)",resize:"resize(count)",reserve:"reserve(count)"},["size","empty","back","front","pop_back","clear","begin","end","capacity","data"]),
    string:methods(["substr","size","empty","find","append","replace","clear","begin","end","back","front","c_str","length","reserve","resize","insert","erase"],
      {substr:"substr(position, count)",find:"find(value)",append:"append(value)",replace:"replace(position, count, value)",reserve:"reserve(count)",resize:"resize(count)",insert:"insert(position, value)",erase:"erase(position, count)"},["size","empty","clear","begin","end","back","front","c_str","length"]),
    map:methods(["find","contains","lower_bound","upper_bound","size","empty","emplace","insert","erase","begin","end","clear","at","count"],
      {find:"find(key)",contains:"contains(key)",lower_bound:"lower_bound(key)",upper_bound:"upper_bound(key)",emplace:"emplace(key, value)",insert:"insert(value)",erase:"erase(key)",at:"at(key)",count:"count(key)"},["size","empty","begin","end","clear"]),
    unordered_map:methods(["find","contains","size","empty","emplace","insert","erase","begin","end","clear","at","count"],
      {find:"find(key)",contains:"contains(key)",emplace:"emplace(key, value)",insert:"insert(value)",erase:"erase(key)",at:"at(key)",count:"count(key)"},["size","empty","begin","end","clear"]),
    set:methods(["find","contains","lower_bound","upper_bound","size","empty","emplace","insert","erase","begin","end","clear","count"],
      {find:"find(value)",contains:"contains(value)",lower_bound:"lower_bound(value)",upper_bound:"upper_bound(value)",emplace:"emplace(value)",insert:"insert(value)",erase:"erase(value)",count:"count(value)"},["size","empty","begin","end","clear"]),
    unordered_set:methods(["find","contains","size","empty","emplace","insert","erase","begin","end","clear","count"],
      {find:"find(value)",contains:"contains(value)",emplace:"emplace(value)",insert:"insert(value)",erase:"erase(value)",count:"count(value)"},["size","empty","begin","end","clear"]),
    stack:methods(["top","push","emplace","pop","size","empty"],{push:"push(value)",emplace:"emplace(args)"},["top","pop","size","empty"]),
    queue:methods(["front","back","push","emplace","pop","size","empty"],{push:"push(value)",emplace:"emplace(args)"},["front","back","pop","size","empty"]),
    priority_queue:methods(["top","push","emplace","pop","size","empty"],{push:"push(value)",emplace:"emplace(args)"},["top","pop","size","empty"]),
    deque:methods(["push_back","push_front","size","empty","back","front","pop_back","pop_front","at","begin","end","clear"],
      {push_back:"push_back(value)",push_front:"push_front(value)",at:"at(index)"},["size","empty","back","front","pop_back","pop_front","begin","end","clear"]),
    array:methods(["size","empty","front","back","at","begin","end","fill","data"],{},["size","empty","front","back","begin","end","data"]),
    span:methods(["size","empty","front","back","subspan","first","last","begin","end","data"],{},["size","empty","front","back","begin","end","data"]),
    string_view:methods(["substr","find","starts_with","ends_with","size","empty","front","back","remove_prefix","remove_suffix"],{},["size","empty","front","back"]),
    list:methods(["push_front","push_back","pop_front","pop_back","front","back","size","empty","sort","reverse","begin","end"],{},["pop_front","pop_back","front","back","size","empty","sort","reverse","begin","end"]),
    optional:methods(["has_value","value","value_or","reset","emplace"],{},["has_value","value","reset"]),
    pair:fields(["first","second"]),TreeNode:fields(["left","right","val"]),ListNode:fields(["next","val"])
  };
  const types=Object.keys(TYPE_INFO);
  const mutating=new Set("push_back push_front push emplace emplace_back pop_back pop_front pop clear reserve resize insert erase append replace fill sort reverse remove_prefix remove_suffix reset".split(" "));
  const globals=["vector","string","map","unordered_map","set","unordered_set","queue","deque","stack","priority_queue","pair","sort","lower_bound","upper_bound","min","max"];
  function mask(source) {
    let out="",state="code";
    for(let i=0;i<source.length;i+=1){
      const c=source[i],n=source[i+1];
      if(state==="line"){out+=c==="\n"?(state="code","\n"):" ";continue;}
      if(state==="block"){if(c==="*"&&n==="/"){out+="  ";i+=1;state="code";}else out+=c==="\n"?"\n":" ";continue;}
      if(state==="string"||state==="char"){const end=state==="string"?'"':"'";if(c==="\\"){out+="  ";i+=1;}else if(c===end){out+=" ";state="code";}else out+=c==="\n"?"\n":" ";continue;}
      if(c==="/"&&n==="/"){out+="  ";i+=1;state="line";}else if(c==="/"&&n==="*"){out+="  ";i+=1;state="block";}else if(c==='"'){out+=" ";state="string";}else if(c==="'"){out+=" ";state="char";}else out+=c;
    }
    return {code:out,nonCode:state!=="code"};
  }
  function scope(source) {
    const frames=[""];
    for(const part of source.split(/([{}])/)){
      if(part==="{")frames.push("");
      else if(part==="}" && frames.length>1){
        frames.pop();
        const outer=frames.length-1;
        frames[outer]=frames[outer].replace(/\([^(){};]*\)\s*(?:const\s*)?$/,"()")+"{}";
      } else frames[frames.length-1]+=part;
    }
    return frames.join("\n");
  }
  function splitArgs(raw){
    const content=raw.trim().replace(/^</,"").replace(/>$/,""),result=[],current=[];let depth=0;
    for(const char of content){if(char==="<")depth+=1;if(char===">")depth-=1;if(char===","&&depth===0){result.push(current.join("").trim());current.length=0;}else current.push(char);}
    if(current.length)result.push(current.join("").trim());return result;
  }
  function parseType(raw){
    const pointer=/\*\s*(?:const\s*)?$/.test(raw);
    const clean=raw.trim().replace(/\b(?:const|volatile)\b/g,"").replace(/[&*]/g,"").trim().replace(/^std::/,"").trim();
    const found=/^([A-Za-z_]\w*)\s*(<.*>)?$/.exec(clean);return found?{base:found[1],pointer,readOnly:/^const\s/.test(raw.trim()),args:found[2]?splitArgs(found[2]).map(parseType):[]}:null;
  }
  function declarations(source){
    const named=new Map();
    const bases=[...types,"int","long","double","float","bool","char"].join("|");
    const head=new RegExp("\\b(?:std::)?("+bases+")\\b","g");
    for(const item of source.matchAll(head)){
      const base=item[1], start=item.index+item[0].length;
      let cursor=start;
      while(/\s/.test(source[cursor]||""))cursor+=1;
      if(source[cursor]==="<"){
        let depth=0;
        do {if(source[cursor]==="<")depth+=1;if(source[cursor]===">")depth-=1;cursor+=1;} while(cursor<source.length&&depth>0);
        if(depth!==0)continue;
      }
      const generic=source.slice(start,cursor).trim();
      while(/\s/.test(source[cursor]||""))cursor+=1;
      const readOnly=/\bconst\s+(?:std::)?$/.test(source.slice(Math.max(0,item.index-32),item.index)) || /^const\b/.test(source.slice(cursor));
      if(/^const\b/.test(source.slice(cursor))){cursor+=5;while(/\s/.test(source[cursor]||""))cursor+=1;}
      const pointer=/[*]/.test((source.slice(cursor).match(/^(?:[&*]\s*)*/)||[""])[0]);
      while(/[&*\s]/.test(source[cursor]||""))cursor+=1;
      const name=/^[A-Za-z_]\w*/.exec(source.slice(cursor));
      if(!name || /^\s*\(/.test(source.slice(cursor+name[0].length)))continue;
      const type=parseType(base+generic);
      if(type){type.pointer=pointer;type.readOnly=readOnly;named.set(name[0],type);}
    }
    const autoAlias=/\b(const\s+)?auto\s*(const\b)?\s*([&*]?)\s*([A-Za-z_]\w*)\s*=\s*([^;\n]+)/g;
    for(const [,leadingConst,trailingConst,ref,name,expression] of source.matchAll(autoAlias)){
      const type=inferExpression(expression.trim(),named);
      if(type)named.set(name,{...type,readOnly:Boolean(leadingConst || trailingConst || ((ref || type.pointer) && type.readOnly))});
      else named.delete(name);
    }
    return named;
  }
  function elementOf(type) {
    if (!type)return null;
    let child;
    if (["vector","deque","array","span"].includes(type.base))child=type.args[0];
    if (["map","unordered_map"].includes(type.base) && !type.readOnly)child=type.args[1];
    if (child)return {...child,readOnly:child.readOnly || (type.readOnly && type.base!=="span")};
    return null;
  }
  function inferExpression(expression,named){
    const indexed=/^([A-Za-z_]\w*)\s*\[[^\]]+\]$/.exec(expression);
    if(indexed)return elementOf(named.get(indexed[1]));
    if (/^[A-Za-z_]\w*(?:\s*(?:\.|->)\s*[A-Za-z_]\w*)+$/.test(expression))return receiverType(expression,named);
    return named.get(expression)||null;
  }
  function receiverType(expression,named){
    const root=/^[A-Za-z_]\w*/.exec(expression.trim());
    if(!root)return null;
    let type=named.get(root[0]);
    const steps=expression.trim().slice(root[0].length).matchAll(/\[([^\]]*)\]|(->|\.)\s*([A-Za-z_]\w*)/g);
    for(const step of steps){
      if(!type)return null;
      if(step[1]!==undefined){type=elementOf(type);continue;}
      if(Boolean(type.pointer)!==(step[2]==="->"))return null;
      const field=step[3];
      if(type.base==="TreeNode" && ["left","right"].includes(field) || type.base==="ListNode" && field==="next")type={...type,pointer:true};
      else if(type.base==="pair" && ["first","second"].includes(field))type=type.args[field==="first"?0:1];
      else return null;
    }
    return type;
  }
  function result(prefix,entries){
    const selected=[];for(const item of entries){if(!item.label||(item.label===prefix && item.insertText===prefix)||control.has(item.label)||!item.label.toLowerCase().startsWith(prefix.toLowerCase()))continue;if(!selected.some(other=>other.label===item.label))selected.push(item);if(selected.length===6)break;}
    const details=Object.fromEntries(selected.map(item=>[item.label,{kind:item.kind,insertText:item.insertText,signature:item.signature,cursorOffset:item.cursorOffset}]));
    return {items:selected.map(item=>item.label),prefix,details};
  }
  function globalEntry(label) {
    if(types.includes(label))return {label,kind:"type",insertText:label,cursorOffset:label.length};
    return {label,kind:"algorithm",insertText:label+"()",cursorOffset:label.length+1};
  }
  function suggest(beforeCursor){
    const scan=mask(beforeCursor);if(scan.nonCode)return {items:[],prefix:"",details:{}};
    const line=scan.code.slice(scan.code.lastIndexOf("\n")+1),prefix=(/[A-Za-z_]\w*$/.exec(line)||[""])[0];
    if(control.has(prefix))return {items:[],prefix,details:{}};
    const prior=line.slice(0,line.length-prefix.length),known=declarations(scope(scan.code));
    const receiver=/([A-Za-z_]\w*(?:\s*(?:\[[^\]]+\]|(?:->|\.)\s*[A-Za-z_]\w*))*)\s*(\.|->|::)\s*$/.exec(prior);
    if(receiver){
      if(receiver[2]==="::"&&receiver[1]==="std")return result(prefix,globals.map(globalEntry));
      if(receiver[2]==="::")return result(prefix,[]);
      const type=receiverType(receiver[1],known);
      if((receiver[2]==="->"&&!type?.pointer)||(receiver[2]==="."&&type?.pointer))return {items:[],prefix,details:{}};
      const entries=type && Object.hasOwn(TYPE_INFO,type.base) ? TYPE_INFO[type.base] : [];
      return result(prefix,type?.readOnly ? entries.filter(item=>!mutating.has(item.label)) : entries);
    }
    if(/[.>:]\s*$/.test(prior)||prefix.length<2)return {items:[],prefix,details:{}};
    return result(prefix,[...known.keys()].map(label=>({label,kind:"local",insertText:label,cursorOffset:label.length})).concat(globals.map(globalEntry)));
  }
  globalThis.FreeCodeCpp={suggest};
})();
