/* Read data, never code. File imports and scheduled checks have separate entry points. */
(() => {
  "use strict";
  const api = globalThis.browser || globalThis.chrome;
  const format = globalThis.FreeCodeDatasetFormat;
  const TRUE_INTERVIEW = "kevin-2023-code/Tech-Interview-Questions";
  const MAX_COMPRESSED = 32 * 1024 * 1024,
    MAX_EXPANDED = 128 * 1024 * 1024,
    MAX_MEMBERS = 20000,
    MAX_CSV = 12 * 1024 * 1024,
    MAX_ROWS = 250000,
    SHA = /^[a-f0-9]{40}$/;
  let registry;
  async function libraries() {
    if (!registry) {
      const response = await fetch(api.runtime.getURL("evidence/upstreams.json"), {credentials:"omit"});
      if (!response.ok) fail("company source registry unavailable");
      registry = await response.json();
    }
    return registry;
  }
  const windows = [
    [/^(?:\d+\.\s*)?(?:thirty|30)[ -]?days?\.csv$/i, "30d"],
    [/^(?:\d+\.\s*)?(?:three|3)[ -]?months?\.csv$/i, "90d"],
    [/^(?:\d+\.\s*)?(?:six|6)[ -]?months?\.csv$/i, "180d"],
    [
      /^(?:\d+\.\s*)?(?:more[ -]?than[ -]?six|older[ -]?than[ -]?180)[ -]?(?:months?|days?)\.csv$/i,
      "olderThan180d",
    ],
    [/^(?:\d+\.\s*)?(?:one|twelve|12)[ -]?months?\.csv$/i, "365d"],
    [/^(?:\d+\.\s*)?(?:all(?:[ -]?time)?)\.csv$/i, "all"],
  ];
  const reserved = new Set(["__proto__", "prototype", "constructor"]);
  const fail = (message) => {
    throw new Error("Upstream refresh: " + message);
  };
  const clean = (value) => (typeof value === "string" ? value.trim() : "");
  const normalTitle = (value) =>
    clean(value)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const normalHeader = (value) =>
    clean(value).toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ");
  async function sourceOf(snapshot) {
    const valid = format.validate(snapshot);
    const url = new URL(valid.source.url);
    const parts = url.pathname.split("/").filter(Boolean),
      repository = parts.slice(0, 2).join("/");
    if (
      !SHA.test(parts[3] || "") ||
      url.href !== "https://github.com/" + repository + "/tree/" + parts[3]
    )
      fail("source is not allowlisted");
    const unit = repository === TRUE_INTERVIEW ? "unreported"
      : (await libraries()).find(item => item.repository === repository)?.unit;
    if (!unit) fail("source is not allowlisted");
    return {
      snapshot: { schemaVersion: 1, ...valid },
      original: snapshot,
      repository,
      unit,
    };
  }
  function exactSha(value) {
    const sha = typeof value === "string" ? value : value?.sha;
    if (!SHA.test(sha || "")) fail("revision must be an exact lowercase 40-character SHA");
    return sha;
  }
  async function request(url, accept = "application/vnd.github+json") {
    const response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(25_000),
      headers: { Accept: accept },
    });
    if (!response.ok) fail("HTTP " + response.status);
    return response;
  }
  async function head(snapshot) {
    const { repository } = await sourceOf(snapshot);
    const latest = await githubJson(
      "https://api.github.com/repos/" + repository + "/commits?per_page=1",
      256 * 1024,
    );
    return { repository, sha: exactSha(latest[0]?.sha) };
  }
  async function boundedBytes(response, limit) {
    const length = Number(response.headers.get("content-length"));
    if (Number.isFinite(length) && length > limit) fail("response exceeds size limit");
    const reader = response.body?.getReader();
    if (!reader) fail("response stream unavailable");
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        fail("response exceeds size limit");
      }
      chunks.push(value);
    }
    const output = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return output;
  }
  async function archiveBytes(response, limit) {
    const compressed = await boundedBytes(response, Math.min(limit,MAX_COMPRESSED));
    if (compressed[0] !== 31 || compressed[1] !== 139) return compressed;
    if (typeof DecompressionStream !== "function") fail("gzip decompression unavailable");
    return boundedBytes(
      new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"))),
      limit,
    );
  }
  async function sha256(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest),byte => byte.toString(16).padStart(2,"0")).join("");
  }
  async function localArchive(file, sources) {
    // Match the complete, decompressed GitHub archive before reading any CSV.
    // The filename and archive headers are not evidence of origin.
    const bytes = await archiveBytes(new Response(file), 16 * 1024 * 1024);
    const checksum = await sha256(bytes);
    const entry = (sources || await libraries()).find(item => item.tarSha256 === checksum);
    if (!entry) throw new Error("This file does not match a reviewed archive. Check its revision or import a JSON snapshot.");
    return {
      schemaVersion:1,
      source:{
        name:entry.repository,
        url:"https://github.com/" + entry.repository + "/tree/" + entry.reviewed,
        origin:entry.origin, updated:entry.date, frequencyUnit:entry.unit,
        license:"See THIRD_PARTY_NOTICES.txt for source terms.",
      },
      problems:historical(tarFiles(bytes),entry.unit),
    };
  }
  function tarFiles(bytes) {
    const decoder = new TextDecoder("utf-8", { fatal: true }),
      files = [];
    let offset = 0,
      members = 0;
    while (offset + 512 <= bytes.length) {
      const block = bytes.subarray(offset, offset + 512);
      offset += 512;
      if (block.every((byte) => byte === 0)) return files;
      if (++members > MAX_MEMBERS) fail("too many archive members");
      const field = (start, size) =>
        decoder.decode(block.subarray(start, start + size)).replace(/\0.*$/, "");
      const size = Number.parseInt(field(124, 12).trim() || "0", 8),
        type = field(156, 1),
        prefix = field(345, 155),
        name = field(0, 100),
        path = (prefix ? prefix + "/" : "") + name;
      if (
        !Number.isSafeInteger(size) ||
        size < 0 ||
        offset + size > bytes.length ||
        path.includes("\\") ||
        path.split("/").includes("..")
      )
        fail("unsafe archive member");
      if ((type === "" || type === "0") && /\.csv$/i.test(path)) {
        if (size > MAX_CSV) fail("CSV exceeds size limit");
        files.push({ path, text: decoder.decode(bytes.subarray(offset, offset + size)) });
      }
      offset += Math.ceil(size / 512) * 512;
    }
    fail("incomplete data archive");
  }
  function parseCsv(input) {
    const rows = [];
    let row = [],
      field = "",
      quoted = false;
    const push = () => {
      row.push(field);
      field = "";
    };
    for (let index = 0; index < input.length; index++) {
      const char = input[index];
      if (quoted) {
        if (char === '"' && input[index + 1] === '"') {
          field += '"';
          index++;
        } else if (char === '"') quoted = false;
        else field += char;
      } else if (char === '"') {
        if (field) fail("malformed CSV quote");
        quoted = true;
      } else if (char === ",") push();
      else if (char === "\n") {
        push();
        rows.push(row);
        row = [];
        if (rows.length > MAX_ROWS) fail("too many CSV rows");
      } else if (char !== "\r") field += char;
    }
    if (quoted) fail("unterminated CSV quote");
    if (field || row.length) {
      push();
      rows.push(row);
    }
    return rows;
  }
  function windowFor(path) {
    return windows.find(([rule]) => rule.test(path.split("/").pop()))?.[1] || null;
  }
  function companyFor(path) {
    const company = clean(path.split("/").at(-2));
    return company &&
      company.length <= 160 &&
      !reserved.has(company) &&
      !/[\0-\x1f\x7f]/.test(company)
      ? company
      : null;
  }
  function column(headers, names) {
    const found = [...headers.entries()]
      .filter(([name]) => names.has(name))
      .map(([, index]) => index);
    return found.length === 1 ? found[0] : null;
  }
  function slugFromUrl(value) {
    const url = new URL(clean(value)),
      match = url.pathname
        .toLowerCase()
        .match(/^\/problems\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/description)?\/?$/);
    if (
      !match ||
      !["leetcode.com", "www.leetcode.com"].includes(url.hostname) ||
      url.search ||
      url.hash
    )
      fail("invalid LeetCode URL");
    return match[1];
  }
  function frequency(value, unit) {
    const raw = clean(value);
    if (!raw || /^(?:-|n\/?a|null|none)$/i.test(raw)) return null;
    const number = Number(raw.replace(/%$/, "").replace(/,/g, ""));
    if (
      !Number.isFinite(number) ||
      number < 0 ||
      number > 1e9 ||
      (unit === "percent" && number > 100)
    )
      fail("invalid frequency");
    return number;
  }
  function historical(files, unit) {
    const problems = Object.create(null),
      slugHeaders = new Set(["slug", "problem slug"]),
      urlHeaders = new Set(["url", "link", "leetcode url", "problem url"]),
      frequencyHeaders = new Set([
        "frequency",
        "frequency %",
        "frequency score",
        "percent",
        "count",
        "score",
      ]);
    for (const file of files) {
      const window = windowFor(file.path),
        company = companyFor(file.path);
      if (!window || !company) continue;
      const rows = parseCsv(file.text.replace(/^\uFEFF/, ""));
      if (rows.length < 2) continue;
      const headers = new Map(rows[0].map((item, index) => [normalHeader(item), index])),
        slug = column(headers, slugHeaders),
        url = column(headers, urlHeaders),
        amount = column(headers, frequencyHeaders);
      if (slug === null && url === null) fail("missing problem identifier column");
      if (amount === null) fail("frequency column missing");
      for (const values of rows.slice(1)) {
        if (values.length !== rows[0].length) fail("inconsistent CSV row");
        const explicit = slug === null ? null : clean(values[slug]).toLowerCase(),
          linked = url === null ? null : slugFromUrl(values[url]),
          id = explicit || linked;
        if (explicit && linked && explicit !== linked) fail("conflicting problem IDs");
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id || "") || reserved.has(id))
          fail("invalid problem slug");
        const target = ((problems[id] ||= Object.create(null))[company] ||= Object.create(null)),
          value = frequency(values[amount], unit);
        if (Object.hasOwn(target, window) && target[window] !== value)
          fail("conflicting duplicate CSV row");
        target[window] = value;
      }
    }
    return problems;
  }
  function reportWindow(value, updated) {
    const raw = clean(value);
    if (!raw) return null;
    const date = /^\d{4}-\d{2}$/.test(raw) ? raw + "-01" : raw;
    if (!format.validDate(date)) fail("invalid reported date");
    const age = (Date.parse(updated) - Date.parse(date)) / 86400000;
    return format.windowForAge(age);
  }
  async function trueInterview(sha, updated) {
    const base = "https://api.github.com/repos/" + TRUE_INTERVIEW + "/contents/";
    const license = await request(
      base + "LICENSE-CONTENT.md?ref=" + sha,
      "application/vnd.github.raw+json",
    );
    const checksum = await sha256(await boundedBytes(license, 128 * 1024));
    if (checksum !== "dd8925f1d8c1ba45448b80dfc30aa87dd5a1ef859bf8a9eec3a53b6a6e4f7344")
      fail("The upstream content license has changed; retaining the reviewed bank.");
    const source = await request(
        base + "data/questions.csv?ref=" + sha,
        "application/vnd.github.raw+json",
      ),
      bytes = await boundedBytes(source, MAX_CSV),
      rows = parseCsv(new TextDecoder().decode(bytes).replace(/^\uFEFF/, ""));
    const url = api.runtime.getURL("evidence/trueinterview-map.json");
    const response = await fetch(url, { credentials: "omit" });
    if (!response.ok) fail("TrueInterview map unavailable");
    const map = await response.json();
    if (!map || Array.isArray(map) || typeof map !== "object") fail("invalid TrueInterview map");
    const headers = new Map(rows[0].map((item, index) => [normalHeader(item), index]));
    for (const required of ["title", "format", "companies", "reported"])
      if (!headers.has(required)) fail("TrueInterview CSV lacks " + required);
    const problems = Object.create(null);
    for (const values of rows.slice(1)) {
      if (values.length !== rows[0].length) fail("inconsistent TrueInterview row");
      if (clean(values[headers.get("format")]) !== "algorithm") continue;
      const slug = map[normalTitle(values[headers.get("title")])];
      if (typeof slug !== "string") continue;
      const companies = clean(values[headers.get("companies")])
          .split(";")
          .map(clean)
          .filter(Boolean),
        window =
          companies.length === 1 ? reportWindow(values[headers.get("reported")], updated) : null;
      for (const company of companies) {
        if (company.length > 160 || reserved.has(company) || /[\0-\x1f\x7f]/.test(company))
          fail("invalid TrueInterview company");
        const entry = ((problems[slug] ||= Object.create(null))[company] ||= { all: null });
        if (window) entry[window] = null;
      }
    }
    return problems;
  }
  async function githubJson(url, limit) {
    const bytes = await boundedBytes(await request(url), limit);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  async function changedFiles(repository, sha, current) {
    const previous = exactSha(current.url.split("/").pop());
    if (previous === sha) return null;
    const uri =
      "https://api.github.com/repos/" +
      repository +
      "/compare/" +
      previous +
      "..." +
      sha +
      "?per_page=1";
    const comparison = await githubJson(uri, 24 * 1024 * 1024);
    // GitHub lists up to 300 changed files. A divergent history or a truncated
    // list must take the full refresh path.
    if (comparison.status !== "ahead" || !Array.isArray(comparison.files)) return null;
    return comparison.files;
  }
  async function dataDate(repository, sha, current, changes, files) {
    if (current.url.endsWith("/" + sha)) return current.updated;
    const apiRoot = "https://api.github.com/repos/" + repository;
    const pathChanged = changes?.find(
      (entry) => entry.status !== "removed" && windowFor(entry.filename),
    );
    // When the compare view is truncated, a real CSV path still provides a
    // conservative lower bound. Never use the unchecked repository HEAD date.
    const fallbackPath = files
      ?.find((entry) => windowFor(entry.path))
      ?.path.split("/")
      .slice(1)
      .join("/");
    const file =
      repository === TRUE_INTERVIEW
        ? "data/questions.csv"
        : pathChanged?.filename || fallbackPath;
    if (!file) return current.updated;
    const query = new URLSearchParams({ sha, path: file, per_page: "1" });
    const history = await githubJson(apiRoot + "/commits?" + query, 512 * 1024);
    const date = history[0]?.commit?.committer?.date?.slice(0, 10);
    return format.validDate(date) ? date : current.updated;
  }
  async function refresh(snapshot, revision) {
    const { snapshot: current, original, repository, unit } = await sourceOf(snapshot);
    const sha = exactSha(revision);
    const changes = await changedFiles(repository, sha, current.source);
    const licensed = repository === TRUE_INTERVIEW;
    function relevant(path) {
      return licensed
        ? path === "data/questions.csv" || path === "LICENSE-CONTENT.md"
        : Boolean(windowFor(path));
    }
    if (
      changes &&
      changes.length < 300 &&
      !changes.some(
        (entry) =>
          relevant(entry.filename) ||
          (entry.previous_filename && relevant(entry.previous_filename)),
      )
    )
      return original;
    const files = licensed ? null : tarFiles(await archiveBytes(
      await request("https://api.github.com/repos/" + repository + "/tarball/" + sha),
      MAX_EXPANDED,
    ));
    const updated = await dataDate(repository, sha, current.source, changes, files);
    const problems = licensed ? await trueInterview(sha, updated) : historical(files, unit);
    const next = {
      schemaVersion: 1,
      source: {
        ...current.source,
        url: "https://github.com/" + repository + "/tree/" + sha,
        updated,
        frequencyUnit: unit,
      },
      problems,
    };
    const valid = { schemaVersion: 1, ...format.validate(next) };
    return JSON.stringify(current.problems) === JSON.stringify(valid.problems) &&
      updated === current.source.updated
      ? original
      : valid;
  }
  globalThis.FreeCodeUpstreamData = { head, refresh, localArchive };
})();
