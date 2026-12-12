// Exercise upgrades from both toolbar states using disposable profiles.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {chromium} = require(path.resolve(process.argv[4]));

async function inspectInstall(directory, profile, expectedVersion, previousId, expectedPinned, hasBank) {
  const browser = await chromium.launchPersistentContext(profile, {
    executablePath: chromium.executablePath(),
    headless: true,
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--disable-extensions-except=" + directory, "--load-extension=" + directory,
      "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND"],
  });
  let id;
  try {
    const tab = await browser.newPage();
    tab.setDefaultTimeout(15000);
    await tab.goto("chrome://extensions", {waitUntil: "domcontentloaded"});
    const item = tab.locator("extensions-item").filter({hasText: "freeCode"});
    id = await item.getAttribute("id");
    assert.match(id, /^[a-p]{32}$/, "Chrome must register the freeCode extension");

    const manifest = JSON.parse(fs.readFileSync(path.join(directory, "manifest.json"), "utf8"));
    await tab.goto("chrome-extension://" + id + "/" + manifest.options_ui.page);
    const state = await tab.evaluate(() => ({
      id: chrome.runtime.id, version: chrome.runtime.getManifest().version,
    }));
    assert.equal(state.id, id);
    assert.equal(state.version, expectedVersion);
    if (previousId) {
      assert.equal(id, previousId, "Chrome must recognize the existing installation");
      const settings=await tab.evaluate(()=>chrome.storage.local.get(["jbcodeCppEnabled","freecodeDatasetUpdateFrequency"]));
      assert.equal(settings.jbcodeCppEnabled,false);
      assert.equal(settings.freecodeDatasetUpdateFrequency,"off");
      if(hasBank) {
        const row=await tab.evaluate(()=>FreeCodeDatasetStore.read("two-sum"));
        assert.equal(row.metadata.source.name,"Upgrade fixture");
        assert.deepEqual(row.companies,{Example:{all:0}});
        assert(!row.metadata.supplemental,"An existing private override must keep replacing the built-in results");
      }
    } else {
      await tab.evaluate(() => chrome.storage.local.set({jbcodeCppEnabled:false,freecodeDatasetUpdateFrequency:"off"}));
      if(hasBank)await tab.evaluate(()=>FreeCodeDatasetStore.replace({
        schemaVersion:1,source:{name:"Upgrade fixture",url:"https://example.test/snapshot",
          origin:"Synthetic",license:"Fixture",updated:"2026-01-15",frequencyUnit:"score"},
        problems:{"two-sum":{Example:{all:0}}}
      }));
    }
    console.log("Verified installed extension", expectedVersion, id);
  } finally {
    await browser.close();
  }
  // Chrome can omit its action API when no toolbar action is declared.
  const prefs = JSON.parse(fs.readFileSync(path.join(profile, "Default", "Preferences"), "utf8"));
  assert.equal((prefs.extensions?.pinned_extensions || []).includes(id), expectedPinned, "Upgrade changed toolbar placement");
  return id;
}

async function run(previous, candidate, pinned) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "freecode-upgrade-"));
  const installed = path.join(scratch, "installed");
  const profile = path.join(scratch, "profile");
  const hasBank=fs.existsSync(path.join(previous,"evidence/dataset-store.js"));
  try {
    assert(!fs.existsSync(profile));
    let previousId;
    const versions = [];
    for (const source of [previous, candidate]) {
      fs.cpSync(source, installed, {recursive: true});
      const {version} = JSON.parse(fs.readFileSync(path.join(installed, "manifest.json"), "utf8"));
      versions.push(version);
      previousId = await inspectInstall(installed, profile, version, previousId, Boolean(previousId && pinned),hasBank);
      if (source === previous && pinned) {
        // Seed the user-selected toolbar state while the disposable browser is closed.
        const filename = path.join(profile, "Default", "Preferences");
        const prefs = JSON.parse(fs.readFileSync(filename, "utf8"));
        prefs.extensions.pinned_extensions = [...new Set([...(prefs.extensions.pinned_extensions || []), previousId])];
        fs.writeFileSync(filename, JSON.stringify(prefs));
      }
      fs.rmSync(installed, {recursive: true});
    }
    assert.notEqual(...versions, "Upgrade requires two different releases");
    console.log(versions.join(" → "), pinned ? "remained pinned" : "remained unpinned",
      "and preserved ID, preferences"+(hasBank?" and the local override.":"."));
  } finally {
    fs.rmSync(scratch, {recursive: true, force: true});
  }
}

Promise.all([false, true].map(pinned => run(process.argv[2], process.argv[3], pinned))).catch(error => { console.error(error); process.exitCode = 1; });
