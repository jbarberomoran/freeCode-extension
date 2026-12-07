/* An employer match is evidence about one reported interview. */
(() => {
  "use strict";
  const employers = [
    "Adobe", "Airbnb", "Amazon", "Apple", "Atlassian", "Bloomberg", "ByteDance", "Capital One",
    "Coinbase", "Databricks", "Datadog", "DoorDash", "Dropbox", "eBay", "Expedia", "Figma", "Flipkart",
    "Goldman Sachs", "Google", "IBM", "Infosys", "Intel", "Intuit", "LinkedIn", "Lyft", "Meta",
    "Microsoft", "Netflix", "Nvidia", "Oracle", "Palantir", "PayPal", "Pinterest", "Qualcomm",
    "Rippling", "Roblox", "Salesforce", "Samsung", "ServiceNow", "Shopify", "Snap", "Snowflake",
    "Spotnana", "Spotify", "Square", "Stripe", "TikTok", "Twilio", "Uber", "Walmart", "Waymo", "Zoom"
  ];
  const aliases = new Map(employers.map(name => [name.toLowerCase(),name]));
  for (const [key,value] of [["aws","Amazon"],["facebook","Meta"],["snapchat","Snap"]]) aliases.set(key,value);
  const employerPattern = new RegExp("\\b(" + [...aliases.keys()].join("|") + ")\\b","gi");
  const interview = /\b(?:interviews?|interviewed|interviewer|interviewing|phone screen|onsite|on-site|coding round|technical round|assessment|OA)\b/i;
  const prospect = /\b(?:upcoming|scheduled)\s+(?:phone screen|interview)|\bwhat (?:patterns )?should i (?:focus|prioritize)|\bshould i expect|\bi analyzed|\branked problems|\bmost asked right now/i;
  const prep = /\b(?:preparation|prep|practice|studying|study list|roadmap|recommended|planning to|aspirational)\b/i;
  const negated = /\b(?:not|never|didn't|did not|wasn't|was not)\s+(?:actually\s+)?(?:asked|given|see|encounter|receive)\b|\b(?:would|could|should)\s+(?:be )?asked\b/i;
  const hearsay = /\b(?:referral|usually|generally|typically)\b.{0,150}\b(?:ask|asked|questions?)\b/i;
  const words = text => (globalThis.FreeCodeText?.repair ? globalThis.FreeCodeText.repair(String(text || "")) : String(text || "")).replace(/\s+/g," ").trim();
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const monthNumbers = new Map(monthNames.map((name,index)=>[name.toLowerCase(),index+1]));
  for (const [short,long] of [["jan","january"],["feb","february"],["mar","march"],["apr","april"],["jun","june"],["jul","july"],["aug","august"],["sep","september"],["oct","october"],["nov","november"],["dec","december"]]) monthNumbers.set(long,monthNumbers.get(short));
  // A date belongs to an interview report only when it came from that report or
  // its provider. Import and cache timestamps deliberately do not pass here.
  function reportMonth(value) {
    const date=words(value);
    let match=date.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?(?:[T\s].*)?$/);
    if (match) return match[1]+"-"+match[2];
    match=date.match(/^([A-Za-z]+)\s+(?:\d{1,2},\s*)?(\d{4})$/);
    const month=match && monthNumbers.get(match[1].toLowerCase());
    return month ? match[2]+"-"+String(month).padStart(2,"0") : "";
  }
  function reportMonthLabel(value) {
    const month=reportMonth(value);
    return month ? monthNames[Number(month.slice(5))-1]+" "+month.slice(0,4) : "";
  }
  const companies = text => [...text.matchAll(employerPattern)].map(m => ({name:aliases.get(m[0].toLowerCase()),index:m.index}));
  const only = names => new Set(names).size === 1 ? names[0] : "";
  function sourceId(entry) {
    try {
      const url = new URL(entry.url);
      url.hash = "";
      const path = url.pathname.replace(/\/$/,"");
      if (/(^|\.)reddit\.com$/.test(url.hostname)) {
        const id = path.match(/\/comments\/([a-z\d]+)/i)?.[1];
        if (id) return "reddit:" + id.toLowerCase();
      }
      if (url.hostname === "redd.it") return "reddit:" + path.slice(1).toLowerCase();
      if (/(^|\.)leetcode\.com$/.test(url.hostname)) {
        const id = path.match(/\/discuss\/(?:post\/)?(\d+)/)?.[1];
        if (id) return "lc:" + id;
      }
      for (const key of [...url.searchParams.keys()]) {
        if (/^utm_|^(ref|fbclid)$/i.test(key)) url.searchParams.delete(key);
      }
      return url.host + path + url.search;
    } catch { return ""; }
  }

  function findMentions(text,title,slug) {
    const found = [];
    const titlePattern = new RegExp("(?<![a-z0-9-])" + escape(title) + "(?![a-z0-9-])","gi");
    for (const match of text.matchAll(titlePattern)) {
      const end = match.index + match[0].length;
      if (/^\s*(?:[-:]\s*)?(?:ii|iii|iv|vi|v|[2-9])\b/i.test(text.slice(end,end+18))) continue;
      found.push({start:match.index,end});
    }
    const linkPattern = new RegExp("\\bleetcode\\.com/problems/" + escape(slug) + "(?![a-z0-9-])","gi");
    for (const match of text.matchAll(linkPattern)) found.push({start:match.index,end:match.index+match[0].length});
    return found;
  }

  function employerFor(text, title, context, offset) {
    const end = context.slice(offset).search(/[.!?](?:\s|$)/);
    const before = context.slice(0,offset);
    const start = Math.max(before.lastIndexOf("."),before.lastIndexOf("!"),before.lastIndexOf("?")) + 1;
    const sentence = context.slice(start,end === -1 ? context.length : offset+end);
    const candidates = companies(sentence);
    if (candidates.length) return only(candidates.map(c => c.name));
    const fromTitle = only(companies(title).map(c => c.name));
    const nearby = only(companies(context).map(c => c.name));
    if (fromTitle && nearby && nearby !== fromTitle) return "";
    if (fromTitle || nearby) return fromTitle || nearby;
    // An explicit employment phrase also supports companies outside the built-in aliases.
    const named = [...text.matchAll(/\b(?:I interviewed (?:at|with)|my (?:interview|onsite) (?:at|with))\s+([A-Z][\w&.-]*(?: [A-Z][\w&.-]*){0,2})/g)]
      .map(m => m[1].replace(/[.,]+$/,""));
    return only(named);
  }

  function classifyPost(post,problem) {
    const title = words(problem?.title), slug = words(problem?.slug).toLowerCase();
    if (!post?.url || !title || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return [];
    const heading = words(post.title);
    const body = words(post.body || post.excerpt || post.detail);
    const text = words(heading + " " + body);
    if (!interview.test(text) || prospect.test(text)) return [];
    const hits = [];
    for (const {start,end} of findMentions(text,title,slug)) {
      const left = Math.max(0,start-260);
      const context = text.slice(left,end+260), prefix = text.slice(left,start), suffix = text.slice(end,end+100);
      const structured = /\bround\s*(?:\d+|one|two|three|four)\s*:/i.test(context);
      const asked = /\bi (?:was|got) (?:asked|given)|\binterviewer (?:asked|gave)|\bmy (?:[\w-]+\s+){0,3}(?:interview|screen|onsite)[^.]{0,100}\basked/i.test(context);
      if ((prep.test(context) && !structured && !asked) || negated.test(context) || hearsay.test(context)) continue;
      const employer = employerFor(text,heading,context,start-left);
      if (!employer) continue;
      const listed = /\bround\s*(?:\d+|one|two|three|four)[\s\S]{0,220}\b(?:questions?|implement|design|solve|write)\b|\bq\s*\d+\s*:\s*(?:implement|design|solve|write)\b/i.test(prefix);
      const firsthand = /\b(?:i|my|we|our|me)\b/i.test(body);
      const direct = !post.snippetOnly && (post.direct === true || (firsthand && (asked || structured || listed)));
      const variant = post.match === "Variant" || /\b(?:variant|variation|modified version|similar (?:to|kind of)|based on|follow[- ]up (?:to|of))\b[^.!?]{0,44}$/i.test(prefix)
        || /^[\s*_-]*(?:style\b|variant\b|variation\b|with (?:a twist|TTL|expir|an additional|one modification|a time constraint))/i.test(suffix);
      // Search excerpts and weak textual mentions require an interview account in the source.
      const accountContext = /\binterview experience|\bi (?:was asked|interviewed)|\bmy (?:[\w-]+\s+){0,3}(?:interview|onsite)|\b(?:onsite|coding|interview) round|\bround\s*\d|\b(?:online assessment|phone screen)\b/i;
      if (!direct && !accountContext.test(text)) continue;
      if (!direct && !variant && !post.snippetOnly && !firsthand) continue;
      const match = post.snippetOnly ? "Mention" : variant ? "Variant" : direct ? "Named problem" : "Mention";
      const excerptStart = Math.max(heading.length+1,start-100);
      const detail = start < heading.length ? body.slice(0,180) : text.slice(excerptStart,end+115);
      const date=reportMonth(post.date);
      hits.push({company:employer,title:heading,url:post.url,detail:words(detail),...(date ? {date} : {}),match,
        author:words(post.author),provider:post.provider,origin:"live",direct,snippetOnly:Boolean(post.snippetOnly)});
    }
    return hits;
  }

  function fingerprint(source) {
    return words(source.detail).toLowerCase().replace(/https?:\/\/\S+/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
  }
  function samePassage(left,right) {
    if (!left || !right) return false;
    if (left === right) return true;
    const a = new Set(left.split(" ")), b = new Set(right.split(" "));
    if (Math.min(a.size,b.size) < 14) return false;
    let overlap = 0;
    for (const word of a) if (b.has(word)) overlap++;
    return overlap / (a.size+b.size-overlap) > 0.82;
  }
  function authorId(source) {
    const name = words(source.author).toLowerCase().replace(/^u\//,"");
    return /^(?:anonymous(?: user)?|anon|unknown(?: author)?|user|leetcode user|\[deleted\]|\[removed\])$/.test(name) ? "" : name;
  }
  function independentAuthors(direct) {
    return new Set(direct.map(authorId).filter(Boolean)).size >= 2;
  }
  function strength(source) {
    return (source.match === "Named problem" && source.direct ? 10 : source.match === "Variant" ? 4 : 0) +
      (source.reviewed ? 3 : source.origin === "live" ? 2 : 0);
  }
  function summarize(entries) {
    const grouped = new Map();
    const ordered = [...entries].filter(entry => entry?.company && sourceId(entry)).sort((a,b) => strength(b)-strength(a));
    for (const raw of ordered) {
      const company = aliases.get(words(raw.company).toLowerCase()) || raw.company;
      const sources = grouped.get(company) || [];
      const sameSource = sources.find(s => sourceId(s) === sourceId(raw));
      const print = fingerprint(raw);
      if (sameSource) {
        const date=reportMonth(raw.date);
        if (!sameSource.date && date) sameSource.date=date;
        continue;
      }
      if (sources.some(s => samePassage(print,fingerprint(s)))) continue;
      const {date:rawDate,...source}=raw;
      const date=reportMonth(rawDate);
      sources.push({...source, ...(date ? {date} : {}), company});
      grouped.set(company,sources);
    }
    return [...grouped].map(([company,sources]) => {
      const direct = sources.filter(s => s.match === "Named problem" && s.direct && !s.snippetOnly && s.origin !== "user");
      if (independentAuthors(direct)) return {company,sources,level:"High",reason:"Two or more candidates independently describe being asked this exact problem."};
      if (direct.length) return {company,sources,level:"Moderate",reason:"A firsthand interview account identifies this exact problem."};
      const variant = sources.some(s => s.match === "Variant" && s.origin !== "user");
      return {company,sources,level:"Low",reason:variant ? "A candidate describes a related variant. Evidence for the exact question is limited." : "The available links provide leads. A firsthand account of the exact question is still missing."};
    });
  }
  globalThis.FreeCodeEvidenceClassifier = {classifyPost,summarize,independentAuthors,reportMonth,reportMonthLabel};
})();
