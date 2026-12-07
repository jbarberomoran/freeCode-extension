"""Stage the three reviewed browser artifacts as a GitHub release draft."""
import argparse
import json
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('release', type=Path)
parser.add_argument('--repo', required=True, help='owner/repository')
args = parser.parse_args()
folder = args.release.resolve()
version = json.loads((folder/'provenance.json').read_bytes())['version']
tag = 'v' + version
subprocess.run(['python3', Path(__file__).with_name('verify-public-release.py'), folder, '--ref', tag], check=True)
assets = [folder/f'freeCode-{kind}-{version}.zip' for kind in ('Chrome','Safari','macOS')]
subprocess.run(['gh','release','create',tag,*assets,folder/'SHA256SUMS',folder/'provenance.json',
                '--repo',args.repo,'--draft','--verify-tag','--title',f'freeCode {tag} (developer)'],check=True)
