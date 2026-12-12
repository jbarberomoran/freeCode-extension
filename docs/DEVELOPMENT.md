# Development

## Repository layout

| Path | Purpose |
| --- | --- |
| `extension/` | Shared runtime, evidence classifier, company catalog, and assets |
| `safari/freeCode/freeCode.xcodeproj` | Safari host app and extension project |
| `scripts/` | Data conversion, packaging, verification and browser runners |
| `tests/` | Unit tests, offline Chrome scenarios and native WebKit probes |
| `.build/chrome/` | Standalone unpacked Chrome build and ZIP |
| `dist-dev/<version>/` | Developer archives and ad-hoc signed macOS app |
| `dist/<version>/` | Production output |

## Runtime map

Start with `extension/manifest.json`. Its script lists define the load order for both browsers. The Chrome builder turns the background list into one classic service worker.

| Context | Responsibility | First test to run |
| --- | --- | --- |
| LeetCode page | `cpp-native.js` attaches to Monaco. The C++ engine and language-specific parameter parsers return local suggestions. | `node tests/monaco.cjs` |
| Isolated content script | `panel.js` mounts the bulb on problem and contest routes. `evidence/ui.js` owns both tabs. `setting-sync.js` reconciles rapid edits with storage. | `node tests/setting-sync.cjs` |
| Background | `evidence/background.js` checks the sender, serializes autocomplete writes, coalesces searches by slug and selects the active bank. | `node tests/evidence.cjs` |
| Options and background | `evidence/dataset-store.js` keeps imports and automatic snapshots in separate IndexedDB stores. The updater checks TrueInterview on the selected schedule. The other three bundled snapshots change only with a reviewed build or release. Locally selected archives use the packaged hash registry. | `node tests/dataset-updater.cjs` |

The intentional legacy names are part of the on-device format. All languages use `jbcodeCppEnabled`. The catalog reads both `jbcodeStrong:` and `freecodeStrong:` discoveries. Renaming those keys requires a migration.

Web searches start on a trusted click or after opt-in. Concurrent requests for a slug share one lookup. A successful or partial result can stay in memory for ten minutes. A complete outage leaves manual retry available. Local discoveries survive worker restarts.

## Prerequisites

- Node.js 22 for the test suite
- Python 3 for release packaging and curl for the first download of the pinned archives
- Xcode 27 and macOS for the Safari host app (the project uses the Xcode 27 project format)
- Chrome for an unpacked development extension
- Safari for manual extension testing

The runtime ships without npm dependencies. Run the commands below from the repository root. Keep automated tests out of personal browser profiles.

## Verify

### Local regression tests

    python3 scripts/prepare-company-libraries.py
    node scripts/test.cjs
    node tests/public-bank/check.cjs

The generator writes the ignored combined company index from the tracked TrueInterview base and the three reviewed pinned snapshots. From a fresh checkout it obtains the pinned archives during preparation. Pass `--archives DIR` to use reviewed `owner.tar.gz` archives instead. `scripts/chrome.py` and `scripts/release.py` run it automatically before their public-bank checks, so invoke it directly only when reviewing data changes. Do not commit the generated file. The test commands check the reviewed combined bank, attribution and title map. The packaged worker and browser tests below run separately.

### Packaged Chrome extension

    npm ci --prefix ci/browser-tests
    qa=ci/browser-tests/node_modules
    "$qa/.bin/playwright-core" install chromium
    version=$(node -p "require('./extension/manifest.json').version")
    python3 scripts/chrome.py "$version"
    chrome=".build/chrome/freeCode-Chrome-$version"
    node tests/chrome-worker.cjs "$chrome"
    node scripts/test-chrome.cjs "$chrome" "$qa/playwright-core" "$qa/monaco-editor/min/vs"

The lockfile selects DOMPurify 3.5.1 for the npm dependency. Monaco 0.58.0 also inlines a separate 3.4.17 copy in its prebuilt AMD test fixture. The npm override cannot change that copy. Serve this fixture only to isolated tests with the repository's synthetic inputs. The tests do not enable template sanitization. Neither Monaco nor DOMPurify belongs in a browser package. Recheck the [upstream advisory](https://github.com/advisories/GHSA-hrxw-jjj6-2g2j) and the prebuilt copy at the next Monaco upgrade.

The final command uses a disposable headless Chrome profile with local Monaco, blocked external DNS and controlled provider responses. It tests the editor, both tabs, rapid switch changes, dataset replacement, network failures and navigation while a search is pending. Omit the Monaco argument for a separate live LeetCode check. If LeetCode shows a verification page, the live editor check remains unverified.

### macOS and WebKit

Use the QA dependencies from the Chrome step. Build from a clean commit so the archive verifier can compare the packaged resources and checksums with that revision.

    qa=ci/browser-tests/node_modules
    version=$(node -p "require('./extension/manifest.json').version")
    python3 scripts/release.py
    dist="dist-dev/$version"
    python3 scripts/verify-public-release.py "$dist" --ref HEAD
    python3 scripts/test-browser-apps.py "$qa/monaco-editor/min/vs" --dist "$dist"
    python3 scripts/test-webkit.py --resources "$dist/freeCode.app/Contents/PlugIns/freeCode Extension.appex/Contents/Resources"

The first browser runner uses the packaged editor scripts with local Monaco, headless Google Chrome and a nonpersistent WebKit view. The second loads the Safari WebExtension against live LeetCode in a hidden WebKit host. It checks both tabs, data attribution, the 19 algorithm modes, SQL and rapid switch changes across reloads. Add `--toggles-only` to isolate the switch test. Neither runner opens Safari.app.

Both builders refuse to overwrite a version. Move earlier developer output aside before rebuilding the same version. Keep any manually installed Chrome directory at its original path.

## Check reviewed reports

Edit the public reports in `extension/evidence/reports.js`. The Web matches tab classifies the current problem directly. Run `node tests/catalog.cjs` to check confidence, attribution and source links. Review changes to the expected high-confidence pairs in `tests/fixtures/reviewed-high.json` alongside changes to the reports. This fixture stays out of the browser packages.

## Build a release

For a new release, update `extension/manifest.json` and the shared `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` settings in the Xcode project. Both Safari targets inherit these values. The packager checks that the app and browser versions agree, regenerates the combined company index, runs the public-bank checks, and refuses to overwrite an existing version.

Use the [verification steps](#verify) for local developer builds.

For a direct macOS distribution, install a Developer ID Application certificate and matching private key in the signing Mac’s Keychain. Set up a notarytool Keychain profile locally, using Apple’s interactive prompts. Check the available identity names with `security find-identity -v -p codesigning`. The certificate, its private key and notarization credentials must stay out of the repository, issue tracker and build logs.

    python3 scripts/release.py --production \
      --signing-identity 'Developer ID Application: Your Name (YOURTEAMID)' \
      --team-id YOURTEAMID --notary-profile your-keychain-profile

Production packages go to `dist/<version>/`. Add `--desktop` at build time to retain a versioned local archive. The macOS ZIP contains the host app and embedded Safari extension. The Safari ZIP contains the web resources. Install the Chrome ZIP as an unpacked extension. Signing and notarization can change native bytes between builds. Use release checksums and commit provenance to identify exact artifacts.

Open the downloaded production app on a clean Mac under normal Gatekeeper settings, enable freeCode in Safari, grant access to LeetCode, and verify the bulb and both matches views. Repeat on the minimum supported macOS before claiming compatibility there. The build targets macOS 14, Intel x86_64 and Apple Silicon arm64.

## Chrome development workflow

1. Run tests and package the extension.
2. Extract the Chrome archive into a stable development folder.
3. Open `chrome://extensions`, enable Developer mode, and choose **Load unpacked**.
4. Select the directory containing `manifest.json`.
5. After source changes, select **Reload** on the extension card and refresh the LeetCode tab.

Do not load the unpacked extension from a temporary directory. Chrome records its path.

## Safari development workflow

1. Open `safari/freeCode/freeCode.xcodeproj` in Xcode.
2. Build and run the freeCode host app locally.
3. Enable freeCode in **Safari → Settings → Extensions**.
4. Grant LeetCode access and refresh a problem page.

The development packager signs ad hoc. The production packager checks Developer ID signing and Apple notarization.

## Autocomplete changes

Autocomplete providers use LeetCode editor language identifiers, with a fallback to the visible language selector when Monaco uses a generic model identifier. Add a language only with:

1. Language-specific valid suggestions.
2. Positive tests for a typed or syntax-valid context.
3. Negative tests for comments, strings, control-flow prefixes, and unknown receivers where relevant.

Avoid generic keyword floods. freeCode should remain silent when it cannot infer a safe completion.

## Evidence changes

Reviewed reports require the original public URL, company, LeetCode problem slug, exact or variant designation, and source attribution. Do not copy article text into the repository. Do not add web-evidence catalog tags from paid products, private datasets, or unsourced reposts.

Live search can discover high-confidence exact matches. Those discoveries remain in local extension storage and are not written back into the repository automatically.

## Before release

1. Run `node scripts/test.cjs`.
2. Run `node tests/public-bank/check.cjs`.
3. Build the public packages, which regenerate the combined index, then run the packaged Chrome and WebKit tests and verify the exact final archives before upload.
4. Install the generated Chrome and Safari packages locally.
5. Check the lightbulb, both matches tabs, the source disclosure, autocomplete slider, and a non-C++ completion on a LeetCode problem.

## Feature pull requests

Use a feature branch for each change and push work in progress to GitHub. Open a pull request against `main`. The Extension tests workflow runs on each pull request. Verify that it passes on the latest commit before merging. For editor or browser changes, also record the Chrome and Safari results on the pull request. Publish the versioned packages after the feature merges.

## Dataset integration and updates

The base is the bundled four-source index, or the last successful TrueInterview update combined with the same three pinned source snapshots. An explicit supplemental import merges the two indexed rows for the requested slug at read time. That keeps later TrueInterview updates visible. A replacement import, including every legacy import, overrides the entire base even when a problem has no matches. The picker sets the mode in IndexedDB. An imported document cannot choose it. Source revisions and the last checked GitHub head are stored separately so documentation-only changes do not cause repeated downloads.

The dataset manager validates the selected snapshots, indexes their union by problem and company name (ignoring case and common word separators across sources), and replaces records in an extension-origin IndexedDB transaction. The primary key is the canonical problem slug. One read-only transaction fetches the metadata and that slug's companies, contributing sources and recency scores. The newest supported lower bound across snapshots selects the evidence for each company. Each reporting interval appears once. Within an interval, newer source dates appear first, with alphabetical ties. A local change marker invalidates already open panels after a successful replacement or deletion. CSV parsing and file validation run outside the LeetCode editor. No imported data enters the autocomplete scripts.

The browser update preference is stored under `freecodeDatasetUpdateFrequency`. New installations use a daily interval. Weekly checks and disabling automatic checks are available in the extension options. This setting applies to TrueInterview only. A browser that missed its scheduled check can catch up when its background process starts. The local bank stays available while the updater validates a revision.

Run `python3 scripts/watch-datasets.py --check` to compare the audited CSV and source files against current upstream trees. The scheduled workflow performs this read-only check on Mondays. A change that affects data or stated source terms requires review. A code-only or README-only commit does not flag a data refresh. For each reviewed company-tag source, record the exact commit and SHA-256 of the decompressed GitHub source TAR in `extension/evidence/upstreams.json`, then regenerate the combined index with `python3 scripts/prepare-company-libraries.py`. For TrueInterview, review its CC BY attribution, title mappings and generated base before updating `datasets/trueinterview-bank.json`. A failed network request counts as an incomplete check.

The generated file is pinned by its exact SHA-256 in `datasets/company-bank.sha256`. When changing sources, run `node scripts/assemble-bank.cjs DIR > .build/candidate.json` with the three reviewed `owner.tar.gz` files in `DIR` and an existing `.build/` directory. Inspect the resulting rows, dates, attribution and overlap. Only after review, record the digest of that file, update the expected coverage in `tests/public-bank/check.cjs`, and rerun the generator with `--archives DIR`. The standard build reuses a verified file when its digest already matches.

For an additional reviewed source, regenerate a snapshot with the offline converter and validate it before importing. Keep its original attribution, the date the data represents and a source URL pointing to the reviewed version. The source's last commit may have changed only documentation.

A reviewed source can be added through `datasets/approved.json` in a reviewed PR. It contains `repository`, a 40-character `revision`, a required HTTPS `permissionUrl`, an optional `csvDirectory`, and the import format's `source` object. Use a source URL pinned to that revision. The workflow checks out that commit, processes only local company CSV files, validates the resulting JSON, and uploads the importable artifact. It never advances the approved commit automatically. The four bundled sources are documented in [DATASETS.md](DATASETS.md); see [TrueInterview generation notes](TRUEINTERVIEW.md) for its distinct CC BY component.
