/* Unreviewed, public-source candidates. Every provider reports its actual coverage. */
(function () {
  const ACCOUNT_CONTEXT = /\b(i was asked|i interviewed|my interview|my .{1,32} interview|interviewer|round [1-9]|phone screen|onsite|on-site|interview experience|got asked)\b/i;
  const INTERVIEW_CONTEXT = /\b(interview|phone screen|onsite|on-site|online assessment|\boa\b)\b/i;
  const ADVICE_TITLE = /\b(?:preparing for|need advice|what should i (?:expect|focus on)|what to expect|study plan|problem of the day|must.do problems to practice)\b/i;
  const MAX_RESPONSE_BYTES = 1_000_000;
  const MAX_POSTS = 30;
  const MAX_WEB_RESULTS = 20, MAX_WEB_FIELD = 4000;
  const CAPPED = "Provider results were capped for privacy and performance.";

  function plain(value) { return String(value || "").replace(/\r\n?/g, "\n").trim(); }
  function oneLine(value) { return plain(value).replace(/\s+/g, " "); }
  function queryFor({ slug, title }) {
    const value = oneLine(title || slug).replace(/[-_]+/g, " ").trim();
    if (!value) throw new Error("A problem title is required for source search.");
    return value.slice(0, 80);
  }
  function canonicalSlug({ slug, title }) {
    const value = String(slug || title || "").trim().toLowerCase();
    return value.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  function mentionsProblem(text, needle, slug) {
    const lower = String(text || "").toLowerCase();
    const links = lower.matchAll(/\bleetcode\.com\/problems\/([a-z0-9-]+)/g);
    return lower.includes(needle.toLowerCase()) || Array.from(links).some(match => match[1] === slug);
  }
  function abortError() { return new DOMException("Search cancelled", "AbortError"); }
  function iso(value) { const n = Number(value); return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : null; }

  async function readBoundedJson(response, maximum=MAX_RESPONSE_BYTES) {
    const declared=Number(response.headers?.get?.("content-length"));
    if (Number.isFinite(declared) && declared > maximum) throw new Error("Provider response was too large.");
    const reader=response.body?.getReader?.();
    if (!reader) throw new Error("Provider response stream is unavailable.");
    const decoder=new TextDecoder();
    let size=0, text="";
    try {
      for (;;) {
        const next=await reader.read();
        if (next.done) break;
        const chunk=next.value;
        size+=chunk?.byteLength || 0;
        if (size>maximum) {
          await reader.cancel("response too large").catch(()=>{});
          throw new Error("Provider response was too large.");
        }
        text+=decoder.decode(chunk,{stream:true});
      }
      text+=decoder.decode();
      return JSON.parse(text);
    } finally { reader.releaseLock?.(); }
  }

  async function readPosts(response) {
    const payload = await readBoundedJson(response);
    if (!response.ok) throw new Error(`Request failed (${response.status}).`);
    if (!payload || typeof payload !== "object") throw new Error("Provider returned an unreadable response.");
    if (payload.error) throw new Error(String(payload.error));
    return payload;
  }

  async function fetchJson(url, signal, timeoutMs, read = readPosts) {
    if (signal && signal.aborted) throw abortError();
    const timeoutController = new AbortController();
    const cancel = () => timeoutController.abort();
    const timeout = setTimeout(cancel, timeoutMs);
    if (signal) signal.addEventListener("abort", cancel, { once: true });
    try {
      const response = await fetch(url, { signal: timeoutController.signal, credentials: "omit", referrerPolicy: "no-referrer", headers: { Accept: "application/json" } });
      // Keep the timeout and cancellation active until the body has finished streaming.
      return await read(response);
    } catch (error) {
      if (signal && signal.aborted) throw abortError();
      if (error && error.name === "AbortError") throw new Error("Request timed out.");
      throw error;
    } finally {
      clearTimeout(timeout);
      if (signal) signal.removeEventListener("abort", cancel);
    }
  }

  function interviewBody(title, text, needle, slug) {
    if (ADVICE_TITLE.test(title)) return null;
    const body = plain(text).slice(0, 35_000);
    const fullText = `${title || ""}\n${body}`;
    if (!ACCOUNT_CONTEXT.test(fullText) || !INTERVIEW_CONTEXT.test(fullText)) return null;
    return mentionsProblem(fullText, needle, slug) ? body : null;
  }

  function redditPost(raw, needle, slug) {
    if (!raw.id || !raw.subreddit) return null;
    const body = interviewBody(raw.title, raw.selftext, needle, slug);
    if (body === null) return null;
    return { provider: "Reddit", title: oneLine(raw.title) || "Reddit post", body, url: raw.permalink ? `https://www.reddit.com${raw.permalink}` : `https://www.reddit.com/r/${encodeURIComponent(raw.subreddit)}/comments/${encodeURIComponent(raw.id)}/`, author: raw.author ? `u/${raw.author}` : "Unknown author", date: iso(raw.created_utc) };
  }

  async function pullPush(problem, signal) {
    const needle = queryFor(problem);
    const slug = canonicalSlug(problem);
    const url = new URL("https://api.pullpush.io/reddit/search/submission/");
    // This public archive endpoint supports a bounded, subreddit-scoped keyword search.
    url.search = new URLSearchParams({ subreddit: "leetcode", q: needle, size: "15" });
    const payload = await fetchJson(url, signal, 15000);
    const raw = Array.isArray(payload) ? payload : payload.data;
    if (!Array.isArray(raw)) throw new Error("Reddit archive returned no post array.");
    const seen = new Set();
    const posts = raw.slice(0,MAX_POSTS).map(post => redditPost(post, needle, slug)).filter(post => post && !seen.has(post.url) && seen.add(post.url));
    return { posts, screened: Math.min(raw.length,MAX_POSTS), partial: raw.length > MAX_POSTS, message: raw.length > MAX_POSTS ? CAPPED : "" };
  }

  function githubPost(raw, needle, slug) {
    if (raw.pull_request || !raw.html_url) return null;
    const body = interviewBody(raw.title, raw.body, needle, slug);
    if (body === null) return null;
    return { provider: "GitHub Issues", title: oneLine(raw.title) || "GitHub issue", body, url: raw.html_url, author: raw.user && raw.user.login ? raw.user.login : "Unknown author", date: raw.created_at || null };
  }

  async function githubIssues(problem, signal) {
    const needle = queryFor(problem);
    const slug = canonicalSlug(problem);
    const url = new URL("https://api.github.com/search/issues");
    url.search = new URLSearchParams({ q: `"${needle}" interview is:issue in:title,body`, per_page: "30", sort: "updated", order: "desc" });
    const payload = await fetchJson(url, signal, 8000);
    if (!Array.isArray(payload.items)) throw new Error("GitHub returned no issue list.");
    const capped=payload.items.slice(0,MAX_POSTS);
    return { posts: capped.map(item => githubPost(item, needle, slug)).filter(Boolean), screened: capped.length, partial: Boolean(payload.incomplete_results) || payload.items.length > MAX_POSTS, message: payload.incomplete_results ? "GitHub marked this result set incomplete." : payload.items.length > MAX_POSTS ? CAPPED : "" };
  }

  async function readWebResults(response) {
    if (!response.ok) throw new Error("Web index returned HTTP " + response.status + ".");
    const data = await readBoundedJson(response);
    if (!Array.isArray(data.results)) throw new Error("Web index returned an unreadable result list.");
    return data.results;
  }

  // The general index supplies excerpts, so these hits remain leads only.
  async function webIndex({title}, signal) {
    const url = new URL("https://api.mwmbl.org/api/v2/search/");
    url.searchParams.set("q", title + " interview experience");
    const results = await fetchJson(url, signal, 10000, readWebResults);
    const capped = results.slice(0,MAX_WEB_RESULTS);
    const posts = [], seen = new Set();
    const repair = globalThis.FreeCodeText?.repair || (value => String(value || ""));
    for (const hit of capped) {
      let link;
      try { link = new URL(hit.url); } catch { continue; }
      if (link.protocol !== "https:" || link.username || link.password || seen.has(link.href)) continue;
      seen.add(link.href);
      if (!hit.title || !hit.content) continue;
      posts.push({provider:"Web index (Mwmbl)", url:link.href, snippetOnly:true,
        title:repair(String(hit.title).slice(0,MAX_WEB_FIELD)), body:repair(String(hit.content).slice(0,MAX_WEB_FIELD))});
    }
    const partial = results.length > capped.length;
    return {posts, screened:capped.length, partial, message:partial ? CAPPED : ""};
  }

  const providers = [["Reddit", pullPush], ["GitHub Issues", githubIssues], ["Web index (Mwmbl)", webIndex]];
  globalThis.FreeCodeSearchPosts = async function searchInterviewPosts(problem) {
    const { signal, onProvider = () => {} } = problem || {};
    if (signal && signal.aborted) throw abortError();
    await Promise.all(providers.map(async ([provider, search]) => {
      try {
        const result = await search(problem, signal);
        if (signal && signal.aborted) throw abortError();
        onProvider({ provider, status: result.partial ? "partial" : "ok", posts: result.posts, screened: result.screened, ...(result.message ? { message: result.message } : {}) });
      } catch (error) {
        if (error && error.name === "AbortError") throw error;
        onProvider({ provider, status: "error", posts: [], screened: 0, message: error && error.message ? error.message : "Provider request failed." });
      }
    }));
  };
  globalThis.FreeCodeReadBoundedJson = readBoundedJson;
  globalThis.FreeCodeSearchWebIndex = webIndex;
}());
