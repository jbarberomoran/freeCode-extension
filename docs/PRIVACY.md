# Privacy

Autocomplete and Internal matches use local data. Company-bank updates and web searches have separate settings.

## What leaves the browser

By default, freeCode checks the TrueInterview source on GitHub daily. In the extension options, choose **Weekly** or **Off** to change that schedule. The other three bundled company snapshots change only with a reviewed build or release. The TrueInterview request identifies its source repository, revision and data file. GitHub can see the device’s IP address and request time. The check requires no account, editor content or current problem title. Changed data is validated and stored locally. A failed update leaves the previous bank available.

Choose **Search web matches** to search for the current problem once. Enabling **Auto web search** allows freeCode to start a search when you visit a problem. Switching it off stops future automatic searches. A provider may already have received a request before you turn the setting off.

The extension sends problem-specific search terms derived from the visible title or URL slug to GitHub Issues (api.github.com), the Mwmbl web index (api.mwmbl.org) and the PullPush Reddit archive (api.pullpush.io). Each service can see the search terms, your IP address and the time. Its own policies govern its logs. Requests omit credentials and referrers. Opening a source link visits its publisher. freeCode has no analytics endpoint or account system.

## What stays on your device

The autocomplete engine reads your editor content, current language and parameter types in the LeetCode page to generate suggestions. freeCode does not send editor text, submissions, test cases or LeetCode credentials to a search provider. LeetCode independently runs its editor and handles Run and Submit.

The extension uses browser-local storage for settings, high-confidence discoveries and a dataset change marker. The four bundled source snapshots are extension resources read in memory. A downloaded TrueInterview update and optional manual imports are kept in extension-origin IndexedDB. Selecting a local JSON file or a supported archive does not subscribe you to another update service. The extension reads selected files in memory, checks archive hashes locally, and stores the resulting imported index in the browser. It does not upload file contents or send local filenames or paths to a server. Only the current problem’s records are used for the panel. Selecting Internal matches displays those names inside the LeetCode page. Its scripts can interact with the panel and read displayed information. The in-page panel is not a confidentiality boundary. Closing the panel or switching tabs removes those names from view. Consider this before displaying confidential company associations.

Use the extension options to remove an imported bank and return to the latest automatically updated data, or the bundled data if no update has been stored. A clean uninstall clears the extension’s local settings under normal browser operation. Your original files stay on disk.

## Limited Use

freeCode follows the [Chrome Web Store Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq#limited-uses-of-user-data). It uses information from the current problem only to provide interview practice features. The extension contacts the services described above for company data updates and for searches you request or enable. It does not sell user data, share it for advertising, build advertising profiles or send your activity to the developers for human review.

## Permissions and questions

The manifest requests local storage, scheduled alarms, access to the LeetCode page, and host access for the TrueInterview GitHub update check and the three search services. The consent setting controls whether automatic requests run even when browser access has already been granted. Safari may separately ask you to allow access to a website. [Report a privacy or security concern privately](https://github.com/jbarberomoran/freeCode-extension/security/advisories/new)
