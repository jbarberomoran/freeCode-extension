#!/usr/bin/env python3
"""Create a Chrome MV3 distribution from the shared freeCode Safari source.

Only Chrome's manifest and classic service-worker entry point are generated
here. Both browser packages use the code and assets in extension/.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "extension"
RELEASE = ROOT / ".build" / "chrome"


def fail(message: str) -> None:
    raise SystemExit(f"chrome-package: {message}")


def prepare_bank() -> None:
    subprocess.run([sys.executable, ROOT / "scripts/prepare-company-libraries.py"], check=True)


def chrome_manifest(source: dict) -> dict:
    result = {key: value for key, value in source.items() if key != "background"}
    result["background"] = {"service_worker": "service-worker.js", "type": "classic"}
    return result


def verify_tree(stage: Path, manifest: dict, worker_scripts: list[str]) -> None:
    required = {manifest["options_ui"]["page"], *manifest["icons"].values(), *worker_scripts,
                "service-worker.js", "evidence/company-dataset.json", "THIRD_PARTY_NOTICES.txt"}
    for entry in manifest["content_scripts"]:
        required.update(entry.get("js", []))
        required.update(entry.get("css", []))
    for entry in manifest["web_accessible_resources"]:
        required.update(entry["resources"])
    missing = sorted(path for path in required if not (stage / path).is_file())
    if missing:
        fail("missing required files: " + ", ".join(missing))
    if manifest.get("manifest_version") != 3:
        fail("source is not MV3")
    if manifest.get("background", {}).get("service_worker") != "service-worker.js":
        fail("Chrome service worker was not installed")


def write_resource_zip(source: Path, output: Path) -> None:
    """Package browser files with stable relative names, permissions and timestamps."""
    with zipfile.ZipFile(output, "x") as bundle:
        for item in sorted(source.rglob("*")):
            relative = item.relative_to(source)
            if any(part.startswith(".") for part in relative.parts):
                continue
            if item.is_symlink():
                raise ValueError(f"Unexpected link in browser resources: {relative}")
            if item.is_file():
                entry = zipfile.ZipInfo(relative.as_posix(), date_time=(1980, 1, 1, 0, 0, 0))
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                bundle.writestr(entry, item.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)


def create(version: str, destination: Path = RELEASE) -> tuple[Path, Path]:
    source_manifest_path = SOURCE / "manifest.json"
    if not source_manifest_path.is_file():
        fail(f"shared source not found: {SOURCE}")
    try:
        source_manifest = json.loads(source_manifest_path.read_text())
    except json.JSONDecodeError as error:
        fail(f"invalid shared manifest: {error}")
    if source_manifest.get("version") != version:
        fail(f"requested {version}, shared source is {source_manifest.get('version')!r}")
    destination.mkdir(parents=True, exist_ok=True)
    stage = destination / f"freeCode-Chrome-{version}"
    archive = destination / f"freeCode-Chrome-{version}.zip"
    if stage.exists() or archive.exists():
        fail(f"refusing to overwrite existing release: {stage if stage.exists() else archive}")
    shutil.copytree(SOURCE, stage, symlinks=True, ignore=shutil.ignore_patterns(".*"))
    if any(item.is_symlink() for item in stage.rglob("*")):
        fail("unexpected symbolic link in extension source")
    manifest = chrome_manifest(source_manifest)
    (stage / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    worker_scripts = source_manifest["background"]["scripts"]
    (stage / "service-worker.js").write_text(
        "/* Chrome MV3 entry point; generated during packaging. */\n"
        "importScripts(\n"
        + "  " + ", ".join(repr(script) for script in worker_scripts) + "\n"
        + ");\n"
    )
    verify_tree(stage, manifest, worker_scripts)
    write_resource_zip(stage, archive)
    with zipfile.ZipFile(archive) as bundle:
        if "manifest.json" not in bundle.namelist() or "service-worker.js" not in bundle.namelist():
            fail("archive validation failed")
    return stage, archive


if __name__ == "__main__":
    if len(sys.argv) != 2:
        fail("usage: chrome-package.py VERSION")
    prepare_bank()
    subprocess.run(["node", ROOT / "tests/public-bank/check.cjs"], check=True)
    directory, zip_path = create(sys.argv[1])
    print(directory)
    print(zip_path)
