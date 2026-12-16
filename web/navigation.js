/* Stable URLs for records; usable in browsers and dependency-free Node tests. */
(function (root) {
  "use strict";
  function recordURL(base, snapshot, id) {
    const url = new URL(base);
    url.searchParams.set("snapshot", snapshot);
    url.searchParams.set("record", id);
    url.hash = "";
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
  const api = { recordURL, clearRecordURL, resolveRoute };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ArchiveNavigation = api;
})(typeof window === "undefined" ? globalThis : window);
