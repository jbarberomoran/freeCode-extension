(() => {
  "use strict";
  // Both editors use the same text edit when completing in the middle of an identifier.
  globalThis.freeCodeCppEdit = (answer, word, right) => {
    const info = answer.details?.[word];
    const kind = info?.kind || "local";
    const text = info?.insertText || word;
    const wordTail = right.match(/^\w*/)[0];
    const afterWord = right.slice(wordTail.length);
    if (text.endsWith("()") && /^[ \t]*\(/.test(afterWord)) {
      const emptyCall = afterWord.match(/^[ \t]*\([ \t]*\)/)?.[0];
      if (emptyCall) {
        const caret = info.cursorOffset < text.length ? emptyCall.indexOf("(")+1 : emptyCall.length;
        return {kind, text:word+emptyCall, caret:word.length+caret, consume:wordTail.length+emptyCall.length};
      }
      // An existing argument list belongs to the user.
      return {kind,text:word,caret:word.length,consume:wordTail.length};
    }
    return {kind,text,caret:info?.cursorOffset ?? text.length,consume:wordTail.length};
  };
})();
