# Company data imports

## Bundled sources and local imports

Every current freeCode package includes the four reviewed source snapshots below. The combined index contains 3,468 problems, 692 companies, and 19,538 company/problem listings at these revisions. It contains 127 companies for Merge Intervals across four sources and 16 for Insert Interval across three. Snapshot coverage changes only when a later reviewed build updates the bundled files.

| Bundled source | Reviewed GitHub revision | Source date |
| --- | --- | --- |
| TrueInterview public interview index | [63d5cfe](https://github.com/kevin-2023-code/Tech-Interview-Questions/tree/63d5cfe7ddd3041708a4cc13c9c814746f7c1b30) | December 8, 2026 |
| liquidslr | [2b71796](https://github.com/liquidslr/leetcode-company-wise-problems/tree/2b71796266751b4736a7ef180efb6847879166ee) | October 20, 2026 |
| snehasishroy | [e095c25](https://github.com/snehasishroy/leetcode-companywise-interview-questions/tree/e095c259cfd036e3ddb6886e84d7075c2faac477) | July 12, 2026 |
| Kdmeenaa | [27d1159](https://github.com/Kdmeenaa/leetcode-company-wise-problems/tree/27d1159b396ed3ec4e778cf529782e48bbd60206) | August 27, 2026 |

Open freeCode’s extension options and choose **Add local sources** to add a freeCode JSON snapshot or collection. The picker also accepts the three reviewed GitHub `.tar.gz` or `.tgz` archives above. It does not add a duplicate source that is already bundled. A local file can extend a future package with a newly reviewed source without replacing the current bank.

Use the original GitHub source `.tar.gz` for the exact commit. For an authorized repository, the GitHub archive path is `https://codeload.github.com/OWNER/REPOSITORY/tar.gz/FULL_COMMIT_SHA`. Copy the repository and full 40-character SHA from the revision link above. A renamed ZIP or a manually repacked directory fails the integrity check.

The [source registry](../extension/evidence/upstreams.json) records the SHA-256 of each decompressed TAR. freeCode verifies the bytes before parsing CSV data in memory. It never runs code from a file. An unrecognized archive, duplicate library or invalid row leaves the previous selection in place.

The selection replaces prior local files. Choose up to eight snapshots totaling 20 MiB of input, with at most 16 MiB per expanded TAR. The displayed import counts refer to local files. In **Internal matches**, freeCode combines those files with its current built-in data. It keeps the built-in copy when a legacy export includes that same repository. The **?** disclosure lists the sources that contributed to the current problem. A company appears once, using the most recent supported lower bound. The source date describes a reporting window and cannot identify an interview day.

Scheduled checks refresh TrueInterview only. The three company-tag snapshots update during a reviewed build or release. To refresh local files, select the complete new set. For a full override choose **Use only imported data → Import replacement** and select JSON files. This hides built-in results even for missing problems. Existing overrides keep working. **Remove dataset** clears the import and restores the latest valid automatic or bundled data.

## Regenerate the bundled index for a reviewed build

The release build regenerates the combined four-source index before packaging. To reproduce it while reviewing a source update, run:

```sh
python3 scripts/prepare-company-libraries.py
```

The generator combines the tracked TrueInterview base snapshot with the three pinned reviewed revisions and writes the ignored generated file `extension/evidence/company-dataset.json`. From a fresh checkout it obtains the reviewed archives as part of preparation. Use `--archives DIR` to reproduce a build from a directory of reviewed `owner.tar.gz` archives. Review the output, source attribution, and tests before packaging. Do not add the generated file to Git. Local CSV conversion with `build-dataset.py` remains available for other snapshots.

## JSON contract

Each individual source uses `schemaVersion: 1`. A collection uses `{"schemaVersion": 2, "snapshots": [...]}` with one to eight individual sources and a 20 MiB import limit.

```json
{
  "schemaVersion": 1,
  "source": {
    "name": "Provider snapshot",
    "url": "https://provider.example/snapshot",
    "origin": "Candidate submissions collected by Example",
    "updated": "2026-12-06",
    "license": "CC-BY-4.0",
    "frequencyUnit": "percent"
  },
  "problems": {
    "two-sum": {"Example Co": {"30d": 83.5, "90d": null}}
  }
}
```

`origin` is a descriptive original provenance, such as `Candidate submissions collected by Example`. `frequencyUnit` is `percent`, `score`, `count`, or `unreported`. Valid time windows are `30d`, `90d`, `180d`, `365d`, `olderThan180d`, and `all`. `olderThan180d` means `Over 180 days ago` and is distinct from an actual one-year (`365d`) window.

`null` means the company lists the problem in that window without publishing a figure. Omit a window when the source says nothing about it. A company name is an exact source key. Do not normalize, alias, or merge company names. The validator rejects unsafe keys, malformed source metadata, invalid dates and URLs, conflicting structures, malformed numeric values, and documents over 20 MiB.

## Convert Liquid-style CSV files

For a snapshot arranged as `Company/1. Thirty Days.csv`, `Company/2. Three Months.csv`, `Company/3. Six Months.csv`, `Company/4. More Than Six Months.csv`, and `Company/5. All.csv`, the directory name becomes the company only when it follows that layout. Those file names map to `30d`, `90d`, `180d`, `olderThan180d`, and `all`. Hyphenated `thirty-days.csv`, `three-months.csv`, `six-months.csv`, `more-than-six-months.csv`, and `all.csv` variants are supported too. `One Year.csv` and `Twelve Months.csv` map to `365d`.

```sh
python3 scripts/build-dataset.py "Acme" \
  --output /tmp/acme-2026-12-06.json \
  --source-name "Acme public snapshot" \
  --source-url "https://example.org/acme-snapshot" \
  --origin "Candidate submissions collected by Acme" --updated 2026-12-06 \
  --license "CC-BY-4.0" --frequency-unit percent
```

Each CSV needs either an explicit `Slug`, `Problem Slug`, or `Problem_Slug` column, or a `URL`, `Link`, `LeetCode URL`, or `Problem URL` column containing an exact `https://leetcode.com/problems/<slug>/` URL. Canonical `/description/` URLs are accepted. The converter never infers a slug from a title. It accepts a `Frequency` or `Frequency %` column by convention. With `percent`, raw values must be in the 0–100 range and may include `%`. Use `--slug-column`, `--url-column`, or `--frequency-column` when a valid source uses another explicit column name. Multiple candidate URL columns require `--url-column`. If a row includes an explicit slug and URL, they must match. Use `--company` when the directory name is not the source company and `--window` for an unrecognised period file name.

You can pass a directory such as `Acme` to scan its supported period files recursively. The converter ignores unrelated CSVs in directory mode. Passing individual files remains supported.

Identical duplicate rows coalesce. A different second value for the same problem, company, and window fails the import. Company names are preserved exactly, and case-only conflicts such as `Amazon` and `amazon` for one problem fail rather than being double-counted. The converter maps named periods only and never guesses a cutoff date. Supply the source’s actual cutoff date with `--updated`. The output path must not already exist, so one invocation always represents one snapshot.

## Validate

`extension/evidence/dataset-format.js` provides `FreeCodeDatasetFormat.validate(document)`. It returns normalized null-prototype data only after all limits and fields pass. Run the regression suite with:

```sh
node scripts/test.cjs
```

## Convert another reviewed source locally

Use a clean checkout of the commit listed in [the source registry](../extension/evidence/upstreams.json). From the freeCode repository, run the command below with the paths to your checkout and desired output. The tool reads tracked CSVs offline and preserves the repository URL, revision, period labels and source frequency unit.

```sh
python3 scripts/convert-reviewed-source.py /path/to/cloned-repository /path/to/company-bank.json
```

In freeCode’s options, choose the resulting file under **Add local sources**. Keep unreviewed data outside `extension/` and outside public archives.
