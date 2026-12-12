// Exercise the alarm, options UI and actual storage after a failed scheduled check.
const assert = require("node:assert/strict");
const {setTimeout:delay} = require("node:timers/promises");

// The pinned Playwright treats a pending Promise as truthy in waitForFunction.
// Resolve each browser read before deciding whether the alarm has settled.
async function waitForUpdate(manager, predicate, message) {
  const deadline=Date.now()+10_000;
  do {
    if (await manager.evaluate(predicate)) return;
    await delay(40);
  } while (Date.now()<deadline);
  assert.fail(message);
}

module.exports = async function checkUpdates(browser, manager) {
  await browser.route("https://api.github.com/repos/**", route=>route.fulfill({status:403,body:""}));
  // The fixture has automatic checks off and a populated automatic bank.
  // Mark it due, then re-enable checks through the same control a user sees.
  await manager.evaluate(()=>chrome.storage.local.remove("freecodeDatasetUpdateStatus"));
  await manager.selectOption("#update-frequency","weekly");
  await waitForUpdate(manager,async()=>{
    const alarm=await chrome.alarms.get("freecode-dataset-update");
    const {freecodeDatasetUpdateStatus:status}=await chrome.storage.local.get("freecodeDatasetUpdateStatus");
    return alarm?.periodInMinutes===7*24*60 && status?.error?.includes("HTTP 403");
  },"The weekly alarm and saved HTTP 403 must both be present before reloading");
  await manager.reload();
  await manager.locator("#update-frequency:enabled").waitFor();
  assert.equal(await manager.inputValue("#update-frequency"),"weekly");
  assert.match(await manager.innerText("#update-status"),/Your saved data is still available/);
  await manager.selectOption("#update-frequency","off");
  await waitForUpdate(manager,async()=>!(await chrome.alarms.get("freecode-dataset-update")),
    "Switching checks off must remove the alarm");
  // The caller checks both the visible row and the preserved source revision.
};
