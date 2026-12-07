// Serialize setting changes from LeetCode tabs using the existing storage key.
(() => {
  const api=globalThis.browser || globalThis.chrome;
  const key="jbcodeCppEnabled";
  let pending=Promise.resolve();
  function isLeetCodeSender(sender){
    if(!sender || sender.id!==api.runtime.id)return false;
    try { const url=new URL(sender.url || sender.tab?.url || ""); return url.protocol==="https:" && (url.hostname==="leetcode.com" || url.hostname==="www.leetcode.com"); }
    catch { return false; }
  }
  api.runtime.onMessage.addListener((message,sender)=>{
    if(!isLeetCodeSender(sender))return;
    if(message?.type!=="freecode-set-autocomplete" || typeof message.enabled!=="boolean")return;
    const enabled=message.enabled;
    const change=pending.then(async()=>{
      await api.storage.local.set({[key]:enabled});
      return {enabled};
    });
    pending=change.catch(()=>{});
    return change;
  });
})();
