# TrueInterview component of the bundled company index

`datasets/trueinterview-bank.json` is the tracked base snapshot generated from
the public TrueInterview index at revision
[`63d5cfe7ddd3041708a4cc13c9c814746f7c1b30`](https://github.com/kevin-2023-code/Tech-Interview-Questions/tree/63d5cfe7ddd3041708a4cc13c9c814746f7c1b30).
The generator and dataset monitor read the [reviewed source record](../datasets/trueinterview-source.json). The generator verifies the pinned `data/questions.csv` SHA-256
`4477e0357b30d16a7ff91d2844dfd31c39e0a39b27ece23d89b415bfe49eb390` before producing the asset.
The snapshot date is December 8, 2026, the [last change to that CSV](https://github.com/kevin-2023-code/Tech-Interview-Questions/commit/1b28d55d8c81465bc8f2cdaa3b9d6ee46a07150e). Later repository changes leave the file unchanged. The TrueInterview component contains 534 associations across 205 problems and 75 companies.

The release generator combines this tracked base with the three separately
attributed pinned company-tag snapshots into the ignored generated file
`extension/evidence/company-dataset.json`. That combined file is the index
used by Internal matches. It is not a claim that the other three sources are
licensed under CC BY 4.0; their stated terms and attribution are recorded in
[THIRD_PARTY_NOTICES.txt](../extension/THIRD_PARTY_NOTICES.txt).

The source's `LICENSE-CONTENT.md` licenses its generated tables and company
pages under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source disclosure identifies the provider. Each browser package includes the
pinned source, credit, license URL and a description of our changes in
[THIRD_PARTY_NOTICES.txt](../extension/THIRD_PARTY_NOTICES.txt).

The source records candidate-reported interview and online-assessment questions.
It has a per-row company field and its own reported date and report-count
metadata. freeCode does not copy question statements, solutions, interview
reports, or paid content. It does not treat the source's total `report_count`
as a per-company figure.

## Conservative LeetCode bridge

TrueInterview uses its own `slug`, which is not a LeetCode identifier. The
reviewed bridge in `datasets/trueinterview-leetcode-map.json` records 214
canonical LeetCode titles, slugs, and direct problem URLs. Each entry is an
exact normalized title match from a TrueInterview row whose format is
`algorithm`, cross-checked against public LeetCode title/slug metadata and an
independent archived canonical-title lookup. The generator excludes similarly named AI-coding,
object-oriented-programming, SQL, system-design, behavioral, and other tasks.
This is a title-based association, so it remains visible as an all-time listing
with an unavailable figure. It is not interview confidence or a probability.

`reported` is source-row metadata. When a row has exactly one company and its
reported date is present, freeCode also records the shortest supported recency
window with a null figure. A month is conservatively treated as its first day.
Rows naming more than one company retain only the all-time listing because the
source does not attribute that date to each company. Missing or future dates
also remain all-time only. These windows indicate that a source row has a
reported date within the window. They are not frequencies, counts, or a claim
that a company asked the problem during the entire period.

## Regenerate after review

Download the source's pinned `data/questions.csv` and review the source
revision, CC BY attribution, mapping, and output diff. Then run:

```sh
python3 scripts/build-trueinterview.py /path/to/questions.csv \
  --output datasets/trueinterview-bank.json
node tests/trueinterview-dataset.cjs
```

For a changed snapshot, [review and pin the combined index](DEVELOPMENT.md#dataset-integration-and-updates) before running `python3 scripts/prepare-company-libraries.py` and `node tests/public-bank/check.cjs`.

The checked-in TrueInterview snapshot is deterministic. Its generator verifies
the expected source columns and mapping shape, only writes valid canonical
LeetCode URLs, and does not read the company-tag repositories. The separate
combined-index generator reads the reviewed pinned inputs before a release.
