# Development

## Repository layout

| Path | Purpose |
| --- | --- |
| `extension/` | Shared runtime, evidence classifier, company catalog, and assets |
| `safari/freeCode/freeCode.xcodeproj` | Safari host app and extension project |
| `scripts/` | Catalog, verification, archive, and release scripts |
| `tests/` | Unit and native WebKit checks |
| `dist/<version>/` | Generated paired Chrome and Safari archives |

Run commands from the repository root.

## Prerequisites

- Node.js 22 for the test suite
- Python 3 for release packaging
- Xcode 27 and macOS for the Safari host app (the project uses the Xcode 27 project format)
- Chrome for an unpacked development extension
- Safari for manual extension testing

The runtime ships without npm dependencies. Install locked browser QA tools with `npm ci --prefix ci/browser-tests`.

## Verify

Run the complete test suite:

    node scripts/test.cjs

The suite checks completion behavior, evidence classification, the bundled catalog, and registration with a simulated Monaco editor. After building the developer packages on macOS, run the packaged Safari extension tests against LeetCode’s live WebKit editor.

    version=$(node -p "require('./extension/manifest.json').version")
    python3 scripts/test-webkit.py --resources "dist-dev/$version/freeCode.app/Contents/PlugIns/freeCode Extension.appex/Contents/Resources"

The switch test sends native pointer clicks to both footer controls and verifies that rapid changes survive a page reload. Run it alone with `--toggles-only`. The editor tests accept suggestions in the 19 algorithm language modes and also check a SQL regression.

To exercise the shipped provider scripts in an isolated macOS WebKit view and headless Chrome using local Monaco models, use the locked Monaco package installed by `npm ci` and the developer archives built above.

    python3 scripts/test-browser-apps.py ci/browser-tests/node_modules/monaco-editor/min/vs --dist "dist-dev/$version"

The runners use a temporary Chrome profile and a nonpersistent WebKit data store. Neither launches Safari.app nor opens a visible window. The fixtures include mixed parameter types and check silent contexts.

## Check reviewed reports

Edit the public reports in `extension/evidence/reports.js`. Web matches classifies the current problem directly. Run `node tests/catalog.cjs` to check confidence, attribution and source links. Review changes to the expected high-confidence pairs in `tests/fixtures/reviewed-high.json` alongside changes to the reports. This fixture stays out of the browser packages.

## Build a release

For a new release, update `extension/manifest.json` and the shared `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` settings in the Xcode project. Both Safari targets inherit these values. The packager checks that the app and browser versions agree and refuses to overwrite an existing version.

Build developer packages with `python3 scripts/release.py`. Use them to exercise the packaged runtime on fresh profiles. Development output belongs under `dist-dev/<version>/`. Build the Chrome package alone with `python3 scripts/chrome.py <version>`.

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

Reviewed reports require the original public URL, company, LeetCode problem slug, exact or variant designation, and source attribution. Do not copy article text into the repository. Do not add company tags from paid products, private datasets, or unsourced reposts.

Live search can discover high-confidence exact matches. Those discoveries remain in local extension storage and are not written back into the repository automatically.

## Before release

1. Run `node scripts/test.cjs`.
2. Run `node tests/public-bank/check.cjs`.
3. Build the public packages, run the packaged Chrome and WebKit tests, and verify the exact final archives before upload.
4. Install the generated Chrome and Safari packages locally.
5. Check the lightbulb, both matches tabs, the source disclosure, autocomplete slider, and a non-C++ completion on a LeetCode problem.

To run the packaged Chrome extension on the live LeetCode editor, unzip the Chrome release into a temporary directory and run `node scripts/test-chrome.cjs /path/to/unpacked /path/to/playwright-core`. Install that Playwright version’s Chromium / Chrome for Testing browser first. The test runs headless with a disposable profile.

## Feature pull requests

Use a feature branch for each change and push work in progress to GitHub. Open a pull request against `main`. The Extension tests workflow runs on each pull request. Verify that it passes on the latest commit before merging. For editor or browser changes, also record the Chrome and Safari results on the pull request. Publish the versioned packages after the feature merges.

The pull request workflow exercises Chrome's packaged extension and native suggestion menu against pinned Monaco fixtures. To use the same fixtures locally, pass the Monaco `min/vs` directory as the last argument to `scripts/test-chrome.cjs`. For Safari-specific checks the test host embeds WebKit and does not launch Safari.app. Keep automated tests out of personal browser sessions.

## Dataset integration and updates

The dataset manager validates the selected snapshots, indexes their union by problem and company name (ignoring case and common word separators across sources), and replaces records in an extension-origin IndexedDB transaction. The primary key is the canonical problem slug. One read-only transaction fetches the metadata and that slug's companies, contributing sources and recency scores. The newest supported lower bound across snapshots selects the evidence for each company. Each reporting interval appears once. Within an interval, newer source dates appear first, with alphabetical ties. A local change marker invalidates already open panels after a successful replacement or deletion. CSV parsing and file validation run outside the LeetCode editor. No imported data enters the autocomplete scripts.

The browser update preference is stored under `freecodeDatasetUpdateFrequency`. New installations use a daily interval. Weekly checks and disabling automatic checks are available in the extension options. A browser that missed its scheduled check can catch up when its background process starts. The local bank stays available while the updater validates a revision.

Run `python3 scripts/watch-datasets.py --check` to compare the audited CSV and license files against current upstream trees. The scheduled workflow performs this read-only check on Mondays. A change that affects data or licensing requires review. A code-only or README-only commit does not flag a data refresh. Update the reviewed SHA in `datasets/upstreams.json` after examining a private-source diff. For the bundled TrueInterview source, review the license, title mappings and generated index before updating `datasets/trueinterview-source.json`. A failed network request counts as an incomplete check.

For authorized source material, regenerate a snapshot with the offline converter and validate it before importing. Keep its original attribution, the date the data represents and a source URL pointing to the reviewed version. The source's last commit may have changed only documentation.

An approved source can be enabled by adding `datasets/approved.json` in a reviewed PR. It contains `repository`, a 40-character `revision`, a `permissionUrl` documenting rights to the data, an optional `csvDirectory`, and the import format's `source` object. Use a source URL pinned to that revision. The workflow checks out that commit, processes only local company CSV files, validates the resulting JSON, and uploads the importable artifact. It never advances the approved commit automatically. The optional CSV registry has no approved upstream. The public release uses the separately licensed TrueInterview index. See [its generation notes](TRUEINTERVIEW.md).
