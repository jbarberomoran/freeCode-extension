const { execFileSync } = require("node:child_process");
const { readdirSync } = require("node:fs");
const path = require("node:path");
const tests = path.resolve(__dirname, "../tests");
for (const file of readdirSync(tests).filter(name => name.endsWith(".cjs") && name !== "chrome-worker.cjs").sort()) {
  execFileSync(process.execPath, [path.join(tests, file)], { stdio: "inherit" });
}
