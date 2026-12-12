// Exercise the host's status display without opening Safari Settings.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const host=path.resolve(__dirname,"../safari/freeCode/freeCode");
const read=file=>fs.readFileSync(path.join(host,file),"utf8");
const html=read("Resources/Base.lproj/Main.html");
const nodes={};
for(const [,name,text] of html.matchAll(/class="([^"]+)">([^<]+)</g))
  nodes[name]={innerText:text.replace("&hellip;","…")};
const button=nodes["open-preferences"];
button.addEventListener=(event,callback)=>{button[event]=callback;};
const states=new Set(), messages=[];
const document={
  body:{classList:{toggle(name,on){if(on)states.add(name);else states.delete(name);}}},
  getElementsByClassName:name=>states.has(name) ? [document.body,nodes[name]] : [nodes[name]],
  querySelector:selector=>nodes[selector.split(".").pop()]
};
const context={document,webkit:{messageHandlers:{controller:{postMessage:value=>messages.push(value)}}}};
vm.runInNewContext(read("Resources/Script.js"),context);
assert.match(nodes["state-unknown"].innerText,/turn on freeCode/);
for(const [enabled,state,action] of [[false,"off","on"],[true,"on","off"]]){
  context.show(enabled);
  assert(!Object.hasOwn(document.body,"innerText"),"A second status must not overwrite the whole document");
  assert.deepEqual([...states],["state-"+state]);
  assert.equal(nodes["state-"+state].innerText,
    "freeCode is currently "+state+". You can turn it "+action+" in the Extensions section of Safari Settings.");
  assert.equal(button.innerText,"Quit and Open Safari Settings…");
}
assert.deepEqual(messages,[]);
button.click();
assert.deepEqual(messages,["open-preferences"]);
console.log("Safari host displays both states and requests Settings only on a click.");
