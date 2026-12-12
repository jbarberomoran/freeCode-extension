"""Run packaged autocomplete providers with headless Chrome and a private, windowless macOS WebKit view."""
import argparse
import json
import mimetypes
import secrets
import subprocess
import tempfile
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("vs", type=Path, help="Local min/vs directory from the locked monaco-editor test package")
parser.add_argument("--dist", type=Path, help="Directory containing the matching browser ZIPs")
parser.add_argument("--extra-cases", type=Path, help="Additional local fixtures using the same case format")
args = parser.parse_args()
vs = args.vs.resolve()
if not (vs / "loader.js").is_file():
    parser.error("Missing Monaco AMD loader")
version = json.loads((root / "extension/manifest.json").read_text())["version"]
dist = args.dist or root / "dist" / version
cases = []
for family in ("cpp", "documented", "typed"):
    cases.extend(json.loads((root / "tests" / f"{family}-cases.json").read_text()))
if len({c["lang"] for c in cases}) != 19:
    raise ValueError("Expected fixtures for 19 modes")
if args.extra_cases:
    cases += json.loads(args.extra_cases.read_text())
assets = {}
for browser in ("Safari", "Chrome"):
    with ZipFile(dist / f"freeCode-{browser}-{version}.zip") as archive:
        manifest = json.loads(archive.read("manifest.json"))
        scripts = next(s["js"] for s in manifest["content_scripts"] if s.get("world") == "MAIN")
        assets[browser] = {script:archive.read(script) for script in scripts}

prefix = "/problems/" + secrets.token_urlsafe(16) + "/"
reports = {}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path.startswith("/vs/"):
            file = (vs / path[4:]).resolve()
            if file.is_relative_to(vs) and file.is_file():
                return self.reply(file.read_bytes(), mimetypes.guess_type(file)[0] or "application/octet-stream")
        for browser, files in assets.items():
            base = prefix + browser + "/"
            if path == base:
                return self.reply((root / "tests/browser-apps.html").read_bytes(), "text/html")
            if path == base + "inputs":
                return self.reply(json.dumps(dict(cases=cases, scripts=list(files))).encode(), "application/json")
            if path.startswith(base + "assets/") and (key := path[len(base+"assets/"):]) in files:
                return self.reply(files[key], "text/javascript")
        self.send_error(404)

    def do_POST(self):
        for browser in assets:
            if self.path == prefix + browser + "/result":
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size < 64000:
                    return self.send_error(400)
                reports[browser] = json.loads(self.rfile.read(size))
                return self.reply(b"ok", "text/plain")
        self.send_error(404)

    def reply(self, data, mime):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


with tempfile.TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
    runner = Path(tmp) / "webkit-test"
    subprocess.run(["xcrun","clang","-fobjc-arc","-framework","WebKit","-framework","Cocoa",
                    root / "tests/webkit/main.m","-o",runner],check=True)
    chrome = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    server.timeout = .4
    for browser in assets:
        url = f"http://127.0.0.1:{server.server_port}{prefix}{browser}/"
        command = [runner,"--local",url] if browser=="Safari" else [
            chrome,"--headless=new","--user-data-dir="+str(Path(tmp)/"chrome-profile"),
            "--no-first-run","--no-default-browser-check",url]
        with subprocess.Popen(command,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as process:
            try:
                deadline = time.monotonic()+70
                while browser not in reports and time.monotonic()<deadline and process.poll() is None:
                    server.handle_request()
            finally:
                process.terminate()
                try:
                    process.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    process.kill()
        print(browser, json.dumps(reports.get(browser, {"error":"No response"})), flush=True)
if len(reports)!=2 or any(r.get("error") or len(r["results"])!=len(cases) or
                          not all(row["ok"] for row in r["results"]) for r in reports.values()):
    raise SystemExit(1)
