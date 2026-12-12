const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

function deferred() {
  let resolve,reject;
  const promise=new Promise((done,fail)=>{resolve=done;reject=fail;});
  return {promise,resolve,reject};
}
function tick() { return new Promise(resolve=>setImmediate(resolve)); }
function fixture(initial={}) {
  const store={...initial}, listeners=[], writes=[];
  const api={storage:{
    onChanged:{addListener(listener){listeners.push(listener);},removeListener(listener){const index=listeners.indexOf(listener);if(index>=0)listeners.splice(index,1);}},
    local:{
      get:async key=>({[key]:store[key]}),
      set:values=>{
        const gate=deferred();
        writes.push({values,gate});
        return gate.promise;
      }
    }
  }};
  const context=vm.createContext({globalThis:null,Object,Promise});context.globalThis=context;
  vm.runInContext(fs.readFileSync(require.resolve("../extension/setting-sync.js"),"utf8"),context);
  const emit=(values,{persist=true}={})=>{
    for(const [key,value] of Object.entries(values)) {
      const oldValue=store[key];if(persist)store[key]=value;
      listeners.slice().forEach(listener=>listener({[key]:{oldValue,newValue:value}},"local"));
    }
  };
  return {api,create:context.FreeCodeSettingSync.create,writes,emit,store};
}

(async()=>{
  const test=fixture({auto:false});
  const paints=[];
  const setting=test.create({api:test.api,key:"auto",defaultValue:false,normalize:value=>value===true,
    write:value=>test.api.storage.local.set({auto:value}),apply:(value,meta)=>paints.push({value,...meta})});
  await setting.load();
  const on=setting.request(true), off=setting.request(false);
  await tick();
  assert.deepEqual(test.writes.map(item=>item.values),[{auto:true}],"writes begin in request order");
  test.emit({auto:true});test.writes[0].gate.resolve();
  await tick();
  assert.deepEqual(test.writes.map(item=>item.values),[{auto:true},{auto:false}],"the final rapid choice is queued");
  test.emit({auto:false});test.writes[1].gate.resolve();
  await Promise.all([on,off]);
  await tick();
  assert.equal(setting.value,false);
  assert.equal(test.store.auto,false);
  assert.equal(paints.filter(state=>state.committed && state.value===true).length,0,
    "a transient enabled choice never commits while a later click turns it off");
  test.emit({auto:true},{persist:false});await tick();
  assert.equal(setting.value,false,"a delayed stale storage event is reconciled against the current stored value");

  const restored=fixture({autocomplete:false});
  const restoredPaints=[];
  const autocomplete=restored.create({api:restored.api,key:"autocomplete",defaultValue:true,normalize:value=>value!==false,
    write:value=>restored.api.storage.local.set({autocomplete:value}),apply:(value,meta)=>restoredPaints.push({value,...meta})});
  await autocomplete.load();
  assert.equal(autocomplete.value,false,"an explicit saved false value overrides the fresh-install default");
  assert(restoredPaints.some(state=>state.value===false && state.committed),"restoration does not require a storage event");

  const recovery=fixture({enabled:true});
  const recoveryPaints=[];
  const control=recovery.create({api:recovery.api,key:"enabled",defaultValue:true,normalize:value=>value!==false,
    write:value=>recovery.api.storage.local.set({enabled:value}),apply:(value,meta)=>recoveryPaints.push({value,...meta})});
  const failed=control.request(false);await tick();recovery.writes[0].gate.reject(new Error("temporary failure"));
  await assert.rejects(failed,/temporary failure/);
  assert.equal(control.value,true,"a failed final write restores the persisted setting");
  const retry=control.request(false);await tick();recovery.emit({enabled:false});recovery.writes[1].gate.resolve();await retry;
  assert.equal(control.value,false,"the control remains usable after a failed write");
  const burst=fixture();
  const last=burst.create({api:burst.api,key:"auto",defaultValue:false,normalize:value=>value===true,
    write:value=>burst.api.storage.local.set({auto:value}),apply(){}});
  const first=last.request(true), second=last.request(false);
  await tick();
  burst.writes[0].gate.resolve();
  await first; await tick();
  burst.api.storage.local.get=async()=>{throw new Error("read failed");};
  burst.writes[1].gate.reject(new Error("write failed"));
  await assert.rejects(second,/write failed/);
  assert.equal(last.value,true,"a failed write and read recover the most recently acknowledged write in a burst");
  const disposed=fixture(), stale=deferred(), history=[];
  disposed.api.storage.local.get=()=>stale.promise;
  const mounted=disposed.create({api:disposed.api,key:"auto",defaultValue:false,normalize:Boolean,
    write:async()=>{},apply:value=>history.push(value)});
  const loading=mounted.load();
  mounted.dispose();
  stale.resolve({auto:true});
  await loading;
  disposed.emit({auto:true});
  await tick();
  assert.deepEqual(history,[false],"A completed read or a storage event cannot repaint a disposed panel");
  console.log("Optimistic setting writes preserve the final rapid choice, restore saved values, and recover after failures.");
})().catch(error=>{console.error(error);process.exitCode=1;});
