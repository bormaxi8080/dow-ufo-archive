"use strict";
const { snapshots, sources, fields, featured } = window.ARCHIVE;
const { recordURL, clearRecordURL, resolveRoute } = window.ArchiveNavigation;
const $ = id => document.getElementById(id);
const kinds = {
  pdf: ["PDF", "#c1f583"], video: ["Video", "#80c6fe"],
  image: ["Image", "#ffc38e"], audio: ["Audio", "#cfafff"]
};
const pageSize = 12;
const names = { agency: "Agency", title: "Title" };
const filters = { agency: new Set(), release_date: new Set(), decade: new Set(), document_kind: new Set() };
const dateLabel = s => new Date(s + "T00:00:00Z").toLocaleDateString("en-US",
  { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const released = s => {
  const [m, d, y] = s.split("/");
  return [y.length === 2 ? "20" + y : y, m.padStart(2, "0"), d.padStart(2, "0")].join("-");
};
const basename = row => row.download_path.split("/").pop();
const known = v => v && v !== "N/A" ? v : "Unknown";
let capture, page = 1, results, searchIndex, dialogRecord = false;

function checkedAt(info) {
  const time = info.mirror_timestamp?.slice(11,16);
  return dateLabel(info.mirror_checked) + (time ? " at " + time + " UTC" : "");
}

function mirrorCoverage(info) {
  const complete = info.mirror_files === info.files && info.unknown_sizes === 0 && info.mirror_bytes === info.known_bytes;
  return (complete ? "Complete mirror: " : "Partial mirror: ") + info.mirror_files + " of " + info.files +
    " distinct files indexed on " + checkedAt(info) + ".";
}

function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function button(text, fn, cls) {
  const el = node("button", text, cls);
  el.onclick = fn;
  return el;
}
function link(label, url, cls) {
  const el = node("a", label + " ↗", cls);
  el.href = url;
  el.target = "_blank";
  el.rel = "noopener noreferrer";
  return el;
}
function updateFilter(key, value) {
  const selected = filters[key];
  if (selected.has(value)) selected.delete(value);
  else selected.add(value);
  render();
}

function drawChart() {
  const { records, by_kind: totals } = capture.info;
  const svg = $("chart");
  svg.replaceChildren();
  function shape(name, attrs, text) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if (text) n.textContent = text;
    svg.append(n);
  }
  shape("title", {}, "All " + records + " catalogue entries by format");
  for (let i=0; i<72; i++) {
    shape("line", { x1:100, x2:100, y1:4, y2:i%6 ? 7 : 11,
      transform:"rotate(" + i*5 + " 100 100)", stroke:i%6 ? "#394849" : "#728382" });
  }
  let turn = -90;
  for (const [kind, [label,color]] of Object.entries(kinds)) {
    const count = totals[kind] || 0;
    if (!count) continue;
    const pct = count / records * 100;
    shape("circle", {cx:100,cy:100,r:75,fill:"none",stroke:color,"stroke-width":16,
      "stroke-dasharray":(Math.max(pct - .65, pct * .7)) + " 100",pathLength:100,
      transform:"rotate(" + turn + " 100 100)"});
    turn += pct * 3.6;
  }
  shape("circle",{cx:100,cy:100,r:60,fill:"none",stroke:"#324144"});
  shape("text",{x:100,y:105,"text-anchor":"middle",fill:"#eff4ed","font-size":37},String(records));
  shape("text",{x:100,y:124,"text-anchor":"middle",fill:"#b5c1bf","font-size":10,"letter-spacing":2},"RECORDS");
}

// Place each range in its starting decade. Keep the verbatim date on the record.
function decade(value) {
  let year = value.match(/(?:19|20)\d\d/)?.[0];
  if (!year) {
    const short = value.match(/^\d{1,2}\/\d{1,2}\/(\d\d)$/)?.[1];
    if (!short) return "Undated";
    year = Number(short) + 2000;
    if (year > Number(capture.info.date.slice(0,4))) year -= 100;
  }
  return Math.floor(Number(year)/10) * 10 + "s";
}
function facet(r,key) {
  return key === "decade" ? decade(r.incident_date) : r[key];
}

function selectSnapshot() {
  capture = snapshots[Number($("snapshot").value)];
  const { info, rows } = capture;
  searchIndex = rows.map(row => Object.values(row).join(" ").toLowerCase());
  $("summary").textContent = "Search " + info.records + " records from " +
    Object.keys(info.by_agency).length + " agencies. Read the original summaries and trace each entry to its source.";
  $("coverage").textContent = mirrorCoverage(info);
  drawChart();
  $("types").replaceChildren();
  for (const [key, [label, color]] of Object.entries(kinds)) {
    const b = button(label, () => updateFilter("document_kind", key));
    b.dataset.kind = key;
    b.style.setProperty("--accent", color);
    b.append(node("b", info.by_kind[key] || 0));
    b.title = "Filter by " + label;
    $("types").append(b);
  }
  for (const [id,key] of [["agencies","agency"],["dates","release_date"],["decades","decade"]]) {
    const options = Object.entries(rows.reduce((counts,row) => {
      const value = facet(row,key);
      counts[value] = (counts[value] || 0) + 1;
      return counts;
    }, Object.create(null)));
    options.sort(([a,n],[b,m]) => key === "agency" ? m-n : key === "decade" ? a.localeCompare(b) : released(a).localeCompare(released(b)));
    $(id).replaceChildren();
    for (const [v,count] of options) {
      const label = node("label");
      const box = node("input");
      box.type = "checkbox";
      box.dataset.key = key;
      box.value = v;
      box.onchange = () => updateFilter(key,v);
      label.append(box, node("span", key === "release_date" ? dateLabel(released(v)) : v), node("b", count));
      if (key === "decade") {
        const bar = node("span",undefined,"decade");
        bar.style.setProperty("--pct",count / Math.max(...options.map(option => option[1])) * 100 + "%");
        label.insertBefore(bar, label.lastChild);
      }
      $(id).append(label);
    }
  }
  reset();
}
function reset() {
  for (const f of Object.values(filters)) f.clear();
  $("search").value = "";
  $("mirrored").checked = false;
  $("sort").value = "source";
  render();
}
function filterRows() {
  const terms = $("search").value.trim().toLowerCase().split(/\s+/);
  const selected = Object.entries(filters).filter(([,set]) => set.size);
  const rows = capture.rows.filter((r,i) =>
    terms.every(term => searchIndex[i].includes(term)) &&
    selected.every(([key,set]) => set.has(facet(r,key))) &&
    (!$("mirrored").checked || Object.hasOwn(capture.files,basename(r))));
  const sort = $("sort").value;
  if (names[sort]) rows.sort((a,b) => a[sort].localeCompare(b[sort], "en"));
  if (sort === "latest" || sort === "earliest") rows.sort((a,b) =>
    released(a.release_date).localeCompare(released(b.release_date)) * (sort === "latest" ? -1 : 1));
  return rows;
}
function render(next = 1) {
  page = next;
  results = filterRows();
  const total = results.length;
  const pages = Math.ceil(total/pageSize);
  $("count").textContent = total + (total === 1 ? " record" : " records");
  $("csv").disabled = $("json").disabled = total === 0;
  document.querySelectorAll("#types button").forEach(b =>
    b.setAttribute("aria-pressed", filters.document_kind.has(b.dataset.kind)));
  document.querySelectorAll("input[data-key]").forEach(el =>
    el.checked = filters[el.dataset.key].has(el.value));
  $("active").replaceChildren();
  for (const [key,set] of Object.entries(filters)) {
    for (const v of set) {
      const label = key === "release_date" ? dateLabel(released(v)) : kinds[v]?.[0] || v;
      $("active").append(button(label + " ×", () => updateFilter(key,v)));
    }
  }
  if ($("mirrored").checked) $("active").append(button("On Google Drive ×", () => {
    $("mirrored").checked = false;
    render();
  }));
  $("rows").replaceChildren();
  $("pages").replaceChildren();
  $("pages").hidden = !total;
  if (!total) {
    const empty = node("p","No matching records. Try another term or clear your filters.","empty");
    empty.append(button("Clear search and filters",reset,"reset"));
    $("rows").append(empty);
    return;
  }
  for (const r of results.slice((page-1)*pageSize, page*pageSize)) {
    const el = node("a", undefined, "columns record");
    el.href = recordURL(location.href, capture.info.date, r.id);
    el.dataset.recordLink = "";
    const [format,color] = kinds[r.document_kind];
    const pill = node("span",format,"pill");
    pill.style.setProperty("--accent",color);
    const main = node("span",undefined,"main");
    const title = node("span",r.title,"name");
    const meta = [r.incident_location,r.incident_date].filter(v => known(v) !== "Unknown");
    if (Object.hasOwn(capture.files,basename(r))) meta.push("Drive copy");
    if (meta.length) title.append(node("span",meta.join(" · "),"record-meta"));
    main.append(pill,title);
    el.append(main, node("span",r.agency,"secondary agency"),
      node("span",dateLabel(released(r.release_date)),"secondary"),node("span","›","arrow"));
    $("rows").append(el);
  }
  function move(delta) {
    render(page + delta);
    $("catalogue").scrollIntoView();
    $("rows").firstChild.focus({preventScroll:true});
  }
  const prev = button("← Previous", () => move(-1));
  const more = button("Next →", () => move(1));
  prev.disabled = page === 1;
  more.disabled = page === pages;
  $("pages").append(prev,node("span","Page " + page + " of " + pages),more);
}
function openDialog(category,title) {
  $("category").textContent = category;
  const h = node("h2",title);
  h.id = "dialog-title";
  $("content").replaceChildren(h);
  if (!$("detail").open) $("detail").showModal();
  $("detail").scrollTop = 0;
  return $("content");
}
function showRecord(r) {
  dialogRecord = true;
  const content = openDialog(kinds[r.document_kind][0] + " / " + r.agency,r.title);
  const copy = capture.files[basename(r)];
  const size = copy?.bytes ?? r.download_bytes;
  const attrs = node("dl");
  for (const [k,v] of [
    ["Incident date",known(r.incident_date)],["Location",known(r.incident_location)],
    ["Released",dateLabel(released(r.release_date))],["File size",size !== "" && size != null ?
       (size / 1e6).toFixed(2) + " MB" : "See shared file"]]) {
    const pair = node("div");
    pair.append(node("dt",k),node("dd",v));
    attrs.append(pair);
  }
  const actions = node("div",undefined,"actions");
  actions.append(link("Source entry",r.detail_url,"open"),link("Original file",r.download_url,"open"));
  if (copy) actions.append(link("Drive copy",copy.url,"open"));
  content.append(attrs,actions);
  if (r.document_kind === "image") {
    const slide = featured.slides.concat(featured.record_previews || []).find(
      s => s.snapshot === capture.info.date && s.record_id === r.id);
    if (slide) {
      const img = node("img");
      img.alt = slide.alt;
      img.width = slide.width;
      img.height = slide.height;
      img.src = slide.preview;
      img.onerror = () => img.replaceWith(node("p", "Preview unavailable. Use Original file or Drive copy."));
      content.append(img);
    }
    const preview = button("Load image from the source",() => {
      const img = node("img");
      img.alt = r.title;
      img.referrerPolicy = "no-referrer";
      img.onerror = () => {
        const error = node("p","The original image could not load. ");
        error.append(copy ? link("Open the Drive copy",copy.url) : link("Open the source entry",r.detail_url));
        img.replaceWith(error);
      };
      img.src = r.download_url;
      preview.replaceWith(img);
    },"open");
    content.append(preview);
  }
  content.append(node("h3","Source summary"), node("p",r.summary || "No summary supplied."),
    node("h3","Archive reference"),node("p",r.id,"hash"),node("p",r.download_path,"hash"));
  if (copy) content.append(node("p","Drive SHA-256 · " + copy.sha256,"hash"));
  if (r.dvids_video_id) content.append(node("p","DVIDS video ID · " + r.dvids_video_id,"hash"));
}
function guide() {
  dialogRecord = false;
  const content = openDialog("Research guide", "Archives and further reading");
  content.append(node("p","Start with the source ID and publication date. Compare accounts across institutions before linking records to an event."));
  let lastGroup;
  for (const s of sources) {
    if (s.group !== lastGroup) content.append(node("h3",s.group));
    lastGroup = s.group;
    content.append(link(s.name,s.url),node("p",s.note));
  }
  content.append(node("h3","Related projects"), $("related").querySelector(".related-cards").cloneNode(true));
  for (const [name,url,image] of [
    ["1I/ʻOumuamua Investigations","bormaxi8080/ouamuamua","eso1737b.jpg"],
    ["UFO Sightings · interactive map","wlouie1/UFO-Sightings","related/ufo-sightings-map.webp"]]) {
    const item = link(name,"https://github.com/" + url,"project");
    const img = node("img");
    img.alt = "";
    img.src = "img/" + image;
    item.prepend(img);
    content.append(item);
  }
  content.append(node("p","ʻOumuamua © ESO/K. Meech et al. · CC BY 4.0. UFO Sightings frame from wlouie1’s demo. Map © OpenStreetMap contributors and CARTO."),
    link("Image sources and terms","https://github.com/bormaxi8080/dow-ufo-archive/blob/main/img/CREDITS.md"));
}
function about() {
  dialogRecord = false;
  const {info} = capture;
  const content = openDialog("About","Reading the archive");
  content.append(node("p","OSINTech collected this independent snapshot from the US Department of War with Oriol Web Crawler v.1. Inclusion here does not verify the event or its cause."),
    node("p","Each row describes a catalogue entry. Multiple entries may refer to one file. Release dates refer to publication. Incident dates can be incomplete or approximate. The timeline uses the first year of a range. Two-digit years fall within the 100 years ending in the capture year. Undated records include blanks and N/A."),
    node("h3","Search and export"),
    node("p","Press / to search. All words must match somewhere in the row. Select formats above the search box. Choices within one filter are combined with OR. Different filters are combined with AND."),
    node("p","Export buttons include all matching rows across pages and preserve the current sort. For the full metadata, including original columns and collection details, use the snapshot below."),
    node("h3","Snapshot · " + dateLabel(info.date)),
    node("p",mirrorCoverage(info) + " Drive hashes describe the indexed copies. External links may change."),
    node("p","Snapshot SHA-256 · " + info.sha256,"hash"));
  const files = node("div",undefined,"actions");
  for (const ext of ["json","csv"]) {
    const a = node("a","↓ Full " + ext.toUpperCase(),"open");
    a.href = "data/" + info.date + "." + ext;
    a.download = info.date + "." + ext;
    files.append(a);
  }
  content.append(files,
    link("Collection and integrity","https://github.com/bormaxi8080/dow-ufo-archive/blob/main/docs/integrity.md"),
    node("h3","Support the archive"),
    link("Support OSINTech on Buy Me a Coffee", $("coffee").href));
}
function csvCell(value) {
  let s = String(value ?? "").trim().replace(/\s+/g," ");
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return /[",]/.test(s) ? '"' + s.replaceAll('"','""') + '"' : s;
}
function serialize(rows,format) {
  if (format === "json") return JSON.stringify(rows,null,2);
  return [fields.join(","),...rows.map(r => fields.map(f => csvCell(r[f])).join(","))].join("\n") + "\n";
}
function download(format) {
  const blob = new Blob([serialize(results,format)],{
    type: format === "json" ? "application/json" : "text/csv;charset=utf-8"
  });
  const a = node("a");
  a.href = URL.createObjectURL(blob);
  a.download = "uap-" + capture.info.date + "-" + results.length + "." + format;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href),30000);
}

$("search").oninput = () => render();
$("sort").onchange = $("mirrored").onchange = () => render();
document.querySelector(".reset").onclick = reset;
$("toggle").onclick = () => {
  const shown = $("filters").classList.toggle("shown");
  $("toggle").setAttribute("aria-expanded",String(shown));
};
$("sources").onclick = guide;
$("about").onclick = about;
function syncRoute() {
  const route = resolveRoute(snapshots, location.href);
  const index = route.index < 0 ? 0 : route.index;
  if (capture !== snapshots[index]) {
    $("snapshot").value = String(index);
    selectSnapshot();
  }
  $("route-status").textContent = route.error;
  $("route-status").hidden = !route.error;
  if (route.record) showRecord(route.record);
  else if (dialogRecord && $("detail").open) {
    dialogRecord = false;
    $("detail").close();
  }
}
function dismissDialog() {
  const wasRecord = dialogRecord;
  dialogRecord = false;
  $("detail").close();
  if (wasRecord && new URL(location.href).searchParams.has("record")) {
    if (history.state?.archiveRecord === true) history.back();
    else {
      const url = clearRecordURL(location.href);
      try { history.replaceState(null, "", url); }
      catch { location.href = url; }
    }
  }
}
document.addEventListener("click", e => {
  const a = e.target.closest?.("a[data-record-link]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  if (!new URL(a.href).searchParams.has("record")) return;
  e.preventDefault();
  if (a.href !== location.href) {
    try { history.pushState({ archiveRecord: true }, "", a.href); }
    catch { location.href = a.href; return; }
  }
  syncRoute();
});
window.addEventListener("popstate", syncRoute);
$("close").onclick = dismissDialog;
$("detail").addEventListener("cancel", e => { e.preventDefault(); dismissDialog(); });
$("detail").onclick = e => { if (e.target === $("detail")) dismissDialog(); };
$("csv").onclick = () => download("csv");
$("json").onclick = () => download("json");
document.addEventListener("keydown",e => {
  if (e.key === "/" && !$("detail").open && e.target !== $("search") && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    $("search").focus();
  }
});
snapshots.forEach((s,i) => $("snapshot").add(new Option(dateLabel(s.info.date), String(i))));
$("snapshot").disabled = snapshots.length === 1;
$("snapshot").onchange = () => {
  const url = new URL(clearRecordURL(location.href));
  url.searchParams.set("snapshot", snapshots[Number($("snapshot").value)].info.date);
  history.replaceState(null, "", url.href);
  selectSnapshot();
  syncRoute();
};
syncRoute();
window.ArchiveCarousel.initCarousel(featured, recordURL);
