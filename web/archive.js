"use strict";
const { snapshots, sources, fields, featured } = window.ARCHIVE;
const { recordURL, clearRecordURL, resolveRoute, readSelection, selectionURL } = window.ArchiveNavigation;
const $ = id => document.getElementById(id);
const kinds = {
  pdf: ["PDF", "var(--lime)"], video: ["Video", "var(--video)"],
  image: ["Image", "var(--image)"], audio: ["Audio", "var(--audio)"]
};
const pageSize = 12;
const media = window.ArchiveMedia({node, button, link, featured, dialog:$("detail"),
  posters:window.ARCHIVE.posters, pages:window.ARCHIVE.pages});
let galleryMode = false, view = "", currentRecord = null;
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
let capture, page = 1, results, searchIndex, dialogRecord = false, currentSelection;
const controls = {q:"search", field:"field", location:"location", date:"date-field", from:"from", to:"to", sort:"sort"};
const normal = value => String(value ?? "").toLowerCase().trim().replace(/\s+/g, " ");

const explore = window.ArchiveExplore.create({
  node, button, known, basename, kinds, decade, released, dateLabel,
  selectPlace(place) {
    $("location").value = place;
    render();
    $("active").lastChild?.focus({preventScroll:true});
  },
  selectFacet(key,value) {
    const clear = filters[key].size === 1 && filters[key].has(value);
    filters[key].clear();
    if (!clear) filters[key].add(value);
    render();
    $("analysis").focus({preventScroll:true});
  },
  jump(index) {
    render(Math.floor(index / pageSize) + 1);
    const item = $("rows").children[index % pageSize];
    item.focus({preventScroll:true});
    item.scrollIntoView({block:"center"});
  }
});

const updates = window.ArchiveUpdates.create({
  node, button, dateLabel, released, recordURL, csvCell, download,
  chooseRelease(value) {
    const selected = filters.release_date;
    const clear = selected.size === 1 && selected.has(value);
    selected.clear();
    if (!clear) selected.add(value);
    render();
    $("catalogue").scrollIntoView();
    $("search").focus({preventScroll:true});
  }
});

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
      transform:"rotate(" + i*5 + " 100 100)", stroke:i%6 ? "var(--line)" : "#728382" });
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
  shape("circle",{cx:100,cy:100,r:60,fill:"none",stroke:"var(--line)"});
  shape("text",{x:100,y:105,"text-anchor":"middle",fill:"var(--text)","font-size":37},String(records));
  shape("text",{x:100,y:124,"text-anchor":"middle",fill:"var(--mute)","font-size":10,"letter-spacing":2},"RECORDS");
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
  searchIndex = rows.map(row => {
    const virin = normal(capture.virins[row.id]);
    return {all:[...Object.values(row).map(normal), virin].join("\n"), virin,
      title:normal(row.title), summary:normal(row.summary), id:normal(row.id), dvids:normal(row.dvids_video_id)};
  });
  const places = new Set(rows.map(r => known(r.incident_location)));
  $("location").replaceChildren(new Option("All locations",""));
  for (const place of [...places].sort((a,b) => a.localeCompare(b, "en"))) {
    $("location").add(new Option(place,place));
  }
  $("linked-count").textContent = Object.keys(capture.related).length;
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
  return restoreSelection(readSelection(location.href));
}
function restoreSelection(state) {
  galleryMode = Boolean(state.gallery);
  document.body.classList.toggle("gallery-view", galleryMode);
  view = state.view || "";
  document.body.classList.toggle("exploring",Boolean(view) && view !== "updates");
  document.body.classList.toggle("updating",view === "updates");
  document.body.classList.toggle("chronology",view === "timeline");
  $("featured").hidden = galleryMode || Boolean(view);
  $("catalogue").setAttribute("aria-label", galleryMode ? "Media gallery" : "Catalogue");
  for (const id of ["gallery-link","list-link","explore-link","updates-link"]) $(id).removeAttribute("aria-current");
  const tab = view === "updates" ? "updates-link" : view ? "explore-link" : galleryMode ? "gallery-link" : "list-link";
  $(tab).setAttribute("aria-current","page");
  for (const tab of document.querySelectorAll(".views a")) {
    if (tab.hash === "#" + view) tab.setAttribute("aria-current","page");
    else tab.removeAttribute("aria-current");
  }
  $("sort").options[0].text = view === "timeline" ? "Incident date ↑" : "Source order";
  $("sort").querySelector('[value="oldest"]').hidden = view === "timeline" && state.sort !== "oldest";
  const warnings = [];
  for (const [param, id] of Object.entries(controls)) {
    const control = $(id);
    control.value = state[param];
    if (control.value !== state[param]) {
      warnings.push(param);
      if (control.tagName === "SELECT") control.selectedIndex = 0;
    }
  }
  $("mirrored").checked = state.drive;
  $("linked").checked = state.related;
  for (const [key, set] of Object.entries(filters)) {
    set.clear();
    const options = new Set(capture.rows.map(row => facet(row,key)));
    for (const value of state.filters[key]) {
      if (options.has(value)) set.add(value);
      else warnings.push(key);
    }
  }
  render(state.page, false);
  currentSelection = resultURL();
  return warnings.length ? "Ignored unavailable filters: " + [...new Set(warnings)].join(", ") + "." : "";
}
function resultURL(base = location.href) {
  const state = {page, filters, view, gallery:galleryMode, drive:$("mirrored").checked, related:$("linked").checked};
  for (const [param, id] of Object.entries(controls)) state[param] = $(id).value;
  return selectionURL(base, capture.info.date, state);
}
function reset() {
  for (const set of Object.values(filters)) set.clear();
  for (const id of Object.values(controls)) {
    if ($(id).tagName === "SELECT") $(id).selectedIndex = 0;
    else $(id).value = "";
  }
  $("mirrored").checked = $("linked").checked = false;
  render();
}
const pdfSearch = window.PdfSearch({node, button, link, normal});
const pdfDigest = row => row.document_kind === "pdf" ? capture.files[basename(row)]?.sha256 : undefined;
let searchRevision = 0;
function filterRows(next, revision) {
  const query = $("search").value.toLowerCase().replace(/[“”]/g, '"');
  const terms = Array.from(query.matchAll(/"([^"]+)"|([^\s"]+)/g), m => normal(m[1] || m[2])).filter(Boolean);
  const field = $("field").value, place = $("location").value;
  const from = $("from").value, to = $("to").value;
  if (!pdfSearch.prepare(field,query,terms,()=>{
    if (revision !== searchRevision) return;
    render(next,false);
    if (dialogRecord && $("detail").open && currentRecord) showRecord(currentRecord);
  })) return [];
  const byRelease = $("date-field").value === "release";
  const selected = Object.entries(filters).filter(([,set]) => set.size);
  const rows = capture.rows.filter((r,i) => {
    if (place && known(r.incident_location) !== place) return false;
    if ($("linked").checked && !Object.hasOwn(capture.related, r.id)) return false;
    if (from || to) {
      const range = byRelease ? [released(r.release_date), released(r.release_date)] : capture.incidents[r.id];
      if (!range || (from && range[1] < from) || (to && range[0] > to)) return false;
    }
    return pdfSearch.matches(field, searchIndex[i], pdfDigest(r), terms) &&
      selected.every(([key,set]) => set.has(facet(r,key))) &&
      (!$("mirrored").checked || Object.hasOwn(capture.files,basename(r)));
  });
  const sort = $("sort").value;
  if (sort === "oldest" || sort === "newest" || (view === "timeline" && sort === "source")) {
    rows.sort(window.ArchiveExplore.incidentOrder(capture.incidents,sort === "newest"));
  }
  if (names[sort]) rows.sort((a,b) => a[sort].localeCompare(b[sort], "en"));
  if (sort === "latest" || sort === "earliest") rows.sort((a,b) =>
    released(a.release_date).localeCompare(released(b.release_date)) * (sort === "latest" ? -1 : 1));
  return rows;
}
function render(next = 1, save = true) {
  const from = $("from").value, to = $("to").value;
  const reversed = from && to && from > to;
  $("range-note").textContent = $("date-field").value === "release" ?
    "Both dates are inclusive." : "Approximate dates match if their period overlaps the range.";
  $("to").setAttribute("aria-invalid", String(Boolean(reversed)));
  const mode = $("field").value;
  $("pdf-toggle").setAttribute("aria-pressed", String(mode==="text"));
  $("pdf-help").textContent = mode==="text" ? 'Match all words in one PDF or quote a phrase.' :
    mode==="full" ? "Catalogue fields and PDF pages" :
    mode==="phrase" ? "Consecutive words in a catalogue field or on one PDF page" :
    capture.info.by_kind.pdf+" documents · Text layers and OCR";
  $("pdf-status").textContent = "";
  searchRevision++;
  results = reversed ? [] : filterRows(next, searchRevision);
  const total = results.length;
  const pages = Math.ceil(total/pageSize);
  page = Math.max(1, Math.min(next, pages));
  $("share-status").textContent = "";
  $("share-url").hidden = true;
  $("share").disabled = Boolean(reversed);
  if (save) {
    currentSelection = resultURL();
    $("route-status").hidden = true;
    try { history.replaceState(null, "", currentSelection); }
    catch { /* Local file browsers may restrict URL updates. Copy link still works. */ }
  }
  $("count").textContent = total + (total === 1 ? " record" : " records");
  $("show-results").textContent = "Show " + $("count").textContent;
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
  if ($("location").value) $("active").append(button($("location").value + " ×", () => {
    $("location").value = "";
    render();
  }));
  if (from || to) {
    const label = $("date-field").value === "release" ? "Released" : "Incident";
    $("active").append(button(label + " · " + (from || "…") + " – " + (to || "…") + " ×", () => {
      $("from").value = $("to").value = "";
      render();
    }));
  }
  if ($("linked").checked) $("active").append(button("Has related records ×", () => {
    $("linked").checked = false;
    render();
  }));
  updates.render(capture,view === "updates",filters.release_date);
  explore(view === "updates" ? "" : view,results,capture);
  $("rows").replaceChildren();
  $("pages").replaceChildren();
  $("pages").hidden = !total;
  if (!total && $("pdf-status").textContent) {
    $("count").textContent = "Searching…";
    return;
  }
  if (!total) {
    const empty = node("p", reversed ? "The start date must be on or before the end date." :
      "No matching records. Try another term or clear your filters.","empty");
    empty.append(button("Clear search and filters",reset,"reset"));
    $("rows").append(empty);
    return;
  }
  const baseURL = resultURL();
  for (const r of results.slice((page-1)*pageSize, page*pageSize)) {
    const el = node("a", undefined, galleryMode ? "media-card" : "columns record");
    el.href = recordURL(baseURL, capture.info.date, r.id);
    el.dataset.recordLink = "";
    const [format,color] = kinds[r.document_kind];
    const pill = node("span",format,"pill");
    pill.style.setProperty("--accent",color);
    if (galleryMode) {
      media.card(el, r, capture.info.date, capture.files[basename(r)], pill, color);
      $("rows").append(el);
      continue;
    }
    if (view === "timeline") {
      const span = capture.incidents[r.id];
      const label = !span ? "Undated" : span[0] === span[1] ? dateLabel(span[0]) : r.incident_date;
      const date = node("span",label,"incident-label");
      const title = node("span",r.title,"name");
      title.append(node("span",r.agency + " · " + known(r.incident_location),"record-meta"));
      el.append(date,pill,title,node("span","›","arrow"));
      $("rows").append(el);
      continue;
    }
    const main = node("span",undefined,"main");
    const title = node("span",r.title,"name");
    const badge = updates.badge(r);
    if (badge) title.prepend(badge);
    const meta = [r.incident_location,r.incident_date].filter(v => known(v) !== "Unknown");
    if (Object.hasOwn(capture.files,basename(r))) meta.push("Drive copy");
    const connections = Object.keys(capture.related[r.id] || {}).length;
    if (connections) meta.push(connections + " related");
    if (meta.length) title.append(node("span",meta.join(" · "),"record-meta"));
    pdfSearch.snippet(title,pdfDigest(r));
    main.append(pill,title);
    el.append(main, node("span",r.agency,"secondary agency"),
      node("span",dateLabel(released(r.release_date)),"secondary"),node("span","›","arrow"));
    $("rows").append(el);
  }
  function move(delta) {
    render(page + delta);
    $(view ? "rows" : "catalogue").scrollIntoView();
    $("rows").firstChild.focus({preventScroll:true});
  }
  const prev = button("← Previous", () => move(-1));
  const more = button("Next →", () => move(1));
  prev.disabled = page === 1;
  more.disabled = page === pages;
  $("pages").append(prev,node("span","Page " + page + " of " + pages),more);
}
function openDialog(category,title) {
  media.stop();
  $("media-nav").hidden = true;
  $("category").textContent = category;
  const h = node("h2",title);
  h.id = "dialog-title";
  $("content").replaceChildren(h);
  if (!$("detail").open) $("detail").showModal();
  $("detail").scrollTop = 0;
  return $("content");
}
function appendRelated(content, actions, row) {
  const links = capture.related[row.id];
  if (!links) return;
  const records = capture.rows.filter(r => Object.hasOwn(links, r.id));
  const heading = node("h3", "Related records · " + records.length);
  heading.tabIndex = -1;
  actions.append(button("Related (" + records.length + ") ↓", () => {
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:"start"});
  }, "open"));
  content.append(heading);
  const list = node("ul", undefined, "record-links");
  const baseURL = resultURL();
  for (const target of records) {
    const item = node("li");
    const a = node("a");
    a.href = recordURL(baseURL, capture.info.date, target.id);
    a.dataset.recordLink = "";
    const [format, color] = kinds[target.document_kind];
    const pill = node("span",format,"pill");
    pill.style.setProperty("--accent",color);
    const label = node("span", target.title);
    label.append(node("small", links[target.id] + " · " + target.agency));
    a.append(pill,label,node("span","›","arrow"));
    item.append(a);
    list.append(item);
  }
  content.append(list);
}
function stepRecord(delta) {
  const target = results[results.indexOf(currentRecord) + delta];
  if (!target) return;
  const url = recordURL(resultURL(), capture.info.date, target.id);
  try { history.replaceState(history.state, "", url); }
  catch { location.href = url; return; }
  showRecord(target);
  const control = $(delta < 0 ? "previous-record" : "next-record");
  (control.disabled ? $("close") : control).focus({preventScroll:true});
}
const research = window.ArchiveResearch.create({
  snapshots,node,button,recordURL,openDialog,launcher:$("research")
});
function reuseNotice(content, record) {
  const [review, flags] = window.ARCHIVE_RIGHTS[capture.info.date + "/" + record.id] || [];
  const box = node("aside", undefined, "rights-note");
  let note = "Check the issuing agency and third-party credits before reuse.";
  if (review) {
    box.classList.add("rights-review");
    if (flags.photo_limit) {
      note = "Photo restriction · The source warns against further distribution of photographs. Check page " +
        flags.photo_limit.join(", ") + " before sharing.";
    } else if (flags.photo_credit) {
      note = "Third-party photograph · Check the Reuters credit on page " + flags.photo_credit.join(", ") +
        " and obtain permission where required.";
    } else if (review === "local-authority-review") {
      note = "Local law enforcement record · Check the originating authority’s terms and any privacy restrictions.";
    } else {
      const pages = [...new Set(Object.values(flags).flat())].sort((a,b) => a-b);
      note = "Review possible credit or copyright references on PDF page(s) " + pages.join(", ") +
        ". Search hits need confirmation against the original.";
    }
  }
  box.append(node("span", note + " "), link("Reuse guide", "https://github.com/bormaxi8080/dow-ufo-archive/blob/main/docs/rights.md"));
  content.append(box);
}
function showRecord(r) {
  dialogRecord = true;
  const content = openDialog(kinds[r.document_kind][0] + " / " + r.agency,r.title);
  currentRecord = r;
  research.record(content,r,capture.info.date);
  const index = results.indexOf(r);
  $("media-nav").hidden = index < 0 || results.length < 2;
  $("position").textContent = (index + 1) + " / " + results.length;
  $("previous-record").disabled = index <= 0;
  $("next-record").disabled = index < 0 || index === results.length - 1;
  const copy = capture.files[basename(r)];
  reuseNotice(content, r);
  media.show(content, r, capture.info.date, copy);
  const size = copy?.bytes ?? r.download_bytes;
  const attrs = node("dl");
  for (const [k,v] of [
    ["Incident date",known(r.incident_date)],["Location",known(r.incident_location)],
    ["Released",dateLabel(released(r.release_date))],["File size",size !== "" && size != null ?
       (size / 1e6).toFixed(2) + " MB" : "See shared file"],
    ["VIRIN",capture.virins[r.id]],["DVIDS video ID",r.dvids_video_id]]) {
    if (!v) continue;
    const pair = node("div");
    pair.append(node("dt",k),node("dd",v));
    attrs.append(pair);
  }
  const actions = node("div",undefined,"actions");
  actions.append(link("Source entry",r.detail_url,"open"),link("Original file",r.download_url,"open"));
  if (copy) actions.append(link("Drive copy",copy.url,"open"));
  content.append(attrs,actions);
  if (pdfDigest(r)) pdfSearch.reader(content,r,pdfDigest(r));
  content.append(node("h3","Source summary"), node("p",r.summary || "No summary supplied."));
  appendRelated(content,actions,r);
  content.append(node("h3","Archive reference"),node("p",r.id,"hash"),node("p",r.download_path,"hash"));
  if (copy) content.append(node("p","Drive SHA-256 · " + copy.sha256,"hash"));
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
    ["UFO Sightings · interactive map","wlouie1/UFO-Sightings","related/archive-regions.svg"]]) {
    const item = link(name,"https://github.com/" + url,"project");
    const img = node("img");
    img.alt = image.endsWith(".svg") ? "December archive regions, approximate locations" : "ʻOumuamua among star trails";
    img.src = "img/" + image;
    item.prepend(img);
    content.append(item);
  }
  content.append(node("p","ʻOumuamua © ESO/K. Meech et al. · CC BY 4.0. Our illustration maps regional labels from the December archive on Natural Earth outlines. The linked UFO Sightings project uses a separate dataset."),
    link("Image sources and terms","https://github.com/bormaxi8080/dow-ufo-archive/blob/main/img/CREDITS.md"));
}
function about() {
  dialogRecord = false;
  const {info} = capture;
  const content = openDialog("About","Reading the archive");
  content.append(node("p","OSINTech preserves the US Department of War catalogue. The June 5 snapshot came from Oriol Web Crawler v.1. The December 17 snapshot uses an independent CSV copy from PURSUE UFO Tracker and media links from DVIDS. Inclusion here does not verify the event or its cause."),
    node("p","Each row describes a catalogue entry. Multiple entries may refer to one file. Release dates refer to publication. Incident dates can be incomplete or approximate. The timeline uses the first year of a range. Two-digit years fall within the 100 years ending in the capture year. Undated records include blanks and N/A."),
    node("h3","Rights and redistribution"),
    node("p","Public access and matching checksums do not establish permission to redistribute. Check each record for restrictions on photographs and third-party works."),
    link("Rights register and review guide","https://github.com/bormaxi8080/dow-ufo-archive/blob/main/docs/rights.md"),
    node("h3","Search and export"),
    node("p",'Press / to search. Match all words in any order, or use double quotes for a phrase within one field. Select Document text for PDF pages, All fields to include catalogue fields, or Exact phrase for consecutive words. Select VIRIN or DVIDS ID to search only that identifier.'),
    node("p","Select formats above the search box. Choices within a filter use OR. Different filters use AND. Date ranges include both endpoints. Unknown incident dates are excluded from incident ranges. Copy link saves the snapshot, search, filters, order and page."),
    node("h3","My research"),
    node("p","Bookmark a record or open Notes & collections to organize evidence. My research keeps each snapshot separate. Download a backup before clearing browser data. BibTeX and RIS exports omit personal notes."),
    node("h3","Updates"),
    node("p","NEW marks records added since the previous reviewed snapshot, or the newest release in the first snapshot. UPDATED marks changes to an existing record or its indexed file. Monitoring leads stay separate until reviewed."),
    node("h3","Explore"),
    node("p","Map markers use approximate regions. Choose a location to see the matching records. Timeline counts a range by its first year. Statistics count records by agency, release and format, and each distinct file once for storage."),
    node("h3","Media gallery"),
    node("p","Gallery uses the same filters and order as Catalogue. Use the arrows to browse matches across pages. Photos and video stills are stored locally. Playback and Drive previews require a connection."),
    node("h3","Related records"),
    node("p","Linked document and Source pairing follow references in the original catalogue in either direction. Same file means two entries point to one attachment. A connection does not establish a common cause."),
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
function download(format, rows = results, name = "uap") {
  const blob = new Blob([serialize(rows,format)],{
    type: format === "json" ? "application/json" : "text/csv;charset=utf-8"
  });
  const a = node("a");
  a.href = URL.createObjectURL(blob);
  a.download = name + "-" + capture.info.date + "-" + rows.length + "." + format;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href),30000);
}

document.querySelector(".skip").onclick = e => {
  e.preventDefault();
  $("search").focus();
};
$("pdf-toggle").onclick = () => {
  $("field").value = $("field").value === "text" ? "all" : "text";
  render();
  $("search").focus();
};
$("search").oninput = () => render();
for (const id of ["sort","mirrored","linked","field","location","date-field","from","to"]) {
  $(id).onchange = () => render();
}
$("share").onclick = async () => {
  const url = resultURL(location.protocol === "file:" ? "https://ufo.osintech.dev/" : location.href);
  try {
    await navigator.clipboard.writeText(url);
    $("share-status").textContent = "Link copied.";
    $("share-url").hidden = true;
  } catch {
    $("share-status").textContent = "Copy the selected link to share these results.";
    $("share-url").value = url;
    $("share-url").hidden = false;
    $("share-url").select();
  }
};
document.querySelector(".reset").onclick = reset;
$("toggle").onclick = () => {
  const shown = $("filters").classList.toggle("shown");
  $("toggle").setAttribute("aria-expanded",String(shown));
};
$("show-results").onclick = () => {
  $("toggle").click();
  $("catalogue").scrollIntoView();
  $("toggle").focus({preventScroll:true});
};
$("sources").onclick = guide;
$("about").onclick = about;
function syncRoute() {
  const route = resolveRoute(snapshots, location.href);
  const index = route.index < 0 ? 0 : route.index;
  let warning = "";
  const state = readSelection(location.href);
  if (capture !== snapshots[index]) {
    $("snapshot").value = String(index);
    warning = selectSnapshot();
  } else if (currentSelection !== selectionURL(location.href, capture.info.date, state)) {
    warning = restoreSelection(state);
  }
  $("route-status").textContent = route.error || warning;
  $("route-status").hidden = !(route.error || warning);
  if (route.record) {
    showRecord(route.record);
    $("close").focus({preventScroll:true});
  }
  else if (dialogRecord && $("detail").open) {
    dialogRecord = false;
    media.close();
    $("detail").close();
  }
}
function dismissDialog() {
  media.close();
  const wasRecord = dialogRecord;
  dialogRecord = false;
  $("detail").close();
  if (wasRecord && new URL(location.href).searchParams.has("record")) {
    if (history.state?.archiveDepth) history.go(-history.state.archiveDepth);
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
    try {
      let depth = history.state?.archiveDepth || 0;
      if (dialogRecord && !depth) {
        // A shared record may have no results page in this tab's history.
        const direct = location.href;
        history.replaceState(null, "", resultURL());
        history.pushState({archiveDepth:1}, "", direct);
        depth = 1;
      }
      history.pushState({archiveDepth:depth + 1}, "", a.href);
    }
    catch { location.href = a.href; return; }
  }
  syncRoute();
});
window.addEventListener("popstate", syncRoute);
$("close").onclick = dismissDialog;
$("previous-record").onclick = () => stepRecord(-1);
$("next-record").onclick = () => stepRecord(1);
$("detail").addEventListener("keydown", e => {
  if (!dialogRecord || $("media-nav").hidden || e.defaultPrevented ||
      e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
      e.target.closest("video,audio,iframe,input,select,textarea")) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    stepRecord(e.key === "ArrowLeft" ? -1 : 1);
  }
});
$("detail").addEventListener("cancel", e => {
  e.preventDefault();
  if (!media.exitPhoto()) dismissDialog();
});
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
  const url = selectionURL(location.href, snapshots[Number($("snapshot").value)].info.date, {gallery:galleryMode,view});
  history.replaceState(null, "", url);
  syncRoute();
};
syncRoute();
window.ArchiveCarousel.initCarousel(featured, recordURL);
