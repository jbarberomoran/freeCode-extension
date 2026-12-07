#!/usr/bin/env python3
"""Convert one offline Liquid-style company CSV snapshot into the freeCode dataset format."""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
import tempfile
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

MAX_BYTES = 20 * 1024 * 1024
WINDOWS = {
    "1. Thirty Days.csv": "30d", "Thirty Days.csv": "30d", "thirty-days.csv": "30d",
    "2. Three Months.csv": "90d", "Three Months.csv": "90d", "three-months.csv": "90d",
    "3. Six Months.csv": "180d", "Six Months.csv": "180d", "six-months.csv": "180d",
    "4. More Than Six Months.csv": "olderThan180d", "More Than Six Months.csv": "olderThan180d", "more-than-six-months.csv": "olderThan180d",
    "One Year.csv": "365d", "Twelve Months.csv": "365d", "twelve-months.csv": "365d",
    "5. All.csv": "all", "All.csv": "all", "All Time.csv": "all", "all.csv": "all", "all-time.csv": "all",
}
SLUG_HEADERS = {"slug", "problem slug", "problem_slug"}
URL_HEADERS = {"url", "link", "leetcode url", "leetcode_url", "problem url", "problem_url"}
FREQUENCY_HEADERS = {"frequency", "frequency %", "frequency score", "frequency_score", "percent", "count", "score"}
RESERVED = {"__proto__", "prototype", "constructor"}


def fail(message: str) -> None:
    raise ValueError(message)


def text(value: str, field: str, maximum: int = 180) -> str:
    if not isinstance(value, str) or not value or value != value.strip() or len(value) > maximum:
        fail(f"{field} must be a trimmed non-empty string")
    if any(ord(char) < 32 or ord(char) == 127 for char in value):
        fail(f"{field} contains a control character")
    return value


def https_url(value: str, field: str) -> str:
    value = text(value, field, 2048)
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password or parsed.fragment:
        fail(f"{field} must be a clean HTTPS URL")
    return value


def metadata(args: argparse.Namespace) -> dict[str, str]:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.updated):
        fail("--updated must be YYYY-MM-DD")
    try:
        date.fromisoformat(args.updated)
    except ValueError:
        fail("--updated must be YYYY-MM-DD")
    return {
        "name": text(args.source_name, "--source-name"),
        "url": https_url(args.source_url, "--source-url"),
        "origin": text(args.origin, "--origin", 500),
        "updated": args.updated,
        "license": text(args.license, "--license"),
        "frequencyUnit": args.frequency_unit,
    }


def normalized_header(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip().lower().replace("_", " "))


def window_for(path: Path, explicit: str | None) -> str:
    if explicit:
        return explicit
    if path.name in WINDOWS:
        return WINDOWS[path.name]
    fail(f"cannot map {path.name!r} to a time window; pass --window")


def slug_from_url(value: str) -> str:
    parsed = urlparse(value.strip())
    match = re.fullmatch(r"/problems/([a-z0-9]+(?:-[a-z0-9]+)*)(?:/description)?/?", parsed.path.lower())
    if parsed.scheme not in {"http", "https"} or parsed.hostname not in {"leetcode.com", "www.leetcode.com"} or parsed.query or parsed.fragment or not match:
        fail("a URL must be a LeetCode /problems/<slug>/ URL")
    return match.group(1)


def value_for(raw: str, unit: str, row: int) -> int | float | None:
    value = raw.strip()
    if value.lower() in {"", "-", "n/a", "na", "null", "none"}:
        return None
    if unit == "unreported":
        fail(f"row {row} has a figure but --frequency-unit is unreported")
    if unit == "percent":
        value = value.removesuffix("%").strip()
    value = value.replace(",", "")
    try:
        number = float(value)
    except ValueError:
        fail(f"row {row} has an invalid frequency {raw!r}")
    if not number >= 0 or number > 1_000_000_000:
        fail(f"row {row} has an out-of-range frequency")
    if unit == "percent" and number > 100:
        fail(f"row {row} has a percent above 100")
    if unit == "count":
        if not number.is_integer():
            fail(f"row {row} has a non-integer count")
        return int(number)
    return int(number) if number.is_integer() else number


def select_header(headers: dict[str, str], choices: set[str], field: str, requested: str | None) -> str | None:
    if requested:
        key = normalized_header(requested)
        if key not in headers:
            fail(f"{field} column {requested!r} is missing")
        return headers[key]
    matches = [headers[key] for key in choices if key in headers]
    if len(matches) != 1:
        fail(f"{field} needs one explicit column; supported headers are {sorted(choices)}")
    return matches[0]


def company_for(path: Path, explicit: str | None) -> str:
    if explicit:
        company = text(explicit, "--company", 160)
    # The Liquid layout is Company/<numbered period>.csv. Directory names are its company keys.
    elif path.name in WINDOWS and path.parent.name not in {"", "."}:
        company = text(path.parent.name, "company directory", 160)
    else:
        fail(f"cannot identify a company for {path}; pass --company")
    if company in RESERVED:
        fail("company uses a reserved key")
    return company


def load_csv(path: Path, args: argparse.Namespace, fixed_company: str | None) -> tuple[str, str, list[tuple[str, int | float | None]]]:
    if path.stat().st_size > MAX_BYTES:
        fail(f"{path} exceeds 20 MiB")
    window = window_for(path, args.window)
    company = company_for(path, fixed_company or args.company)
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames:
            fail(f"{path} has no header")
        headers = {normalized_header(name): name for name in reader.fieldnames if name}
        if args.slug_column:
            slug_column = select_header(headers, SLUG_HEADERS, "slug", args.slug_column)
        else:
            slug_matches = [headers[key] for key in SLUG_HEADERS if key in headers]
            if len(slug_matches) > 1:
                fail("slug has multiple candidate columns; pass --slug-column")
            slug_column = slug_matches[0] if slug_matches else None
        if args.url_column:
            url_column = select_header(headers, URL_HEADERS, "problem URL", args.url_column)
        else:
            url_matches = [headers[key] for key in URL_HEADERS if key in headers]
            if len(url_matches) > 1:
                fail("problem URL has multiple candidate columns; pass --url-column")
            url_column = url_matches[0] if url_matches else None
        if not slug_column and not url_column:
            fail("each CSV needs an explicit slug or LeetCode URL column")
        frequency_column = None if args.frequency_unit == "unreported" else select_header(headers, FREQUENCY_HEADERS, "frequency", args.frequency_column)
        rows = []
        for number, row in enumerate(reader, start=2):
            if None in row or any(value is None for value in row.values()):
                fail(f"row {number} has the wrong number of columns")
            raw_slug = row.get(slug_column, "").strip().lower() if slug_column else slug_from_url(row.get(url_column, ""))
            if slug_column and url_column and slug_from_url(row.get(url_column, "")) != raw_slug:
                fail(f"row {number} declares conflicting slug and URL")
            if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", raw_slug) or raw_slug in RESERVED or len(raw_slug) > 160:
                fail(f"row {number} has an invalid explicit problem slug")
            amount = None if args.frequency_unit == "unreported" else value_for(row.get(frequency_column, ""), args.frequency_unit, number)
            rows.append((raw_slug, amount))
    return company, window, rows


def input_files(values: list[Path]) -> list[Path]:
    files: list[Path] = []
    seen: set[Path] = set()
    for value in values:
        if value.is_file():
            candidates = [value]
        elif value.is_dir():
            # A directory is the documented Liquid-style root. Ignore unrelated CSVs.
            candidates = sorted(path for path in value.rglob("*.csv") if path.name in WINDOWS)
            if not candidates:
                fail(f"directory has no supported period CSVs: {value}")
        else:
            fail(f"input is not a file or directory: {value}")
        for candidate in candidates:
            resolved = candidate.resolve()
            if resolved not in seen:
                seen.add(resolved)
                files.append(candidate)
    return files


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", nargs="+", type=Path, help="CSV files or Liquid-style directories from one snapshot")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--source-name", required=True)
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--origin", required=True, help="Verbatim original provenance, not a permission classification")
    parser.add_argument("--updated", required=True)
    parser.add_argument("--license", required=True)
    parser.add_argument("--frequency-unit", required=True, choices=("percent", "score", "count", "unreported"))
    parser.add_argument("--company", help="Explicit company name for every input")
    parser.add_argument("--window", choices=("30d", "90d", "180d", "365d", "olderThan180d", "all"), help="Explicit period for every input")
    parser.add_argument("--slug-column")
    parser.add_argument("--url-column")
    parser.add_argument("--frequency-column")
    args = parser.parse_args()
    if args.output.exists():
        fail("--output already exists; snapshots are never merged or overwritten")
    source = metadata(args)
    problems: dict[str, dict[str, dict[str, int | float | None]]] = {}
    company_names: dict[tuple[str, str], str] = {}
    for path in input_files(args.inputs):
        company, window, rows = load_csv(path, args, None)
        for slug, amount in rows:
            case_key = (slug, company.casefold())
            previous_name = company_names.get(case_key)
            if previous_name and previous_name != company:
                fail(f"company case conflict for {slug}: {previous_name!r} and {company!r}")
            company_names[case_key] = company
            windows = problems.setdefault(slug, {}).setdefault(company, {})
            if window in windows and windows[window] != amount:
                fail(f"conflicting duplicate row for {slug}/{company}/{window}")
            windows[window] = amount
    if not problems:
        fail("snapshot contains no problems")
    if len(problems) > 50000 or any(len(group) > 500 for group in problems.values()):
        fail("snapshot exceeds the problem or company limit")
    if sum(len(windows) for group in problems.values() for windows in group.values()) > 250000:
        fail("snapshot exceeds 250000 frequency figures")
    output = {"schemaVersion": 1, "source": source, "problems": problems}
    encoded = (json.dumps(output, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode("utf-8")
    if len(encoded) > MAX_BYTES:
        fail("output exceeds 20 MiB")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    try:
        with tempfile.NamedTemporaryFile(dir=args.output.parent) as handle:
            handle.write(encoded)
            handle.flush()
            os.link(handle.name, args.output)
    except FileExistsError:
        fail("--output already exists; snapshots are never merged or overwritten")


if __name__ == "__main__":
    try:
        main()
    except ValueError as error:
        print(f"build-dataset: {error}", file=sys.stderr)
        raise SystemExit(2)
