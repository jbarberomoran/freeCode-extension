"""Generate the pinned, offline four-source company index for Chrome and Safari."""
import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BANK = ROOT / "extension/evidence/company-dataset.json"


def download(folder):
    sources = json.loads((ROOT / "extension/evidence/upstreams.json").read_text())
    for entry in sources:
        repo, sha = entry["repository"], entry["reviewed"]
        if not re.fullmatch(r"[A-Za-z0-9_-]+/[A-Za-z0-9_-]+", repo) or not re.fullmatch("[a-f0-9]{40}", sha):
            raise ValueError("Invalid company source pin")
        target = folder / (repo.split("/")[0] + ".tar.gz")
        subprocess.run(["curl", "--disable", "--fail", "--silent", "--show-error", "--proto", "=https",
                        "--max-filesize", str(16 * 1024 * 1024), "--max-time", "90", "--retry", "3",
                        "--output", target, f"https://codeload.github.com/{repo}/tar.gz/{sha}"], check=True)


def prepare(output=None, archives=None):
    expected = (ROOT / "datasets/company-bank.sha256").read_text().strip()
    if output is not None and output.exists():
        raise FileExistsError(f"Choose a new output path: {output}")
    if output is None and BANK.is_symlink():
        raise ValueError("Unexpected symlink for generated company index")
    if output is None and archives is None and BANK.is_file() and hashlib.sha256(BANK.read_bytes()).hexdigest() == expected:
        print("Verified cached four-source company index")
        return
    with tempfile.TemporaryDirectory() as temporary:
        if archives is None:
            archives = Path(temporary)
            download(archives)
        payload = subprocess.check_output(["node", ROOT / "scripts/assemble-bank.cjs", archives])
    digest = hashlib.sha256(payload).hexdigest()
    if digest != expected:
        raise ValueError(f"Unexpected company index SHA-256 {digest}. Review the sources before changing the pin.")
    if output is None:
        # Never leave a partial bank behind on a failed rebuild.
        with tempfile.TemporaryDirectory(dir=BANK.parent) as staging:
            candidate = Path(staging) / BANK.name
            candidate.write_bytes(payload)
            candidate.replace(BANK)
    else:
        with output.open("xb") as handle:
            handle.write(payload)
    print(f"Prepared four verified company sources in {output or BANK}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", type=Path, help="Optional new export file instead of the build index")
    parser.add_argument("--archives", type=Path, help="Read <owner>.tar.gz files from this directory instead of downloading")
    args = parser.parse_args()
    try:
        prepare(args.output, args.archives)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"{exc}\n")
