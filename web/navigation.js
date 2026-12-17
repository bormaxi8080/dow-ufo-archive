/* Stable URLs for records; usable in browsers and dependency-free Node tests. */
(function (root) {
  "use strict";
  const exploreViews = new Set(["#map","#timeline","#statistics","#updates"]);
  function recordURL(base, snapshot, id) {
    const url = new URL(base);
    url.searchParams.set("snapshot", snapshot);
    url.searchParams.set("record", id);
    if (url.hash !== "#gallery" && !exploreViews.has(url.hash)) url.hash = "";
    return url.href;
  }
  function clearRecordURL(base) {
    const url = new URL(base);
    url.searchParams.delete("record");
    return url.href;
  }
  function resolveRoute(snapshots, base) {
    const { searchParams } = new URL(base);
    const date = searchParams.get("snapshot");
    const id = searchParams.get("record");
    const index = date === null ? 0 : snapshots.findIndex(s => s.info.date === date);
    if (index < 0) return { index: -1, record: null, error: "Snapshot not found." };
    if (id === null) return { index, record: null, error: "" };
    const record = snapshots[index]?.rows.find(r => r.id === id);
    return record ? { index, record, error: "" } :
      { index, record: null, error: "Record not found in the selected snapshot." };
  }
  // These parameter names are also used in saved links and the README.
  const facets = {agency:"agency", document_kind:"type", release_date:"release", decade:"decade"};
  const defaults = {q:"", field:"all", location:"", date:"incident", from:"", to:"", sort:"source"};
  function readSelection(base) {
    const url = new URL(base);
    const params = url.searchParams;
    const state = {filters:{}, drive:params.get("drive")==="1", related:params.get("related")==="1"};
    if (url.hash === "#gallery") state.gallery = true;
    if (exploreViews.has(url.hash)) state.view = url.hash.slice(1);
    for (const [key, fallback] of Object.entries(defaults)) state[key] = params.get(key) || fallback;
    for (const [key, param] of Object.entries(facets)) state.filters[key] = params.getAll(param);
    const page = Number(params.get("page"));
    state.page = Number.isSafeInteger(page) && page > 0 ? page : 1;
    return state;
  }
  function selectionURL(base, snapshot, state) {
    const url = new URL(clearRecordURL(base));
    const params = url.searchParams;
    params.set("snapshot", snapshot);
    for (const [key, fallback] of Object.entries(defaults)) {
      if (state[key] && state[key] !== fallback) params.set(key, state[key]);
      else params.delete(key);
    }
    for (const [key, param] of Object.entries(facets)) {
      params.delete(param);
      for (const value of state.filters?.[key] || []) params.append(param, value);
    }
    for (const key of ["drive","related"]) {
      if (state[key]) params.set(key, "1");
      else params.delete(key);
    }
    if (state.page > 1) params.set("page", String(state.page));
    else params.delete("page");
    url.hash = exploreViews.has("#" + state.view) ? state.view : state.gallery ? "gallery" : "catalogue";
    return url.href;
  }
  const api = { recordURL, clearRecordURL, resolveRoute, readSelection, selectionURL };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ArchiveNavigation = api;
})(typeof window === "undefined" ? globalThis : window);
