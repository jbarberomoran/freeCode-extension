# Chrome Web Store review checklist

## Candidate package

- Build from a clean commit with the [development instructions](DEVELOPMENT.md). Use the Chrome ZIP from the verified developer artifacts. The browser package is independent of macOS signing.
- Compare the version with the [public listing](https://chromewebstore.google.com/detail/freecode/cebajggdbodkdknlcdndipkoaofcfldi). The manifest must have a higher version. Check the extension ID before any future update.
- Verify the ZIP and attribution with `scripts/verify-public-release.py`. The public ZIP must contain the reviewed four-source company index at `extension/evidence/company-dataset.json` and identify each source in the notices. Exclude user imports, test data and Mac paths.
- A development build, local company export or Safari archive is unsuitable for the Store. Keep those artifacts separate.
- Use a disposable profile to test an upgrade with a local override and both toolbar states. Check both tabs, the source links, consent switches, editor completions, page navigation and recovery after failed searches.
- Confirm that the public [privacy policy](https://github.com/jbarberomoran/freeCode-extension/blob/main/docs/PRIVACY.md), [import guide](https://github.com/jbarberomoran/freeCode-extension/blob/main/docs/DATASET-IMPORT.md), listing, screenshots and dashboard disclosures describe the candidate before submitting. Keep the current listing unchanged during local review.
- Check the [Privacy practices tab](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) against the manifest and the policy. Include the optional transmission of the current problem title or slug, the IP address visible to each provider and the browser-local handling of editor content and imports. Keep the Limited Use disclosure accessible from the project homepage.

## Suggested listing text

Practice LeetCode with contextual autocomplete in 19 programming languages and company interview evidence beside the editor.

Open the yellow bulb next to Debug. **Web matches** shows linked interview reports and confidence levels. Expand a company to see its sources. Search manually or enable automatic search, which starts off.

**Internal matches** groups company listings by reporting window. Select **?** to see which of the four bundled source snapshots contributed to the current problem. Scheduled checks refresh TrueInterview. Reviewed releases update the other three snapshots. You can add supported local archives or JSON files in the extension options. Coverage depends on the available data. A match is historical evidence and does not predict your interview.

Autocomplete runs locally. Optional live searches send the problem title or identifier to search services. Your code stays out of those requests. freeCode is independent of LeetCode.

## Instructions for reviewers

1. Open [Merge Intervals](https://leetcode.com/problems/merge-intervals/description/) without signing in. Select the bulb, open Web matches and expand a company. Search is optional.
2. Open Internal matches and select **?**. On a fresh install, the disclosure identifies the bundled sources that contributed to the problem. For Merge Intervals, verify that it identifies all four sources and that their links open in a separate tab.
3. In C++, type `intervals.si` inside the starter method. Choose `size` and check that the editor inserts `intervals.size()`. No submission is required.
4. Under extension options choose **Add local sources**. Save the [synthetic JSON example](DATASET-IMPORT.md#json-contract) in a local file and select it. Open [Two Sum](https://leetcode.com/problems/two-sum/description/) and inspect Internal matches for Example Co. Remove the dataset to restore the built-in selection. No third-party files or credentials are required for review.
5. Turn automatic search off and on and check the manual search control. Change problems using LeetCode navigation. The previous problem's results should clear.

## Purpose and permissions

The single purpose is to support interview practice on the current LeetCode problem. The extension does not run or submit solutions.

| Access | Use in the Store package |
| --- | --- |
| Storage | Save preferences, local discoveries and a dataset revision marker. Imported files and automatic updates are indexed in IndexedDB. The offline index ships in the package. |
| Alarms | Schedule daily or weekly data checks. The user can switch them off. |
| leetcode.com and www.leetcode.com | Identify the problem, display the panel and provide editor suggestions. |
| api.github.com | Check the built-in TrueInterview source on the selected schedule and search public issues on request. The other bundled snapshots do not refresh at runtime. |
| api.pullpush.io and api.mwmbl.org | Search the Reddit archive and a public web index on a manual request or after opt-in. |

Data files are parsed locally. No downloaded JavaScript, WebAssembly or remote rules are executed. Selected archives are checked against local SHA-256 digests. Review the [update procedure](https://developer.chrome.com/docs/webstore/update), [permissions policy](https://developer.chrome.com/docs/webstore/program-policies/permissions/), [Manifest V3 requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements/) and [intellectual property policy](https://developer.chrome.com/docs/webstore/program-policies/impersonation-and-intellectual-property/) before distributing a new package.
