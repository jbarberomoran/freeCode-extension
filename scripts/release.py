"""Build and archive matching freeCode extensions on macOS."""
import argparse
import filecmp
import json
import os
import plistlib
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

from archive import archive
from chrome import create, write_resource_zip

ROOT = Path(__file__).resolve().parents[1]

def _production_identity(identity, team_id, notary_profile):
    identity = identity or os.environ.get("FREECODE_CODESIGN_IDENTITY")
    team_id = team_id or os.environ.get("FREECODE_DEVELOPMENT_TEAM")
    notary_profile = notary_profile or os.environ.get("FREECODE_NOTARY_PROFILE")
    missing = [name for name, value in (("FREECODE_CODESIGN_IDENTITY", identity), ("FREECODE_DEVELOPMENT_TEAM", team_id), ("FREECODE_NOTARY_PROFILE", notary_profile)) if not value]
    if missing:
        raise ValueError("Production builds require " + ", ".join(missing))
    return identity, team_id, notary_profile

def _notarize(app, profile):
    with tempfile.TemporaryDirectory() as temporary:
        upload = Path(temporary) / "freeCode-notarization.zip"
        subprocess.run(["ditto", "-c", "-k", "--keepParent", "--norsrc", str(app), str(upload)], check=True)
        subprocess.run(["xcrun", "notarytool", "submit", str(upload), "--keychain-profile", profile, "--wait"], check=True)
    subprocess.run(["xcrun", "stapler", "staple", str(app)], check=True)

def _check_production_app(app, expected_team):
    targets = [app, app / "Contents/PlugIns/freeCode Extension.appex"]
    for target in targets:
        details = subprocess.run(["codesign", "-dvvv", str(target)], text=True, capture_output=True, check=True).stderr
        lines = details.splitlines()
        if not (any(line.startswith("Authority=Developer ID Application: ") for line in lines)
                and f"TeamIdentifier={expected_team}" in lines
                and any(line.startswith("Timestamp=") for line in lines)
                and "(runtime)" in details):
            raise ValueError(f"{target.name} is not Developer ID signed with a hardened runtime and timestamp")
        entitlements = subprocess.run(["codesign", "-d", "--entitlements", ":-", str(target)], capture_output=True, check=True).stdout
        parsed = plistlib.loads(entitlements) if entitlements.strip() else {}
        if parsed.get("get-task-allow") is True or parsed.get("com.apple.security.app-sandbox") is not True:
            raise ValueError(f"{target.name} is missing sandboxing or includes get-task-allow")
    subprocess.run(["codesign", "--verify", "--deep", "--strict", "--verbose=4", str(app)], check=True)
    subprocess.run(["spctl", "--assess", "--type", "execute", "--verbose=4", str(app)], check=True)
    subprocess.run(["xcrun", "stapler", "validate", str(app)], check=True)

def _check_packaged_production_zip(release, version, team_id):
    archive = release / f"freeCode-macOS-{version}.zip"
    with tempfile.TemporaryDirectory() as temporary:
        subprocess.run(["ditto", "-x", "-k", str(archive), temporary], check=True)
        _check_production_app(Path(temporary) / "freeCode.app", team_id)


def copy_release(source, destination):
    """Copy a complete release atomically, refusing to replace existing versions."""
    target = destination / source.name
    if target.exists():
        raise FileExistsError(f"A release already exists at {target}")
    destination.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination) as tmp:
        staged = Path(tmp) / source.name
        subprocess.run(["ditto", source, staged], check=True)
        for file in source.glob("*.zip"):
            if not filecmp.cmp(file, staged / file.name, shallow=False):
                raise ValueError(f"Copy differs from source: {file.name}")
        subprocess.run(["codesign", "--verify", "--deep", "--strict", staged / "freeCode.app"], check=True)
        staged.rename(target)
    return target


def build(*, production=False, signing_identity=None, team_id=None, notary_profile=None):
    extension = ROOT / "extension"
    manifest = json.loads((extension / "manifest.json").read_text())
    version = manifest["version"]
    output = (ROOT / "dist" if production else ROOT / "dist-dev") / version
    if output.exists():
        raise FileExistsError(f"Release {version} already exists at {output}")
    if production:
        signing_identity, team_id, notary_profile = _production_identity(signing_identity, team_id, notary_profile)
    build_dir = ROOT / ".build"
    build_dir.mkdir(exist_ok=True)
    subprocess.run(["node", ROOT / "scripts/test.cjs"], check=True)
    subprocess.run(["node", ROOT / "tests/public-bank/check.cjs"], check=True)
    for script in extension.rglob("*.js"):
        subprocess.run(["node", "--check", script], check=True)
    with tempfile.TemporaryDirectory(dir=build_dir) as temp:
        stage = Path(temp)
        unpacked, chrome_zip = create(version, stage)
        subprocess.run(["node", ROOT / "tests/chrome-worker.cjs", unpacked], check=True)
        derived = stage / "safari"
        xcode = ["xcodebuild", "-project", ROOT / "safari/freeCode/freeCode.xcodeproj",
                 "-scheme", "freeCode", "-configuration", "Release", "-destination", "generic/platform=macOS",
                 "-derivedDataPath", derived, "ARCHS=arm64 x86_64", "ONLY_ACTIVE_ARCH=NO",
                 "DEPLOYMENT_POSTPROCESSING=YES", "STRIP_INSTALLED_PRODUCT=YES"]
        if production:
            xcode.extend([f"CODE_SIGN_IDENTITY={signing_identity}", f"DEVELOPMENT_TEAM={team_id}"])
        else:
            xcode.append("CODE_SIGN_IDENTITY=-")
        xcode.append("build")
        subprocess.run(xcode, check=True)
        safari_zip = stage / f"freeCode-Safari-{version}.zip"
        write_resource_zip(extension, safari_zip)
        app = derived / "Build/Products/Release/freeCode.app"
        if production:
            _notarize(app, notary_profile)
            _check_production_app(app, team_id)
        archive(safari_zip, app, output.parent, chrome_zip, extension=extension,
                distribution="production-notarized" if production else "developer-unnotarized")
        if production:
            _check_packaged_production_zip(output, version, team_id)
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--desktop", action="store_true", help="Also archive the release in ~/Desktop/freeCode")
    parser.add_argument("--production", action="store_true", help="Require Developer ID signing and Apple notarization")
    parser.add_argument("--signing-identity", help="Developer ID Application identity (or FREECODE_CODESIGN_IDENTITY)")
    parser.add_argument("--team-id", help="Apple Developer Team ID (or FREECODE_DEVELOPMENT_TEAM)")
    parser.add_argument("--notary-profile", help="notarytool keychain profile (or FREECODE_NOTARY_PROFILE)")
    args = parser.parse_args()
    release = build(production=args.production, signing_identity=args.signing_identity, team_id=args.team_id, notary_profile=args.notary_profile)
    print(release)
    if args.desktop:
        print(copy_release(release, Path.home() / "Desktop/freeCode"))
