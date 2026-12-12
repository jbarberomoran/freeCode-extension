# freeCode

![freeCode fC monogram](extension/icons/128.png)

[Build from source](docs/DEVELOPMENT.md#build-a-release) · [Releases](https://github.com/jbarberomoran/freeCode-extension/releases)

freeCode is a browser extension for solving LeetCode problems. It adds a yellow lightbulb beside Debug.

- **Web matches** shows companies and the linked interview reports behind each confidence rating.
- **Internal matches** looks up the current problem in the active local company bank. Its **?** button lists the contributing datasets.
- A local autocomplete slider controls contextual suggestions in the LeetCode editor.

freeCode is an independent project.

## Evidence and catalog

**High** means two or more independently attributed firsthand accounts name the exact problem. **Moderate** means at least one firsthand account names it. **Low** indicates a related variant.

The bundled evidence catalog contains **five high-confidence company/problem pairs across four companies**. A high-confidence pair requires at least two independent, named first-person public interview reports that identify the exact problem. The underlying reports are recorded in [the evidence catalog](extension/evidence/reports.js).

The catalog can grow locally when a live public search finds a high-confidence exact match. General preparation advice, related variants, public practice lists, private datasets, and unsourced reposts do not qualify.

Confidence describes available public evidence. It does not establish that a company currently asks a problem, how often it asks it, or that an individual candidate will receive it.

## Company datasets

freeCode bundles a reviewed, pinned local index from four sources. The index contains 3,468 problems, 692 companies, and 19,538 distinct company/problem listings at the bundled revisions. The source disclosure in **Internal matches** lists only the sources that contributed to the current problem.

In the extension options, open **Company data updates → Check for updates** and choose **Daily** (default), **Weekly**, or **Off**. The scheduled check refreshes TrueInterview. The other three source snapshots are refreshed during a reviewed build or release, then shipped in the next package. All four sources remain available offline after installation.

Choose **Add local sources** to combine additional local files with the built-in bank. Select a freeCode JSON export or the reviewed GitHub `.tar.gz` or `.tgz` archives for liquidslr, snehasishroy and Kdmeenaa. Pick all desired files in one selection. Sources already bundled are deduplicated. freeCode checks each archive locally and never uploads the files.

**Use only imported data** keeps the original replacement behavior, including on problems missing from the import. Existing imports retain this setting after upgrading. Removing either type of import restores the latest successful automatic update or the bundled bank.

The bulb preloads local evidence when a problem opens. Web searches require a click on **Search web matches** or an explicit opt-in to **Auto web search**. Select **Internal matches** to see the companies listed for the current LeetCode slug. Each reporting window appears once, from shortest to longest. A window refers to its source snapshot. Companies from different snapshots share the same interval heading, with their snapshot months beside their names. When the month is shared, it appears once in the heading. All-time listings have their own group. Click **?** in this tab to see the contributing datasets.

Public releases include the four-source index listed below. TrueInterview’s associations are matched by reviewed title correspondence. A bank listing describes what its dataset records. The **Web matches** tab independently shows exact or related public interview accounts.

| Bundled source | Snapshot date |
| --- | --- |
| [TrueInterview public interview index](https://github.com/kevin-2023-code/Tech-Interview-Questions/tree/63d5cfe7ddd3041708a4cc13c9c814746f7c1b30) | December 8, 2026 |
| [liquidslr/leetcode-company-wise-problems](https://github.com/liquidslr/leetcode-company-wise-problems/tree/2b71796266751b4736a7ef180efb6847879166ee) | October 20, 2026 |
| [snehasishroy/leetcode-companywise-interview-questions](https://github.com/snehasishroy/leetcode-companywise-interview-questions/tree/e095c259cfd036e3ddb6886e84d7075c2faac477) | July 12, 2026 |
| [Kdmeenaa/leetcode-company-wise-problems](https://github.com/Kdmeenaa/leetcode-company-wise-problems/tree/27d1159b396ed3ec4e778cf529782e48bbd60206) | August 27, 2026 |

Distribution of the three additional snapshots is pending review. The [third-party notices](extension/THIRD_PARTY_NOTICES.txt) record the source revisions and terms separately from the MIT software license. [TrueInterview attribution, coverage and mapping](docs/TRUEINTERVIEW.md) · [source audit](docs/DATASETS.md) · [data and import details](docs/DATASET-IMPORT.md)

## Chrome installation

1. Download and extract `freeCode-Chrome-<version>.zip` into a stable directory such as `~/Applications/freeCode-Chrome`.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose the extracted directory containing `manifest.json`.
5. Open or refresh a LeetCode problem.

Chrome stores the unpacked directory path and uses it to identify the manual installation. Keep that directory stable across updates. To update, replace its contents with the new release and select **Reload** on the freeCode extension card.

## Safari installation

freeCode is distributed as a **GitHub developer release**. The macOS package targets macOS 14 or later on Intel and Apple Silicon. The Safari resources ZIP contains the web extension sources. The macOS ZIP contains a development build of its host app.

1. For a persistent installation on your Mac, open `safari/freeCode/freeCode.xcodeproj` in Xcode 27. Select your Apple Development signing team for both the app and the extension, build the Release scheme, and copy the resulting `freeCode.app` to Applications.
2. Open the app, then go to **Safari → Settings → Extensions**, enable freeCode and grant it access to LeetCode.
3. Refresh a problem and open the yellow bulb beside Debug.

The prebuilt GitHub app uses an ad-hoc development signature. It has no Apple notarization ticket, so another Mac's Gatekeeper can reject the download. Building with your own development identity avoids relying on a downloaded ad-hoc app. [Apple’s Safari development installation guide](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension)

Chrome and Safari control toolbar placement. In Chrome, use the pin in the Extensions menu. In Safari, use **View → Customize Toolbar**. The bulb remains available on supported pages with site access.

## Use

1. Visit a LeetCode problem.
2. Open the yellow lightbulb beside **Debug**.
3. Choose **Web matches** or **Internal matches**. In **Web matches**, click a company to read its interview reports. Each expanded source shows the month and year supplied by the report or its provider. An undated source displays **Date unavailable**. In **Internal matches**, **?** opens the dataset sources.
4. Use **Autocomplete** and **Auto web search** at the bottom of either tab. A fresh install starts with autocomplete on and auto web search off. Each browser remembers your choices.

Autocomplete reads parameters in the active editor locally. It uses declared types, documented argument types and common container operations across all 19 algorithm language modes. For example, a Java array offers `length`, a Python list offers `append`, and Go’s `len(` can suggest a slice parameter. freeCode skips control-flow snippets such as `if` and `while`. Type recognition covers familiar interview signatures and standard types; an unannotated or ambiguous parameter may produce no suggestion.

## Privacy

Autocomplete and local matches run in your browser. Scheduled data checks contact GitHub without sending the current problem or editor text. If you request a web search or enable **Auto web search**, the three providers receive a problem-specific query and can see your IP address. [Privacy and storage details](docs/PRIVACY.md)

## Troubleshooting

**The lightbulb is missing**

Refresh the LeetCode tab. Confirm that freeCode is enabled and has access to `leetcode.com` in browser extension settings.

**Autocomplete does not appear**

Turn on the slider. Suggestions appear after a recognizable receiver and prefix. The extension intentionally stays silent where it cannot infer a safe completion.

**Company matches is empty**

Public providers may be unavailable, rate-limited, or contain no qualifying first-person report. A missing match does not prove that a company has never used the problem.

**A Safari update does not appear**

Update the app in its existing installation location, then refresh the LeetCode tab. If Safari still uses the prior package, toggle freeCode off and on in Safari extension settings.

## Development

See [development instructions](docs/DEVELOPMENT.md) for repository layout, testing, packaging and updates. The [Chrome Web Store checklist](docs/CHROME-STORE.md) covers public packages and reviewer notes.

## License

freeCode's original software and documentation are licensed under the MIT License. Third-party datasets and linked interview reports retain their own terms. Importing a file grants no additional redistribution rights. [MIT License](LICENSE)
