# Company-interview dataset research

Research date: 2026-12-06. This is a reproducible, read-only review of the
repositories at the pinned commits below. Counts are from their Git trees and
CSV/JSON contents, not from README marketing claims. A **raw row** is one row
in one window CSV. A **company--slug pair** is the distinct `(company
directory name in lowercase, URL-derived LeetCode slug)` across all windows; it is **not** a
distinct interview report.

## Current packaging decision

This review was completed on December 6, 2026. At that time, public packages excluded the three company-frequency datasets below because the audit could not identify explicit redistribution terms. That historical finding remains documented in this file.

The current 2.1.0 release candidate bundles the reviewed, pinned snapshots from all four sources after a separate distribution decision by the project. The additional three snapshots remain subject to the team’s ongoing legal review. This document does not assert a licence or permission for them. The original source, revision, date, provenance description and any stated terms remain visible in the extension and [third-party notices](../extension/THIRD_PARTY_NOTICES.txt).

The combined index contains 3,468 problem slugs, 692 company names, and 19,538 distinct company/problem listings at these revisions. It shows 127 companies for Merge Intervals from four sources and 16 companies for Insert Interval from three. Those counts describe the snapshot only. They do not establish independent interview reports, likelihood, or current company practice.

TrueInterview remains separately attributed under the source's CC BY 4.0 content terms. The historical provenance, collection-method, overlap, and Terms of Service observations below remain relevant to how the other three sources should be described. See [GitHub’s licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) and [LeetCode's Terms of Service](https://leetcode.com/terms/).

| Bundled source | Pinned reviewed revision | Source date |
| --- | --- | --- |
| TrueInterview | [63d5cfe](https://github.com/kevin-2023-code/Tech-Interview-Questions/tree/63d5cfe7ddd3041708a4cc13c9c814746f7c1b30) | 2026-12-08 |
| liquidslr | [2b71796](https://github.com/liquidslr/leetcode-company-wise-problems/tree/2b71796266751b4736a7ef180efb6847879166ee) | 2026-10-20 |
| snehasishroy | [e095c25](https://github.com/snehasishroy/leetcode-companywise-interview-questions/tree/e095c259cfd036e3ddb6886e84d7075c2faac477) | 2026-07-12 |
| Kdmeenaa | [27d1159](https://github.com/Kdmeenaa/leetcode-company-wise-problems/tree/27d1159b396ed3ec4e778cf529782e48bbd60206) | 2026-08-27 |

## Audited upstreams

| Repository at audited revision | Data layout and measured coverage | Freshness / maintenance | Licence and provenance | Assessment |
| --- | --- | --- | --- | --- |
| [liquidslr/leetcode-company-wise-problems](https://github.com/liquidslr/leetcode-company-wise-problems/tree/2b71796266751b4736a7ef180efb6847879166ee) | 2,350 CSVs, exactly 470 companies x five windows (30d, 3m, 6m, >6m, all); **36,347 raw rows**, **16,922 unique company--slug pairs**, **3,396 unique URL slugs**; 5.88 MB CSV. Columns include difficulty, title, frequency, acceptance, link (and topics in one window). | HEAD and last CSV-changing commit `2b71796266751b4736a7ef180efb6847879166ee`, 2026-10-20 (`Update Problem [Oct 20]`). | No `LICENSE`/`COPYING` in HEAD; GitHub reports no licence. README describes LeetCode company tags but does not document collection rights or sample methodology. | Most recent CSV revision among the requested candidates. Treat its frequency as a reported tag, not probability. |
| [snehasishroy/leetcode-companywise-interview-questions](https://github.com/snehasishroy/leetcode-companywise-interview-questions/tree/e095c259cfd036e3ddb6886e84d7075c2faac477) | 1,642 CSVs: 656 company directories; **39,904 raw rows**, **17,826 unique company--slug pairs**, **3,399 unique URL slugs**; 4.35 MB. Window coverage is uneven: all 656, >6m 621, 6m 208, 3m 104, 30d 53. CSV fields are ID, URL, title, difficulty, acceptance %, frequency %. | HEAD `e095c259cfd036e3ddb6886e84d7075c2faac477` (2026-08-16) only updates README. Last CSV-changing commit is [`fba277fc720b81a0e083226bc62139e420d1cefd`](https://github.com/snehasishroy/leetcode-companywise-interview-questions/commit/fba277fc720b81a0e083226bc62139e420d1cefd), 2026-08-16, message “Update problems as of 12 July.” | No licence. The [published README](https://github.com/snehasishroy/leetcode-companywise-interview-questions/blob/e095c259cfd036e3ddb6886e84d7075c2faac477/README.md#L20-L30) says a contributor needs LeetCode Premium, Selenium and username/password; the [published scraper](https://github.com/snehasishroy/leetcode-companywise-interview-questions/blob/e095c259cfd036e3ddb6886e84d7075c2faac477/src/main/java/Scraper.java#L9-L44) imports Selenium, logs into LeetCode and visits its problem set. | This validates the narrower claim that the author documents a Premium/Selenium login-based collection workflow. |
| [Kdmeenaa/leetcode-company-wise-problems](https://github.com/Kdmeenaa/leetcode-company-wise-problems/tree/27d1159b396ed3ec4e778cf529782e48bbd60206) | 2,350 CSVs, 470 companies x the exact same five path/window names as liquidslr; **37,714 raw rows**, **17,340 unique company--slug pairs**, **3,392 unique URL slugs**; 6.10 MB. Same header/layout. | HEAD and last CSV-changing commit `27d1159b396ed3ec4e778cf529782e48bbd60206`, 2026-08-27. | No licence and no collection/methodology documentation. | Not an independent corroboration. Against liquidslr it has 2,350 matching relative CSV paths and 1,105 byte-identical files (47%); remaining files share the schema. Treat as a near-mirror/derivative until author documentation establishes otherwise. |

### Older / derived candidates

| Candidate | What the repository actually contains | Why it is not a new primary source |
| --- | --- | --- |
| [krishnadey30/LeetCode-Questions-CompanyWise](https://github.com/krishnadey30/LeetCode-Questions-CompanyWise/tree/fb5f78b55eead7f948aada8459c5bfd31ae8abbc) | 537 CSVs; 200 companies; 7,134 pairs; 1,446 unique problems; legacy all-time/6-month/1-year/2-year naming. HEAD is 2023-04-01. No licence or origin statement. | Stale, incomplete and unlicensed; could only be a historical comparison after rights are clarified. |
| [bluebread/leetcode-company-wise-rating](https://github.com/bluebread/leetcode-company-wise-rating/tree/2adee388c982abaf7d557b6448eb27d712eea10d) | 1,888 generated CSVs, 1.45 MB, 2,003 unique problems and 7,331 company–problem pairs; the README says it combines ratings with `snehasishroy` company data. Its output is a rating-enriched transformation, not a fresh occurrence survey. HEAD 2025-10-02; no licence. | Explicit derivative, so cannot increase confidence or provide independent evidence. |
| [azaanmr/LeetCompanies](https://github.com/azaanmr/LeetCompanies/tree/19ce57d276113f120b9743b79081f41a95e21869) | MIT application code; local `global_problems.json` has 3,392 problems and `companies.json` has 470 companies (4.38 MB JSON). Its `scripts/process_data.js` consumes a local `CSV DATA` folder with the liquidslr-style five named windows. HEAD 2026-09-21. | A convenient transformed bundle but no documented provenance or right to redistribute the input CSVs. MIT does not resolve input-data rights. |
| [saitarrun/LeetMap-Pro](https://github.com/saitarrun/LeetMap-Pro/tree/bdeab11cabe230ec617a36a2dceb0927fc0f9995) | MIT app code; 752 JSON data files totalling 21.2 MB. Its 2026-12-06 `sync-status.json` reports 685 companies/3,468 problems and explicitly lists liquidslr, snehasishroy and another 470-company mirror among sources. Its [README pipeline](https://github.com/saitarrun/LeetMap-Pro/blob/bdeab11cabe230ec617a36a2dceb0927fc0f9995/README.md#architecture--data-pipeline) downloads and aggregates those upstreams; the [sync script](https://github.com/saitarrun/LeetMap-Pro/blob/bdeab11cabe230ec617a36a2dceb0927fc0f9995/scripts/sync-data.py) also calls LeetCode GraphQL. | Useful competitor/architecture reference, but explicitly a multi-source aggregate. Its “verified sources” counts should never be interpreted as independent reports; it also inherits upstream rights/provenance risk. |

### Comparability and duplicate finding

The requested sources are not a suitable ensemble: liquid and Kdmeenaa share
all 2,350 relative file names, while LeetCompanies' processor expects the
liquidslr naming verbatim. Bluebread says it incorporates snehasishroy; LeetMap
names liquid and snehasishroy as upstreams. Combining their rows would double
count the same underlying company-tag observations and falsely inflate
confidence. A source should be one *lineage*, not one GitHub repository.

Using lowercased company-directory names and URL slugs, without merging aliases,
the three main sources have **20,466** union company--slug pairs and **14,391**
three-way intersection. Pairwise intersections are liquid/Kdmeenaa **16,201**
(Jaccard 0.897), liquid/snehasishroy **14,415** (0.709), and
Kdmeenaa/snehasishroy **15,397** (0.779). These are overlap diagnostics, not
independent confirmation counts.

The observed 3,392–3,399 unique-problem totals should also not be treated as
complete LeetCode coverage: title/URL normalisation, retired problems,
different capture moments and missing time-window CSVs all affect them.

## Competitor data behaviour

Competitors make the practical model clear:

* LeetCompanies compiles a static local JSON index for instant lookup. It
  retains percentages and windows but cites neither raw-data permission nor
  independent interview reports.
* LeetMap Pro has an automated daily workflow that downloads repository
  tarballs, merges aliases and shows upstream names. It supplies current
  timestamps and source links, but its contributors are not independent
  measurements and automatic retrieval would replicate the licensing/ToS risk.
* The reviewed commercial-looking claims (“asked by”/frequency) are therefore
  reporting labels. freeCode must say “reported tag/frequency from [source]”
  rather than “asked by”, “likelihood”, or “probability”. An absent match means
  “no record in the selected source”, not “has not been asked”.

### Actual extension packages, not just aggregator sites

Two inspected Manifest V3 extension repositories both bundle offline JSON, but
neither establishes a licensed raw-data provenance:

* [Leet Companies Extension manifest at `0afacc0`](https://github.com/azaanmr/LeetCompanies-Extension/blob/0afacc07d156675e80b53deafa9a510428eb6f26/manifest.json#L1-L54)
  exposes `data/problem_companies.json`; its [content script](https://github.com/azaanmr/LeetCompanies-Extension/blob/0afacc07d156675e80b53deafa9a510428eb6f26/content.js#L12-L18)
  fetches that packaged file. The [README](https://github.com/azaanmr/LeetCompanies-Extension/blob/0afacc07d156675e80b53deafa9a510428eb6f26/README.md#L20-L57)
  claims 470+ companies and offline operation but cites no upstream dataset.
* [LeetCode Company Tags manifest at `83b2534`](https://github.com/VinitArgulwar/leetcode-company-tags-extension/blob/83b253478d8c7e1dca50ebfbb9f8afa52776ca5e/manifest.json#L1-L57)
  exposes `data/problems_db.json` and `data/companies_meta.json`. Its
  [README](https://github.com/VinitArgulwar/leetcode-company-tags-extension/blob/83b253478d8c7e1dca50ebfbb9f8afa52776ca5e/README.md#L3-L60)
  discloses a July 12, 2025 cutoff and 3,160+/680+ claim, but no upstream.
  Its [builder](https://github.com/VinitArgulwar/leetcode-company-tags-extension/blob/83b253478d8c7e1dca50ebfbb9f8afa52776ca5e/build_data.py#L122-L158)
  compiles unnamed local company CSV directories with `URL` and `Frequency %`
  fields. That is compatible with the snehasishroy-style format, but it is not
  proof of identity; record the provenance as **undisclosed**, not inferred.

## Recommended freeCode design

freeCode now ships a generated four-source local index and supports a
replaceable **local snapshot** contract for imports. Each source snapshot is a
single JSON document with `schemaVersion`, `source`, and `problems`; `source`
must contain exactly the provenance fields relevant to display and review:

```json
{
  "name": "Provider snapshot",
  "url": "https://provider.example/snapshot",
  "origin": "Candidate submissions collected by Provider",
  "updated": "2026-12-06",
  "license": "CC-BY-4.0",
  "frequencyUnit": "percent"
}
```

The implemented contract deliberately preserves exact source company keys and
maps only named windows. It validates source metadata, dates, URLs, safe keys,
explicit URL/slug fields, numeric range/unit, conflicting duplicates and a 20
MiB document limit. It does **not** infer a slug from a title, merge aliases,
guess a time cutoff, fetch remotely or scrape. See the project’s
[`DATASET-IMPORT.md`](DATASET-IMPORT.md) for its
converter and valid windows (`30d`, `90d`, `180d`, `365d`,
`olderThan180d`, `all`).

The Internal matches panel groups associations by reporting window and
snapshot date. Its **?** disclosure lists the source links that contributed to
the current problem. A company association is a reported source tag, not
interview probability. Existing public testimonial/source URLs stay separate.
The weekly GitHub Action checks source revisions. A reviewed, revision-pinned
source can also produce an importable index. [Maintainer instructions](DEVELOPMENT.md#dataset-integration-and-updates)

### Delivery and storage choices

| Approach | Tradeoff and decision |
| --- | --- |
| Bundle the four reviewed snapshots | Instant first use. Each update needs a reviewed build or release, traceable attribution and the project's separate distribution review. |
| Query GitHub when opening each problem | Requires connectivity and introduces request latency and rate limits. Local lookup covers this use case. |
| Download periodically and cache | TrueInterview can update on the selected schedule. The other three sources stay pinned until a reviewed build or release. The workflow checks for changes independently of browsing. |
| JSON indexed by slug | Compact, portable import format. Loading a multi-megabyte JSON file on every navigation would repeatedly parse unrelated problems. |
| IndexedDB | Parse once on import. At runtime retrieve one problem and its source metadata in one transaction. Source lineages remain visible and do not increase confidence scores. |
| GitHub Actions | Detect upstream changes weekly using Git file identities. A reviewed revision can be converted to a validated package input or import artifact. |

### Data tests before enabling a source

* schema/version and UTF-8 validation; slug validation from an explicit source
  URL or slug (no title inference and no company alias normalisation);
* stable counts (companies, unique slugs, pairs by window) recorded in a
  manifest and reviewed on change;
* conflicting duplicate `(problem, company, window)` values must fail, while
  identical rows coalesce; no confidence increase merely from mirrors;
* source URL reachability and required `name`, `url`, `origin`, `updated`,
  `license` and `frequencyUnit` metadata; `updated` must be the source's
  stated snapshot cutoff, not a README-only commit date;
* UI tests for no-match wording, per-source expandable evidence, offline load,
  and Chrome/Safari storage parity.

## Local lookup measurements

One headless Chrome release test on macOS imported a synthetic 1,307,647-byte JSON snapshot containing 3,400 problems, 470 company names and 40,800 company–problem pairs. Validation and storage took 103 ms. The median and 95th percentile over 100 subsequent IndexedDB reads both rounded to 0.1 ms. These timings cover the local store call in a warm extension context. Panel rendering, service-worker startup and external interview searches have separate costs. Reproduce the benchmark with the packaged Chrome test in [DEVELOPMENT.md](DEVELOPMENT.md).

## What is known vs. unknown

Auditable: the repository revisions, tree counts, file sizes/layouts, measured
row/slug coverage, byte-identical liquid/Kdmeenaa files, declared code
licences, and documented scraper/derivative statements above.

Unknown: the number of human interview reports behind any percentage, sampling
window semantics, source-account eligibility, accuracy after capture, and any
author's right to redistribute the Premium-derived data. Those unknowns rule
out a meaningful statistical confidence score. The current packaging decision
and its separate legal review do not turn the dataset associations into
independent interview evidence or change the original source terms.
