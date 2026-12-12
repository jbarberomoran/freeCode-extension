"""Compare file identities on GitHub without downloading or redistributing CSV rows."""
import argparse
import json
import os
import re
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def github(endpoint):
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "freeCode-dataset-monitor"}
    if token := os.getenv("GITHUB_TOKEN"):
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request("https://api.github.com/" + endpoint, headers=headers), timeout=30) as response:
        return json.load(response)


def files(repo, sha):
    tree = github(f"repos/{repo}/git/trees/{sha}?recursive=1")
    if tree.get("truncated"):
        raise ValueError(f"{repo}: incomplete GitHub tree")
    return {entry["path"]: entry["sha"] for entry in tree["tree"] if entry["type"] == "blob" and
            (entry["path"].lower().endswith(".csv") or Path(entry["path"]).name.lower().startswith(("license","copying")))}


def compare(registry):
    changed = False
    report = ["## Company dataset upstreams", ""]
    for entry in registry:
        repo, baseline = entry["repository"], entry["reviewed"]
        if not re.fullmatch(r"[\w.-]+/[\w.-]+",repo) or not re.fullmatch(r"[a-f0-9]{40}",baseline):
            raise ValueError("Invalid repository or review revision")
        head = github(f"repos/{repo}/commits/HEAD")["sha"]
        delta = 0
        if head != baseline:
            old, new = files(repo,baseline), files(repo,head)
            delta = sum(old.get(name) != new.get(name) for name in old.keys() | new.keys())
        changed |= delta > 0
        url = f"https://github.com/{repo}/compare/{baseline}...{head}"
        report.append(f"- [{repo}]({url}) — {delta} changed CSV or license files.")
    return changed, "\n".join(report)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check",action="store_true",help="Exit nonzero when a data or license review is due")
    args = parser.parse_args()
    reviewed = json.loads((ROOT/"extension/evidence/upstreams.json").read_text())
    bundled = json.loads((ROOT/"datasets/trueinterview-source.json").read_text())
    reviewed.append({"repository": bundled["repository"], "reviewed": bundled["revision"]})
    changed, report = compare(reviewed)
    print(report)
    if summary := os.getenv("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as output:
            print(report, file=output)
    raise SystemExit(1 if changed and args.check else 0)
