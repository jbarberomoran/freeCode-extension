"""Prepare a local freeCode import from a reviewed, unmodified Git checkout."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "extension/evidence/upstreams.json"


def convert(checkout, output):
    def git(*args):
        return subprocess.check_output(["git", "-C", checkout, *args], text=True).strip()

    repo_root = Path(git("rev-parse", "--show-toplevel")).resolve()
    if checkout.resolve() != repo_root:
        raise ValueError("Select the root of the cloned repository.")
    revision = git("rev-parse", "HEAD")
    reviewed = next((item for item in json.loads(REGISTRY.read_text()) if item["reviewed"] == revision), None)
    if not reviewed:
        raise ValueError("This revision has no reviewed source metadata.")
    if git("status", "--porcelain", "--untracked-files=all", "--", "*.csv"):
        raise ValueError("The checkout has local CSV changes. Use a clean checkout of the pinned revision.")
    source = reviewed["repository"]
    files = [repo_root / name for name in git("ls-tree", "-rz", "--name-only", "HEAD").split("\0")
             if name.lower().endswith(".csv")]
    subprocess.run([sys.executable, ROOT / "scripts/build-dataset.py", *files, "--output", output,
                    "--source-name", source, "--source-url", "https://github.com/" + source + "/tree/" + revision,
                    "--updated", reviewed["date"], "--origin", reviewed["origin"],
                    "--frequency-unit", reviewed["unit"],
                    "--license", "Private local copy. No dataset redistribution license identified."], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        convert(args.checkout, args.output)
    except (ValueError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"{exc}\n")
