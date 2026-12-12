# Offline company-frequency dataset import

To use the three historical company libraries together, run the following from the freeCode repository with Python 3 and Git installed.

```sh
python3 scripts/prepare-company-libraries.py company-libraries.json
```

In the extension options, choose the generated file. It includes the reviewed liquidslr, snehasishroy and Kdmeenaa snapshots plus the bundled TrueInterview bank. You can also select multiple individual snapshot files together. Imports replace the previous selection in one transaction. The panel combines company names for the current problem, counts a company once, and shows the contributing sources under **?**. Data stays in the browser. Public release ZIPs contain the licensed bundled bank. For the historical libraries, the panel selects the evidence with the most recent supported lower bound. It groups the resulting companies by interval and sorts each group by source date. This estimates the relative recency of the evidence. The CSV revision cannot identify an interview day.


Choose a snapshot you have permission to use locally. Publishing a copy of the data requires its own permission. The converter does not make network requests, scrape a site, or combine a prior output with a new snapshot.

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

## Prepare a local copy of one of the three reviewed repositories

Use a clean checkout of the commit listed in [the source registry](../extension/evidence/upstreams.json). From the freeCode repository, run the command below with the paths to your checkout and desired output. The tool reads tracked CSVs offline and preserves the repository URL, revision, period labels and source frequency unit.

```sh
python3 scripts/convert-reviewed-source.py /path/to/cloned-repository /path/to/company-bank.json
```

In the browser’s freeCode extension options, select your file under **Import dataset**. For a personal build that includes this bank from startup, place the file at `extension/evidence/company-dataset.json` in a separate local copy of freeCode before building. Keep this personal copy and its packages separate from the public release. One bank is active at a time. The three sources contain overlapping tags.
