"""Exercise the packaged Safari extension against a live LeetCode page."""
import argparse
import json
from pathlib import Path
import plistlib
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
version = json.loads((root / "extension/manifest.json").read_text())["version"]
resources = root / "dist" / version / "freeCode.app/Contents/PlugIns/freeCode Extension.appex/Contents/Resources"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--editor-only", action="store_true")
parser.add_argument("--dataset-only",action="store_true")
parser.add_argument("--toggles-only",action="store_true",help="exercise native rapid-toggle persistence")
parser.add_argument("--resources",type=Path,default=resources,help="WebExtension resources directory (defaults to packaged release)")
args = parser.parse_args()
resources=args.resources.resolve()
if not resources.is_dir():
    raise SystemExit("First build the release using scripts/release.py")
with tempfile.TemporaryDirectory() as tmp:
    app = Path(tmp) / "freeCode Test.app"
    macos = app / "Contents/MacOS"
    macos.mkdir(parents=True)
    binary = macos / "freecode-test"
    info = dict(CFBundleExecutable=binary.name, CFBundleIdentifier="local.freecode.test",
                CFBundleName="freeCode Test", CFBundlePackageType="APPL")
    (app / "Contents/Info.plist").write_bytes(plistlib.dumps(info))
    subprocess.run(["xcrun", "clang", "-fobjc-arc", "-framework", "WebKit", "-framework", "Cocoa",
                    root / "tests/webkit/main.m", "-o", binary], check=True)
    subprocess.run(["codesign", "--force", "--sign", "-", app], check=True)
    bank=json.loads((resources / "evidence/company-dataset.json").read_text())
    snapshots=bank["snapshots"] if bank.get("schemaVersion")==2 else [bank]
    slugs={slug for snapshot in snapshots for slug in snapshot["problems"]}
    bank_slug="two-sum" if "two-sum" in slugs else min(slugs)
    tests=[("panel.js", "daily-temperatures"), ("toggles.js", "daily-temperatures"),
           ("editor.js", "daily-temperatures"),
           ("catalog-match.js", "lru-cache"), ("dataset.js", None), ("libraries.js",None), ("bank.js",bank_slug)]
    for slug in ("merge-intervals", "insert-interval"):
        if slug in slugs and slug != bank_slug:
            tests.append(("bank.js",slug))
    if args.toggles_only: tests=[("toggles.js","daily-temperatures")]
    for test, slug in tests:
        if (args.editor_only and test != "editor.js") or (args.dataset_only and test not in ("dataset.js","libraries.js")):
            continue
        probe = root / "tests/webkit" / test
        script = probe.read_text()
        if test == "bank.js":
            example=json.loads(subprocess.check_output(["node",root / "scripts/bank-expectations.cjs",
                                                         resources / "evidence/company-dataset.json",slug],text=True))
            script=script.replace("FREECODE_BANK_CASE",json.dumps(example))
            slug=None  # Start in the private options view before navigating to the bank problem.
        if test == "editor.js":
            cases = []
            for family in ["cpp", "typed", "documented"]:
                cases += json.loads((root / "tests" / f"{family}-cases.json").read_text())
            if len({case["lang"] for case in cases}) != 19:
                raise ValueError("Expected browser cases for all 19 language modes")
            cases.append({"lang":"mysql","source":"\nSELE","label":"SELECT","line":"SELECT"})
            script = script.replace("FREECODE_BROWSER_CASES", json.dumps(cases))
        # A hidden document has no foreground visibility transition after React mounts.
        # Reuse the normal pageshow handler once the site's toolbar has appeared.
        prelude = """if (!document.getElementById('freecode-panel') && document.querySelector('nav'))
            window.dispatchEvent(new Event('pageshow'));
        """
        probe = Path(tmp) / test
        probe.write_text(prelude + script)
        target=f"https://leetcode.com/problems/{slug}/description/" if slug else "dataset-manager"
        subprocess.run([binary, resources, target, probe], check=True)
