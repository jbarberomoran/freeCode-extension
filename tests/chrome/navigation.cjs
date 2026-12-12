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
  assert.deepEqual(await amazon.evaluate(card=>[
    getComputedStyle(card.querySelector("summary")).display,
    getComputedStyle(card.querySelector("ul")).listStyleType,
    getComputedStyle(card.querySelector("small")).fontSize
  ]),["grid","none","11px"],"The shadow panel applies the disclosure and source styles");
  await search.evaluate(button=>button.click());
  const toggle = panel.getByRole("switch",{name:"Auto web search"});
  await toggle.evaluate(button=>button.click());
  assert.equal(await toggle.getAttribute("aria-checked"),"false","A synthetic page click cannot opt into search");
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

  // A late response can save a discovery for its own slug but may never replace
  // a newer panel. Delay just one provider while the page switches problems.
  const github=Promise.withResolvers();
  await browser.route(provider,async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="api.github.com")return route.fulfill({json:await github.promise});
    return route.fulfill({json:responses.get(url.origin+url.pathname)});
  });
  await navigate("/problems/word-break/");
  await panel.getByText("No local web matches found yet.").waitFor();
  await search.click();
  await panel.getByText("Searching public interview reports…").waitFor();
  assert(await search.isDisabled());
  await navigate("/problems/lru-cache/");
  await amazon.locator("summary").waitFor();
  const items=[
    ["Jane","At my Amazon phone screen I was asked Word Break. I discussed dynamic programming."],
    ["Robin","My interviewer asked me to solve Word Break for the onsite interview, and we discussed recursion over prefixes."]
  ].map(([login,body])=>({title:"Amazon interview experience",body,user:{login},html_url:"https://example.org/"+login}));
  github.resolve({items});
  await browser.serviceWorkers()[0].evaluate(async()=>{
    const key="freecodeStrong:Amazon:word-break";
    const until=Date.now()+5000;
    do {
      if((await chrome.storage.local.get(key))[key])return;
      await new Promise(resolve=>setTimeout(resolve,30));
    } while(Date.now()<until);
    throw new Error("The previous search did not save its discovery");
  });
  const discovered=amazon.locator('a[href="https://example.org/Jane"]');
  assert.equal(await discovered.count(),0,"The late response belongs to Word Break only");
  await navigate("/problems/word-break/");
  await discovered.waitFor({state:"attached"});
  assert.equal(await amazon.locator("a").count(),2,"Revisiting restores the discovery from storage");
  assert.match(await amazon.locator("summary").textContent(),/High confidence/);
  console.log("Offline searches, SPA navigation, contest problems and toolbar replacement passed.");
};
