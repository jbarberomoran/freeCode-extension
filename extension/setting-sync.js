/* Keep the last requested switch position visible while storage catches up. */
(() => {
  "use strict";
  function create({api,key,defaultValue,normalize,write,apply}) {
    let desired=normalize(defaultValue), saved=desired;
    let active=true, revision=0, pending=0, needsRead=false;
    let tail=Promise.resolve();

    function show(value,committed) {
      desired=value;
      if(active)apply(value,{committed});
    }
    async function reconcile() {
      if(!active)return;
      if(pending){needsRead=true;return;}
      const observed=++revision;
      needsRead=false;
      let value;
      try {value=normalize((await api.storage.local.get(key))[key]);}
      catch {value=saved;}
      if(active && revision===observed){
        saved=value;
        show(value,true);
      }
    }
    function onChanged(changes,area) {
      // A delayed notification can describe an older write. Read the current
      // value instead of applying the event's payload to the switch.
      if(area==="local" && Object.hasOwn(changes,key))reconcile();
    }
    function request(value) {
      value=normalize(value);
      if(desired===value)return Promise.resolve();
      ++revision;
      ++pending;
      show(value,false);
      const operation=tail.then(async()=>{
        try {
          await write(value);
          saved=value;
        } catch(error) {
          needsRead=true;
          throw error;
        } finally {
          if(--pending===0 && active){
            if(needsRead)await reconcile();
            else show(saved,true);
          }
        }
      });
      tail=operation.catch(()=>{});
      return operation;
    }
    api.storage.onChanged.addListener(onChanged);
    show(desired,false);
    return {load:reconcile,request,get value(){return desired;},dispose(){
      active=false;
      api.storage.onChanged.removeListener(onChanged);
    }};
  }
  globalThis.FreeCodeSettingSync={create};
})();
