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
