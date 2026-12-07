/* General web discovery. The index supplies excerpts, so its hits are leads. */
(() => {
  "use strict";
  const MAX_RESPONSE_CHARS=1_000_000;
  const MAX_RESULTS=20;
  const MAX_FIELD_CHARS=4_000;
  globalThis.FreeCodeSearchWebIndex = async ({title}, signal) => {
    const url = new URL("https://api.mwmbl.org/api/v2/search/");
    url.searchParams.set("q", title + " interview experience");
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timeout = setTimeout(cancel, 10000);
    signal?.addEventListener("abort", cancel, {once:true});
    try {
      if (signal?.aborted) throw new DOMException("Search cancelled", "AbortError");
      const response = await fetch(url, {signal:controller.signal, credentials:"omit", referrerPolicy:"no-referrer",headers:{Accept:"application/json"}});
      if (!response.ok) throw new Error("Web index returned HTTP " + response.status + ".");
      if (typeof globalThis.FreeCodeReadBoundedJson !== "function") throw new Error("Bounded response reader is unavailable.");
      const data = await globalThis.FreeCodeReadBoundedJson(response,MAX_RESPONSE_CHARS);
      if (!Array.isArray(data.results)) throw new Error("Web index returned an unreadable result list.");
      const posts = [];
      const seen = new Set();
      for (const hit of data.results.slice(0,MAX_RESULTS)) {
        let link;
        try { link = new URL(hit.url); } catch { continue; }
        if (link.protocol!=="https:" || link.username || link.password || seen.has(link.href)) continue;
        seen.add(link.href);
        if (!hit.title || !hit.content) continue;
        const repair=globalThis.FreeCodeText?.repair || (value => String(value || ""));
        posts.push({provider:"Web index (Mwmbl)", title:repair(String(hit.title).slice(0,MAX_FIELD_CHARS)), body:repair(String(hit.content).slice(0,MAX_FIELD_CHARS)),
          url:link.href, snippetOnly:true});
      }
      return {posts, screened:Math.min(data.results.length,MAX_RESULTS), partial:data.results.length>MAX_RESULTS,
        message:data.results.length>MAX_RESULTS ? "Provider results were capped for privacy and performance." : ""};
    } catch (error) {
      if (error.name === "AbortError" && !signal?.aborted) throw new Error("Request timed out.");
      throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort",cancel);
    }
  };
})();
