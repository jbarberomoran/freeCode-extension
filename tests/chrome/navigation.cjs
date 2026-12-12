// Client-side navigation in the local fixture only. Never change a live page.
const assert = require("node:assert/strict");

module.exports = async function checkNavigation(browser, tab, responses) {
  const panel = tab.locator("#freecode-panel");
  const search = tab.getByRole("button", {name:"Search web matches"});
  const navigate = async path => tab.evaluate(value => history.pushState({}, "", value), path);
  const calls = [];
  const provider = url => responses.has(url.origin + url.pathname);
  await browser.route(provider, route => {
    calls.push(new URL(route.request().url()).hostname);
    return route.abort("internetdisconnected");
  });

  await navigate("/contest/weekly-contest-1/problems/lru-cache/");
  const amazon = panel.locator('details[data-company="Amazon"]');
  await amazon.locator("summary").click();
  const links = await amazon.locator("a").allTextContents();
  assert(links.length >= 2);
  assert.deepEqual(calls, [], "Changing problem with automatic search off stays local");
  await search.click();
  await panel.locator(".desk-evidence__search-button:enabled").waitFor();
  assert.deepEqual(calls.sort(), ["api.github.com", "api.mwmbl.org", "api.pullpush.io"]);
  assert(await amazon.evaluate(card => card.open), "Failed refresh keeps the expanded card");
  assert.deepEqual(await amazon.locator("a").allTextContents(), links);

  await navigate("/problems/freecode-missing/description/");
  await panel.getByText("No local web matches found yet.").waitFor();
  await search.click();
  await panel.getByText("Company matches are currently unavailable.").waitFor();
  assert.equal(await panel.locator("details").count(), 0, "Old problem results do not leak");
  assert(await search.isEnabled(), "Manual retry is available offline");

  await navigate("/problemset/");
  await panel.waitFor({state:"detached"});
  await navigate("/problems/daily-temperatures/description/");
  const bulb = panel.locator(".bulb");
  await bulb.waitFor();
  assert.equal(await bulb.getAttribute("aria-expanded"), "false");
  await tab.evaluate(() => {
    const nav = document.querySelector("nav");
    const replacement = nav.cloneNode(false);
    replacement.append(nav.querySelector("button").cloneNode(true));
    nav.replaceWith(replacement);
  });
  await bulb.click();
  await panel.locator('details[data-company="BlackRock"] summary').waitFor();
  assert.equal(await panel.count(), 1, "A rebuilt LeetCode toolbar has exactly one bulb");
  assert.equal(calls.length, 6, "No implicit lookups on subsequent navigation");
  console.log("Offline searches, SPA navigation, contest problems and toolbar replacement passed.");
};
