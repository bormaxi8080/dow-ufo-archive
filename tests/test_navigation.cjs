const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { recordURL, clearRecordURL, resolveRoute } = require("../web/navigation.js");
const { wrapIndex, canAutoplay } = require("../web/carousel.js");
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../web/data.js"), "utf8"), context);
const { snapshots, featured } = context.window.ARCHIVE;
const base = "https://bormaxi8080.github.io/dow-ufo-archive/";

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
