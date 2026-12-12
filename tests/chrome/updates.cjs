// Exercise the alarm, options UI and actual storage after a failed scheduled check.
const assert = require("node:assert/strict");

module.exports = async function checkUpdates(browser, manager) {
  await browser.route("https://api.github.com/repos/**", route=>route.fulfill({status:403,body:""}));
  // The fixture has automatic checks off and a populated automatic bank.
  // Mark it due, then re-enable checks through the same control a user sees.
  await manager.evaluate(()=>chrome.storage.local.remove("freecodeDatasetUpdateStatus"));
  await manager.selectOption("#update-frequency","weekly");
  await manager.waitForFunction(async()=>{
    const alarm=await chrome.alarms.get("freecode-dataset-update");
    const {freecodeDatasetUpdateStatus:status}=await chrome.storage.local.get("freecodeDatasetUpdateStatus");
    return alarm?.periodInMinutes===7*24*60 && status?.error?.includes("HTTP 403");
  });
  await manager.reload();
  await manager.locator("#update-frequency:enabled").waitFor();
  assert.equal(await manager.inputValue("#update-frequency"),"weekly");
  assert.match(await manager.innerText("#update-status"),/Your saved data is still available/);
  await manager.selectOption("#update-frequency","off");
  await manager.waitForFunction(async()=>!(await chrome.alarms.get("freecode-dataset-update")));
  // The caller checks both the visible row and the preserved source revision.
};
