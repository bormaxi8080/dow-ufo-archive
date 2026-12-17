const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { recordURL, clearRecordURL, resolveRoute, readSelection, selectionURL } = require("../web/navigation.js");
const { wrapIndex, canAutoplay } = require("../web/carousel.js");
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../web/data.js"), "utf8"), context);
const { snapshots, featured } = context.window.ARCHIVE;
const base = "https://bormaxi8080.github.io/dow-ufo-archive/";

test("a shared result URL round-trips repeated filters, punctuation and sort order", () => {
  const state = {q:'"A+B" & C #2', field:"summary", location:"East China Sea", date:"release",
    from:"2026-05-08", to:"2026-05-22", drive:true, related:true, sort:"title", page:3,
    filters:{agency:["FBI","NASA"], document_kind:["image","pdf"], release_date:["5/8/26"], decade:["2020s"]}};
  const href = selectionURL(base+"?utm_source=docs&record=old&agency=old#related", "2026-06-05", state);
  assert.deepEqual(readSelection(href),state);
  const url = new URL(href);
  assert.equal(url.searchParams.get("utm_source"),"docs");
  assert.equal(url.searchParams.has("record"),false);
  assert.equal(url.hash,"#catalogue");
  assert.deepEqual(readSelection(recordURL(href,"2026-06-05","other")),state);
  assert.deepEqual(readSelection(selectionURL(href,"2026-06-05",{})),readSelection(base));
});
test("gallery links preserve view, selection and open record across reloads", () => {
  const state = readSelection(base + "?type=video&type=pdf&page=2&q=report#gallery");
  assert.equal(state.gallery,true);
  const results = selectionURL(base, "2026-06-05", state);
  const open = recordURL(results, "2026-06-05", "R1");
  assert.equal(new URL(open).hash, "#gallery");
  assert.deepEqual(readSelection(open),state);
  assert.equal(clearRecordURL(open), results);
  assert.equal(new URL(selectionURL(open,"2026-06-05", {})).hash, "#catalogue");
});

for (const [date, expected] of [["2026-06-05", 77 + 122 + 14], ["2026-12-17", 136 + 416 + 30]]) {
  test("all media previews resolve to local assets for " + date, () => {
    const {posters, pages} = context.window.ARCHIVE;
    const edition = snapshots.find(s => s.info.date === date);
    const previews = new Set();
    for (const r of edition.rows) {
      if (r.document_kind === "audio") continue;
      const file = edition.files[r.download_path.split("/").pop()];
      const id = new URL(file.url).pathname.split("/")[3];
      let path;
      if (r.document_kind === "video") path = posters[r.dvids_video_id];
      if (r.document_kind === "pdf") path = pages[id];
      if (r.document_kind === "image") path = [...featured.slides,...featured.record_previews]
        .find(p => p.source_sha256 === file.sha256 && p.record_id === r.id)?.preview;
      assert.ok(path, r.id);
      const header = fs.readFileSync(require("node:path").join(__dirname,"..",path)).subarray(0,12);
      if (r.document_kind === "video") assert.equal(header.readUInt16BE(),0xffd8);
      else assert.equal(header.toString("ascii",8,12),"WEBP");
      previews.add(path);
    }
    assert.equal(previews.size, expected);
  });
}

const explore = require("../web/explore.js");
const sample = snapshots.find(s => s.info.date === "2026-06-05");

test("analysis views survive shared results and record links", () => {
  for (const view of ["map","timeline","statistics","updates"]) {
    const state = readSelection(base + "?location=Syria&sort=newest&page=2#" + view);
    assert.equal(state.view,view);
    const url = selectionURL(base,sample.info.date,state);
    const record = recordURL(url,sample.info.date,"one");
    assert.deepEqual(readSelection(record),state);
    assert.equal(clearRecordURL(record),url);
    assert.equal(new URL(record).hash,"#"+view);
  }
  assert.equal(readSelection(base+"#unknown").view,undefined);
});
test("map clusters cover each named region once and leave unmapped records visible", () => {
  const locations = explore.counts(sample.rows,r =>
    !r.incident_location || r.incident_location === "N/A" ? "Unknown" : r.incident_location);
  const groups = {};
  for (const [place,n] of locations) {
    const key = explore.locationGroup(place);
    groups[key] = (groups[key] || 0) + n;
  }
  assert.deepEqual(groups,{"On map":112,Space:15,Unknown:52,"Other areas":43});
  for (const width of [240,340,800,1200]) {
    const pins = explore.clusters(locations,width,width/2,{zoom:1,lon:0,lat:0});
    assert.equal(pins.reduce((n,p)=>n+p.total,0),112);
    assert.equal(new Set(pins.flatMap(p=>p.places.map(([name])=>name))).size,36);
    for (const pin of pins) {
      assert.ok(pin.x>=20 && pin.x<=width-20 && pin.y>=20 && pin.y<=width/2-20);
      assert.ok(pins.every(p=>pin===p || Math.hypot(pin.x-p.x,pin.y-p.y)>=42));
    }
  }
});
test("incident sorting respects source periods and keeps all undated rows last", () => {
  for (const descending of [false,true]) {
    const rows = [...sample.rows].sort(explore.incidentOrder(sample.incidents,descending));
    const starts = rows.map(r=>sample.incidents[r.id]?.[0]);
    assert.equal(starts[0].slice(0,4),descending ? "2026" : "1945");
    assert.ok(starts.slice(157).every(d=>!d));
    assert.ok(starts.slice(0,157).every(Boolean));
    assert.deepEqual(starts.slice(0,157),starts.slice(0,157).sort((a,b)=>descending?b.localeCompare(a):a.localeCompare(b)));
  }
});
test("selection totals deduplicate file bytes without losing either source record", () => {
  const summarize = rows => explore.summary(rows,sample,r=>r.download_path.split("/").pop());
  assert.deepEqual(summarize(sample.rows),{files:221,bytes:8326445344,missing:0,dated:157,linked:59});
  const pair = sample.rows.filter(r=>r.dvids_video_id==="1007720");
  assert.equal(pair.length,2);
  assert.equal(summarize(pair).files,1);
  assert.equal(summarize(pair).bytes,32245123);
  assert.deepEqual(summarize([]),{files:0,bytes:0,missing:0,dated:0,linked:0});
  assert.equal(summarize([{id:"other",download_path:"other.pdf",download_bytes:null}]).missing,1);
});
test("reviewed comparisons take precedence over the initial release badges",()=>{
  const {labels}=require("../web/updates.js");
  const initial=labels(sample.rows,undefined,"5/22/26");
  assert.equal(initial.size,64);
  assert.ok([...initial.values()].every(v=>v==="NEW"));
  assert.equal(labels(sample.rows,[],"5/22/26").size,0);
  const badges=labels(sample.rows,[{id:"A",status:"Added"},{id:"B",status:"Modified"},{id:"C",status:"Removed"}]);
  assert.deepEqual([...badges],[["A","NEW"],["B","UPDATED"]]);
});

test("bad page numbers use the first page", () => {
  for (const page of ["-1","NaN","0","2.5","1e100"]) assert.equal(readSelection(base+"?page="+page).page,1);
});
test("every record has an exact round-trip permalink", () => {
  let count=0;
  for (const snapshot of snapshots) for (const row of snapshot.rows) {
    const url=recordURL(base, snapshot.info.date, row.id);
    const resolved=resolveRoute(snapshots,url);
    assert.equal(resolved.record,row);
    assert.equal(resolved.error,"");
    assert.equal(new URL(url).searchParams.get("record"),row.id);
    count++;
  }
  assert.ok(count >= 222);
});
test("featured links point only to image records", () => {
  assert.equal(featured.slides.length,7);
  for (const slide of featured.slides) {
    const r=resolveRoute(snapshots,recordURL(base,slide.snapshot,slide.record_id));
    assert.equal(r.record.document_kind,"image");
    assert.equal(r.record.title,slide.title);
  }
});
test("record links preserve unrelated parameters, remove stale hash", () => {
  const url=new URL(recordURL(base+"?mode=research#catalogue","2026-06-05","ID + & #"));
  assert.equal(url.searchParams.get("mode"),"research");
  assert.equal(url.searchParams.get("record"),"ID + & #");
  assert.equal(url.hash,"");
  const clear=new URL(clearRecordURL(url.href));
  assert.equal(clear.searchParams.has("record"),false);
  assert.equal(clear.searchParams.get("snapshot"),"2026-06-05");
});
test("invalid records and snapshots are distinguished from home", () => {
  assert.equal(resolveRoute(snapshots,base).record,null);
  assert.equal(resolveRoute(snapshots,base).error,"");
  assert.match(resolveRoute(snapshots,base+"?record=missing").error,/Record not found/);
  assert.match(resolveRoute(snapshots,base+"?snapshot=missing").error,/Snapshot not found/);
});
test("same record ID in different snapshots resolves to the exact edition", () => {
  const editions = [{info:{date:"A"},rows:[{id:"x",title:"first"}]},
                    {info:{date:"B"},rows:[{id:"x",title:"second"}]}];
  assert.equal(resolveRoute(editions,recordURL(base,"B","x")).record.title,"second");
});
test("slideshow wraps both ways", () => {
  assert.equal(wrapIndex(-1,7),6);
  assert.equal(wrapIndex(7,7),0);
  assert.equal(wrapIndex(15,7),1);
});
test("autoplay stops for each pause condition", () => {
  const state={paused:false,hovered:false,focused:false,hidden:false,dialogOpen:false,count:7};
  assert.equal(canAutoplay(state),true);
  for (const key of ["paused","hovered","focused","hidden","dialogOpen"])
    assert.equal(canAutoplay({...state,[key]:true}),false,key);
  assert.equal(canAutoplay({...state,count:1}),false);
});
