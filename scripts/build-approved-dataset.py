"""Build the single metadata-reviewed, revision-pinned source into an importable file."""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]


def reviewed(config):
    data=json.loads(config.read_text(encoding="utf-8"))
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+",data["repository"]):
        raise ValueError("Invalid repository")
    if not re.fullmatch(r"[0-9a-f]{40}",data["revision"]):
        raise ValueError("An exact approved commit is required")
    if not data["permissionUrl"].startswith("https://"):
        raise ValueError("A record of data redistribution permission is required")
    return data


def build(data, checkout, output):
    checkout=checkout.resolve()
    head=subprocess.check_output(["git","-C",str(checkout),"rev-parse","HEAD"],text=True).strip()
    if head!=data["revision"]:
        raise ValueError("Checked-out revision differs from the approved snapshot")
    source=data["source"]
    csv_root=(checkout/data.get("csvDirectory",".")).resolve()
    if not csv_root.is_relative_to(checkout):
        raise ValueError("CSV directory must be inside the source checkout")
    files=sorted(csv_root.glob("*/*.csv"))
    if not files or any(not path.is_file() or path.is_symlink() or not path.resolve().is_relative_to(checkout) for path in files):
        raise ValueError("Expected regular Company/Window.csv files inside the checkout")
    subprocess.run([sys.executable,ROOT/"scripts/build-dataset.py",*files,"--output",output,
                    "--source-name",source["name"],"--source-url",source["url"],"--origin",source["origin"],
                    "--updated",source["updated"],"--license",source["license"],
                    "--frequency-unit",source["frequencyUnit"]],check=True)
    subprocess.run(["node","-e","require('./extension/evidence/dataset-format.js');"
                    "FreeCodeDatasetFormat.validate(JSON.parse(require('node:fs').readFileSync(process.argv[1])));",
                    str(output.resolve())],cwd=ROOT,check=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config",type=Path)
    parser.add_argument("--github-output",type=Path)
    parser.add_argument("--checkout",type=Path)
    parser.add_argument("--output",type=Path)
    args=parser.parse_args()
    data=reviewed(args.config)
    if args.github_output:
        with args.github_output.open("a",encoding="utf-8") as handle:
            print("repository="+data["repository"],"revision="+data["revision"],sep="\n",file=handle)
    elif args.checkout and args.output:
        build(data,args.checkout,args.output)
    else:
        parser.error("Supply --github-output or both --checkout and --output")
