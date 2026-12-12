# TrueInterview bundled company listings

`extension/evidence/company-dataset.json` is generated from the public
TrueInterview index at revision
[`19cdf69e9735a4252fa5df49018762f965c12364`](https://github.com/kevin-2023-code/Tech-Interview-Questions/tree/19cdf69e9735a4252fa5df49018762f965c12364).
The generator and dataset monitor read the [reviewed source record](../datasets/trueinterview-source.json). The generator verifies the pinned `data/questions.csv` SHA-256
`85aa9c07105630590ab4300a30bd101510b5ff6ff02598df5adf3169f87bbcf0` before producing the asset.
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
  --output extension/evidence/company-dataset.json
node tests/trueinterview-dataset.cjs
node tests/public-bank/check.cjs
```

The checked-in snapshot is deterministic. The generator verifies the expected
source columns and mapping shape, only writes valid canonical LeetCode URLs, and
does not read the company-tag repositories.
