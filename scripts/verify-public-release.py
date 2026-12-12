"""Verify the extension bytes in all three uploadable assets against a Git revision."""
import argparse
import hashlib
import io
import json
import plistlib
import stat
import subprocess
import tarfile
import tempfile
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

import chrome

ROOT = Path(__file__).resolve().parents[1]
BANK = 'evidence/company-dataset.json'
HOST = 'freeCode.app/Contents/'
EXTENSION = HOST + 'PlugIns/freeCode Extension.appex/Contents/'

# These are the only native support files made by this host and its extension.
HOST_FILES = {
    'Info.plist', 'PkgInfo', '_CodeSignature/CodeResources', 'MacOS/freeCode',
    'Resources/Icon.png', 'Resources/AppIcon.icns', 'Resources/Assets.car',
    'Resources/Base.lproj/Main.html', 'Resources/Script.js', 'Resources/Style.css',
    'Resources/Base.lproj/Main.storyboardc/MainMenu.nib',
    'Resources/Base.lproj/Main.storyboardc/XfG-lQ-9wD-view-m2S-Jp-Qdl.nib',
    'Resources/Base.lproj/Main.storyboardc/NSWindowController-B8D-0N-5wS.nib',
    'Resources/Base.lproj/Main.storyboardc/Info.plist',
}
EXTENSION_FILES = {'Info.plist', '_CodeSignature/CodeResources', 'MacOS/freeCode Extension'}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def files_in(bundle):
    names = bundle.namelist()
    require(len(names) == len(set(names)), 'Archive has duplicate members')
    for entry in bundle.infolist():
        name = PurePosixPath(entry.filename)
        require(not name.is_absolute() and '..' not in name.parts and
                not any(p.startswith('.') or p == '__MACOSX' for p in name.parts) and
                not stat.S_ISLNK(entry.external_attr >> 16), 'Unexpected archive entry: ' + entry.filename)
    return {name for name in names if not name.endswith('/')}


def match_bytes(bundle, expected, prefix=''):
    actual = {name[len(prefix):] for name in files_in(bundle) if name.startswith(prefix)}
    require(actual == set(expected), 'Unexpected file inventory: ' + str(actual ^ set(expected)))
    for name, content in expected.items():
        require(bundle.read(prefix + name) == content, 'Changed public resource: ' + name)


def verify(folder, ref):
    commit = subprocess.check_output(['git', '-C', ROOT, 'rev-parse', '--verify', ref + '^{commit}'], text=True).strip()
    tree = subprocess.check_output(['git', '-C', ROOT, 'archive', commit, 'extension', 'scripts/chrome.py',
                                    'datasets/company-bank.sha256', 'datasets/trueinterview-bank.json'])
    with tarfile.open(fileobj=io.BytesIO(tree)) as source:
        require(source.extractfile('scripts/chrome.py').read() == (ROOT / 'scripts/chrome.py').read_bytes(),
                'Run the Chrome builder from the revision under review')
        bank_digest = source.extractfile('datasets/company-bank.sha256').read().decode().strip()
        live = json.loads(source.extractfile('datasets/trueinterview-bank.json').read())
        shared = {m.name[len('extension/'):]: source.extractfile(m).read() for m in source.getmembers()
                  if m.isfile() and m.name.startswith('extension/')}
    version = json.loads(shared['manifest.json'])['version']
    require(BANK not in shared, 'The generated bank must be separate from the public source tree')
    registry = json.loads(shared['evidence/upstreams.json'])
    sources = ['https://github.com/' + item['repository'] + '/tree/' + item['reviewed'] for item in registry]
    for token in ('© TrueInterview', 'https://creativecommons.org/licenses/by/4.0/', live['source']['url'], *sources):
        require(token in shared['THIRD_PARTY_NOTICES.txt'].decode(), 'Incomplete attribution: ' + token)
    names = {kind: 'freeCode-' + kind + '-' + version + '.zip' for kind in ('Chrome','Safari','macOS')}
    require({p.name for p in folder.glob('*.zip')} == set(names.values()), 'Expected exactly three browser ZIPs')
    hashes = {name: hashlib.sha256((folder / name).read_bytes()).hexdigest() for name in names.values()}
    provenance = json.loads((folder/'provenance.json').read_bytes())
    require(provenance.get('distribution') in ('developer-unnotarized','production-notarized'),
            'Personal or unrecognized distributions cannot be submitted as public releases')
    require(provenance['sourceCommit'] == commit and provenance['version'] == version, 'Wrong release revision or version')
    require(sorted((a['name'], a['sha256']) for a in provenance['assets']) == sorted(hashes.items()), 'Incorrect provenance checksums')
    require(sorted((folder/'SHA256SUMS').read_text().splitlines()) == sorted(value+'  '+name for name,value in hashes.items()), 'Incorrect SHA256SUMS')
    # Authenticate the generated resource against the Git pin. Do not trust a local build cache.
    with ZipFile(folder/names['Safari']) as bundle:
        require(bundle.getinfo(BANK).file_size <= 20 * 1024 * 1024, 'Unexpected public bank size')
        bank = bundle.read(BANK)
    require(hashlib.sha256(bank).hexdigest() == bank_digest, 'Public bank differs from the reviewed snapshot')
    document = json.loads(bank)
    snapshots = document.get('snapshots', [])
    require(document.get('schemaVersion') == 2 and len(snapshots) == 4 and
            [entry['source']['url'] for entry in snapshots if entry.get('bundledOnly')] == sources and
            [entry for entry in snapshots if not entry.get('bundledOnly')] == [live], 'Wrong public sources')
    shared[BANK] = bank
    with tempfile.TemporaryDirectory() as tmp:
        # Rebuild the Chrome adapter from the tagged public bytes in an empty directory.
        chrome.SOURCE = Path(tmp)/'source'
        for name, data in shared.items():
            target = chrome.SOURCE/name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        stage, _ = chrome.create(version, Path(tmp)/'package')
        chrome_files = {p.relative_to(stage).as_posix():p.read_bytes() for p in stage.rglob('*') if p.is_file()}
    with ZipFile(folder/names['Chrome']) as bundle:
        match_bytes(bundle,chrome_files)
    with ZipFile(folder/names['Safari']) as bundle:
        match_bytes(bundle,shared)
    with ZipFile(folder/names['macOS']) as bundle:
        match_bytes(bundle,shared,EXTENSION+'Resources/')
        native_files = {name for name in files_in(bundle) if not name.startswith(EXTENSION + 'Resources/')}
        allowed = {HOST + name for name in HOST_FILES} | {EXTENSION + name for name in EXTENSION_FILES}
        if provenance['distribution'] == 'production-notarized':
            allowed.update(base + name for base in (HOST, EXTENSION) for name in ('CodeResources', 'embedded.provisionprofile'))
        require(not (native_files - allowed), 'Unexpected native files: ' + str(native_files - allowed))
        builds = set()
        for base, identifier in ((HOST, 'com.interviewdesk.practice'),(EXTENSION, 'com.interviewdesk.practice.Extension')):
            info = plistlib.loads(bundle.read(base+'Info.plist'))
            require(info['CFBundleIdentifier'] == identifier and info['CFBundleShortVersionString'] == version, 'Wrong native bundle')
            builds.add(info['CFBundleVersion'])
        require(len(builds) == 1, 'The Safari app and extension must share a build number')
    print('Verified exact public browser resources, packaged attribution, native versions and all ZIP digests at '+commit)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('release',type=Path)
    parser.add_argument('--ref', required=True)
    args = parser.parse_args()
    verify(args.release,args.ref)
