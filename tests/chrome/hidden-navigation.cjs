// Simulate an SPA transition before the next poll. Each transition and assertion
// runs in a single browser task so the interval can never mask a stale panel.
const assert = require("node:assert/strict");

module.exports = async function checkHiddenNavigation(tab) {
  const result = await tab.evaluate(() => {
    const root = () => document.querySelector("#freecode-panel").shadowRoot;
    const state = () => [
      root().querySelector(".panel").getAttribute("aria-label"),
      root().querySelector(".bulb").getAttribute("aria-expanded")
    ];
    if (state()[1] === "true") root().querySelector(".bulb").click();
    history.pushState({}, "", "/problems/merge-intervals/description/");
    root().querySelector(".bulb").click();
    const opened = state();
    history.replaceState({}, "", "/problems/daily-temperatures/description/");
    document.dispatchEvent(new Event("visibilitychange"));
    return {opened, resumed:state(), bulbs:document.querySelectorAll("#freecode-panel").length};
  });
  assert.deepEqual(result.opened, ["Company matches for Merge Intervals","true"]);
  assert.deepEqual(result.resumed, ["Company matches for Daily Temperatures","true"]);
  assert.equal(result.bulbs,1);
  await tab.locator('#freecode-panel details[data-company="BlackRock"] summary').waitFor();
  assert.equal(await tab.locator('#freecode-panel details[data-company="Goldman Sachs"]').count(),0);
  console.log("The bulb and visibility return recheck the problem before the next timer tick.");
};
