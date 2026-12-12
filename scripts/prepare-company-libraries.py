"""Build a browser-local import from the three pinned company libraries and the public bank."""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def prepare(output):
    if output.exists():
        raise FileExistsError(f"Choose a new output path: {output}")
    sources = json.loads((ROOT / "extension/evidence/upstreams.json").read_text())
    snapshots = []
    with tempfile.TemporaryDirectory() as temporary:
        workspace = Path(temporary)
        for source in sources:
            repo = workspace / source["repository"].split("/")[0]
            subprocess.run(["git", "init", "-q", str(repo)], check=True)
            subprocess.run(["git", "-C", str(repo), "fetch", "-q", "--depth=1",
                            "https://github.com/" + source["repository"] + ".git",
                            source["reviewed"]], check=True)
            subprocess.run(["git", "-C", str(repo), "checkout", "-q", "--detach", source["reviewed"]], check=True)
            converted = repo.with_suffix(".json")
            subprocess.run([sys.executable, ROOT / "scripts/convert-reviewed-source.py", repo, converted], check=True)
            snapshots.append(json.loads(converted.read_text()))
    snapshots.append(json.loads((ROOT / "extension/evidence/company-dataset.json").read_text()))
    payload = json.dumps({"schemaVersion": 2, "snapshots": snapshots}, ensure_ascii=False, separators=(",", ":"))
    with output.open("x", encoding="utf-8") as handle:
        handle.write(payload)
    print(f"Prepared {len(snapshots)} local sources in {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.output)
