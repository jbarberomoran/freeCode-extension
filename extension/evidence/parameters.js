// Shared parsing and edit conventions for the parameter-aware providers.
(() => {
  "use strict";
  const keywords = new Set("if elif elseif else end unless while do for foreach switch case break continue return".split(" "));
  const mute = prefix => ({items:[], prefix, details:{}});

  function split(text, language) {
    const pairs = {"(":")", "[":"]", "{":"}", "<":">"};
    const parts = [], stack = [];
    let start = 0, quote = "";
    for (let i=0; i<text.length; i++) {
      const c = text[i];
      if (quote) {
        if (c === "\\") i++;
        else if (c === quote) quote = "";
      } else if (c === "'" && language === "rust" && /^'[A-Za-z_]\w*(?![\w'])/.test(text.slice(i))) {
        continue;
      } else if (c === '"' || c === "'") quote = c;
      else if (Object.hasOwn(pairs,c)) stack.push(pairs[c]);
      else if (stack.length && c === stack.at(-1)) stack.pop();
      else if (c === "," && !stack.length) {
        parts.push(text.slice(start,i).trim());
        start=i+1;
      }
    }
    if (text.slice(start).trim()) parts.push(text.slice(start).trim());
    return parts;
  }

  function result(prefix, signatures) {
    const answer = mute(prefix);
    for (const signature of signatures) {
      const open = signature.indexOf("(");
      const label = open < 0 ? signature : signature.slice(0,open);
      if (keywords.has(label) || !label.toLowerCase().startsWith(prefix.toLowerCase()) || Object.hasOwn(answer.details,label)) continue;
      const insertText = open < 0 ? label : label + "()";
      answer.items.push(label);
      answer.details[label] = {kind:open < 0 ? "field" : "method", signature, insertText,
        cursorOffset:open >= 0 && !signature.endsWith("()") ? label.length+1 : insertText.length};
      if (answer.items.length === 6) break;
    }
    return answer;
  }

  // Inspect only the text preceding the caret. Keep docstrings and annotations in
  // the original buffer so each language can read them when the caret is in code.
  function inNonCode(source, language) {
    const hash = ["python","python3","pandas","ruby","php","elixir","bash","shell"].includes(language);
    const slash = ["javascript","typescript","react","vanillajs","java","csharp","c#","c","cpp","go","golang","kotlin","swift","rust","php","dart","scala","cangjie"].includes(language);
    const sql = ["mysql","mssql","oraclesql","oracle","postgresql","pgsql","sql"].includes(language);
    let end="", line=false;
    for (let i=0; i<source.length; i++) {
      const c=source[i], n=source[i+1];
      if (line) {
        if (c==="\n") line=false;
      } else if (end) {
        if (source.startsWith(end,i)) {i+=end.length-1; end="";}
        else if (c==="\\" && end!=="*/" && end!=="|#") i++;
      } else if ((slash && c==="/" && n==="/") || (hash && c==="#") ||
                 (sql && c==="-" && n==="-") || (language==="erlang" && c==="%") || (language==="racket" && c===";")) {
        line=true;
      } else if (slash && c==="/" && n==="*") {end="*/";i++;}
      else if (language==="racket" && c==="#" && n==="|") {end="|#";i++;}
      else if (c==='"' || c==="'" || (c.charCodeAt(0)===96 && ["javascript","typescript","react","vanillajs","go","golang"].includes(language))) {
        if (c==="'" && (language==="racket" || (language==="rust" && /^'[A-Za-z_]\w*(?![\w'])/.test(source.slice(i))))) continue;
        const triple=c.repeat(3);
        if (source.startsWith(triple,i) && ["python","python3","pandas","elixir","kotlin","scala","swift","dart","java"].includes(language)) {
          end=triple; i+=2;
        } else end=c;
      }
    }
    return line || Boolean(end);
  }

  globalThis.FreeCodeParameters = {split, result, mute, inNonCode};
})();
