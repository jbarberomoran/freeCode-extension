// Runs on the actual LRU Cache page, where multiple employers share one problem.
(() => {
  const root = document.querySelector("#freecode-panel")?.shadowRoot;
  if (!root) return {pending:true};
  const state = window.freeCodeCatalogCheck ||= {step:0};
  const rows = () => [...root.querySelectorAll(".desk-evidence__company")].filter(row =>
    row.lastElementChild.textContent === "High confidence").map(row => row.firstElementChild.textContent);
  const sourceDetails = () => [...root.querySelectorAll("details.desk-evidence__card")];
  const validSource = link => {
    try {
      const url = new URL(link.href);
      return ["http:","https:"].includes(url.protocol) && link.target === "_blank" &&
        link.rel.includes("noopener");
    } catch { return false; }
  };
  if (!state.step) {
    const details=sourceDetails();
    if (!rows().length || !details.length) return {pending:true};
    root.querySelector(".bulb").click();
    state.before = rows();
    state.noRefresh=!root.querySelector('button[aria-label="Refresh company matches"]');
    state.collapsed=details.every(detail=>!detail.open);
    state.first=details[0];
    state.first.querySelector("summary").click();
    state.step = 1;
    return {pending:true};
  }
  if (!state.first.open) return {pending:true};
  const links=[...state.first.querySelectorAll("a")];
  state.opened=Boolean(links.length) && links.every(validSource);
  state.first.querySelector("summary").click();
  if (state.first.open) return {pending:true};
  const after = rows();
  const consistent = state.before.includes("Amazon") && state.before.every(company => after.includes(company));
  return {nativeInserted:consistent && state.noRefresh && state.collapsed && state.opened,
          before:state.before, after, opened:state.opened};
})()
