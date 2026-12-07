"""Archive an existing release as a new version directory, leaving earlier releases intact."""
import argparse
import filecmp
import hashlib
import json
import os
import platform
import plistlib
import shutil
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_PAYLOAD = ("evidence/company-dataset.json", "THIRD_PARTY_NOTICES.txt")

def _sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()

def _check_public_payload(extension, safari, chrome):
    for name in PUBLIC_PAYLOAD:
        source = extension / name
        if not source.is_file():
            raise ValueError(f"Required public release notice/data is missing: {source}")
        expected = source.read_bytes()
        for label, bundle in (("Safari", safari), ("Chrome", chrome)):
            if bundle is None:
                continue
            try:
                actual = bundle.read(name)
            except KeyError as error:
                raise ValueError(f"{label} archive is missing required public payload: {name}") from error
            if actual != expected:
                raise ValueError(f"{label} archive differs from reviewed source: {name}")

def _safe_app_zip(app, destination):
    subprocess.run(["ditto", "-c", "-k", "--keepParent", "--norsrc", str(app), str(destination)], check=True)
    with ZipFile(destination) as bundle:
        unwanted = [name for name in bundle.namelist() if name.startswith("__MACOSX/") or "/._" in name or name.startswith("._")]
        if bundle.testzip() or "freeCode.app/Contents/Info.plist" not in bundle.namelist() or unwanted:
            raise ValueError("Invalid macOS app archive")

def _write_integrity_files(folder, version, distribution):
    assets = sorted(path for path in folder.iterdir() if path.is_file() and path.name not in {"SHA256SUMS", "provenance.json"})
    (folder / "SHA256SUMS").write_text("".join(f"{_sha256(asset)}  {asset.name}\n" for asset in assets), encoding="utf-8")
    try:
        commit = subprocess.check_output(["git", "-C", ROOT, "rev-parse", "HEAD"], text=True).strip()
    except subprocess.CalledProcessError:
        commit = os.environ.get("GITHUB_SHA", "unknown")
    (folder / "provenance.json").write_text(json.dumps({"schema": 1, "product": "freeCode", "toolchain": {
        "xcode": subprocess.check_output(["xcodebuild", "-version"], text=True).strip(),
        "node": subprocess.check_output(["node", "--version"], text=True).strip(),
        "python": platform.python_version(), "macOS": platform.mac_ver()[0],
    }, "version": version, "distribution": distribution, "notarized": distribution == "production-notarized", "sourceCommit": commit, "createdAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat(), "assets": [{"name": asset.name, "sha256": _sha256(asset)} for asset in assets]}, indent=2, sort_keys=True) + "\n", encoding="utf-8")

def archive(zip_path, app_path, destination, chrome_zip=None, *, extension=ROOT / "extension", distribution="developer-unnotarized"):
    with ZipFile(zip_path) as release:
        safari_manifest = json.loads(release.read("manifest.json"))
        version = safari_manifest["version"]
        if not all(part.isdigit() for part in version.split(".")):
            raise ValueError("Invalid version")
        if release.testzip() is not None:
            raise ValueError("Damaged ZIP")
        resources = app_path / "Contents/PlugIns/freeCode Extension.appex/Contents/Resources"
        app_version = plistlib.loads((app_path / "Contents/Info.plist").read_bytes())["CFBundleShortVersionString"]
        if tuple(map(int, (app_version+".0").split(".")))[:3] != tuple(map(int, version.split("."))):
            raise ValueError("The ZIP and app have different versions")
        for name in release.namelist():
            if not name.endswith("/") and release.read(name) != (resources / name).read_bytes():
                raise ValueError(f"App differs from archive: {name}")
        if chrome_zip is None and tuple(map(int, version.split("."))) >= (1, 7, 0):
            raise ValueError("A paired Chrome ZIP is required for this release")
        if chrome_zip is not None:
            with ZipFile(chrome_zip) as chrome:
                manifest = json.loads(chrome.read("manifest.json"))
                worker = manifest.get("background", {}).get("service_worker")
                if manifest["version"] != version or worker not in chrome.namelist() or chrome.testzip():
                    raise ValueError("Invalid Chrome release or mismatched version")
                chrome_scripts = manifest.get("content_scripts", [])
                for entry in chrome_scripts:
                    if entry.get("world", "ISOLATED") == "ISOLATED":
                        entry["js"] = [name for name in entry.get("js", []) if name != "chrome-compat.js"]
                if chrome_scripts != safari_manifest.get("content_scripts"):
                    raise ValueError("Chrome and Safari must load the same editor and panel scripts")
                for name in release.namelist():
                    if name != "manifest.json" and not name.endswith("/") and release.read(name) != chrome.read(name):
                        raise ValueError(f"Chrome and Safari differ for shared file: {name}")
                _check_public_payload(extension, release, chrome)
        else:
            _check_public_payload(extension, release, None)
    subprocess.run(["codesign","--verify","--strict","--deep",str(app_path)],check=True)
    folder = destination / version
    filename = f"freeCode-Safari-{version}.zip"
    if folder.exists():
        raise FileExistsError(f"{folder} already exists. Use a new release number.")
    destination.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination,prefix=".freecode-") as tmp:
        staged = Path(tmp) / version
        staged.mkdir()
        shutil.copy2(zip_path, staged / filename)
        subprocess.run(["ditto",str(app_path),str(staged/"freeCode.app")],check=True)
        subprocess.run(["codesign","--verify","--strict","--deep",str(staged/"freeCode.app")],check=True)
        if not filecmp.cmp(zip_path, staged / filename, shallow=False):
            raise ValueError("ZIP copy differs")
        if chrome_zip is not None:
            chrome_copy = staged / f"freeCode-Chrome-{version}.zip"
            shutil.copy2(chrome_zip, chrome_copy)
            if not filecmp.cmp(chrome_zip, chrome_copy, shallow=False):
                raise ValueError("Chrome ZIP copy differs")
        mac_zip = staged / f"freeCode-macOS-{version}.zip"
        _safe_app_zip(staged / "freeCode.app", mac_zip)
        _write_integrity_files(staged, version, distribution)
        staged.rename(folder)
    return folder / filename

if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ("zip_path","app_path","destination"):
        parser.add_argument(arg,type=Path)
    parser.add_argument("--chrome-zip",type=Path)
    parser.add_argument("--extension",type=Path,default=ROOT / "extension")
    parser.add_argument("--distribution",default="developer-unnotarized")
    args=parser.parse_args()
    print(archive(args.zip_path,args.app_path,args.destination,args.chrome_zip,extension=args.extension,distribution=args.distribution))
