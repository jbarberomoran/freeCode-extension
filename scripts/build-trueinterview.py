#!/usr/bin/env python3
"""Build the reviewed TrueInterview-to-LeetCode company listing snapshot.

The input CSV is the CC BY 4.0 TrueInterview index at a pinned revision.  The
review map contains only manually checked, canonical LeetCode title/slug pairs.
It deliberately treats a matching title as an all-time company listing, not a
per-company frequency, confidence score, or interview probability.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import tempfile
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
EXPECTED_COLUMNS = {
    "slug", "title", "format", "companies", "reported", "report_count", "url"
}
SOURCE_REPOSITORY = "kevin-2023-code/Tech-Interview-Questions"
SOURCE_REVISION = "19cdf69e9735a4252fa5df49018762f965c12364"
SOURCE_DATE = "2026-12-06"
SOURCE_URL = f"https://github.com/{SOURCE_REPOSITORY}/tree/{SOURCE_REVISION}"
CSV_SHA256 = "85aa9c07105630590ab4300a30bd101510b5ff6ff02598df5adf3169f87bbcf0"
CANONICAL_PREFIX = "https://leetcode.com/problems/"
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def fail(message: str) -> None:
    raise ValueError(message)


def title_key(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", value.casefold())


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def read_mapping(path: Path) -> dict[str, str]:
    document = json.loads(path.read_text(encoding="utf-8"))
    if document.get("schemaVersion") != 1 or not isinstance(document.get("mappings"), list):
        fail("mapping must be schema version 1 with a mappings list")
    mappings: dict[str, str] = {}
    for item in document["mappings"]:
        if not isinstance(item, dict):
            fail("mapping entry must be an object")
        slug, title, url = item.get("slug"), item.get("title"), item.get("url")
        if not isinstance(slug, str) or not SLUG.fullmatch(slug):
            fail("mapping contains an invalid LeetCode slug")
        if not isinstance(title, str) or not title.strip() or title != title.strip():
            fail("mapping contains an invalid canonical title")
        if url != CANONICAL_PREFIX + slug + "/":
            fail("mapping URL does not agree with its canonical LeetCode slug")
        key = title_key(title)
        if key in mappings:
            fail("mapping contains a duplicate canonical title")
        mappings[key] = slug
    if not mappings:
        fail("mapping cannot be empty")
    return mappings


def reported_window(value: str) -> str | None:
    """Return the shortest conservative recency window for one source-row date.

    The source can publish either a calendar date or a calendar month.  A month
    is interpreted as its first day so that the selected upper-bound window is
    never more recent than the record supports.  Its date belongs to the row,
    therefore callers must only use it when that row names one company.
    """
    value = value.strip()
    if not value:
        return None
    try:
        reported = (date.fromisoformat(value) if len(value) == 10
                    else date.fromisoformat(value + "-01"))
    except ValueError:
        fail("CSV has an invalid reported date")
    age = (date.fromisoformat(SOURCE_DATE) - reported).days
    if age < 0:
        return None
    for days, window in ((30, "30d"), (90, "90d"), (180, "180d"), (365, "365d")):
        if age <= days:
            return window
    return "olderThan180d"


def read_rows(path: Path, mapping: dict[str, str]) -> dict[str, dict[str, dict[str, None]]]:
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames or not EXPECTED_COLUMNS.issubset(reader.fieldnames):
            fail("TrueInterview CSV is missing required public-index columns")
        problems: dict[str, dict[str, dict[str, None]]] = {}
        for line, row in enumerate(reader, start=2):
            if None in row or any(value is None for value in row.values()):
                fail(f"CSV row {line} has the wrong number of columns")
            # Non-algorithm formats can reuse a familiar title for a different task.
            if row["format"].strip() != "algorithm":
                continue
            slug = mapping.get(title_key(row["title"]))
            if not slug:
                continue
            names = [name.strip() for name in row["companies"].split(";") if name.strip()]
            if not names:
                continue
            window = reported_window(row["reported"]) if len(names) == 1 else None
            for name in names:
                if len(name) > 160 or any(ord(char) < 32 for char in name):
                    fail(f"CSV row {line} has an invalid company name")
                windows = problems.setdefault(slug, {}).setdefault(name, {"all": None})
                if window:
                    windows.setdefault(window, None)
    if not problems:
        fail("no reviewed algorithm titles were found in the TrueInterview CSV")
    return {slug: dict(sorted(companies.items(), key=lambda item: item[0].casefold()))
            for slug, companies in sorted(problems.items())}


def snapshot(problems: dict[str, dict[str, dict[str, None]]]) -> dict:
    return {
        "schemaVersion": 1,
        "source": {
            "name": "TrueInterview public interview index",
            "url": SOURCE_URL,
            "origin": "Title-based company listings from the TrueInterview public index, matched to reviewed canonical LeetCode titles and slugs.",
            "updated": SOURCE_DATE,
            "license": "CC BY 4.0, TrueInterview attribution required",
            "frequencyUnit": "unreported",
        },
        "problems": problems,
    }


def write_json(document: dict, output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(document, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode("utf-8")
    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False) as handle:
        temporary = Path(handle.name)
        handle.write(payload)
    try:
        os.replace(temporary, output)
    except BaseException:
        temporary.unlink(missing_ok=True)
        raise


def build(csv_path: Path, mapping_path: Path, expected_sha256: str = CSV_SHA256) -> dict:
    if not re.fullmatch(r"[a-f0-9]{64}", expected_sha256):
        fail("expected CSV SHA-256 must be 64 lowercase hexadecimal characters")
    if sha256(csv_path) != expected_sha256:
        fail("CSV bytes do not match the reviewed TrueInterview revision")
    return snapshot(read_rows(csv_path, read_mapping(mapping_path)))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help="pinned data/questions.csv from TrueInterview")
    parser.add_argument("--mapping", type=Path,
                        default=ROOT / "datasets" / "trueinterview-leetcode-map.json")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not args.csv.is_file():
        fail("CSV input does not exist")
    write_json(build(args.csv, args.mapping), args.output)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, json.JSONDecodeError) as error:
        raise SystemExit(f"build-trueinterview: {error}")
