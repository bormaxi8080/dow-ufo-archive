const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {blank,validate,keyOf,citation} = require("../web/research.js");
const records = new Map();
for (const date of ["2026-06-05","2026-12-17"]) {
  const snapshot = JSON.parse(fs.readFileSync(path.join(__dirname,"../data",date+".json")));
  for (const row of snapshot.documents) records.set(keyOf(date,row.id),{row,date});
}

test("all citation keys are unique and point to the exact edition",()=>{
  const keys = new Set();
  for (const entry of records.values()) {
    const bib = citation(entry,"bib");
    const key = bib.match(/^@misc\{([\w-]+),/)[1];
    assert.ok(!keys.has(key));
    keys.add(key);
    const url = new URL(bib.match(/url = \{(.*?)\}/)[1]);
    assert.equal(url.searchParams.get("record"),entry.row.id);
    assert.equal(url.searchParams.get("snapshot"),entry.date);
    const ris = citation(entry,"ris");
    assert.ok(ris.includes("UR  - "+url.href+"\r\n"));
    assert.ok(ris.endsWith("ER  - \r\n"));
  }
});

test("export handles text punctuation and uses the release year",()=>{
  const row = {id:"A", title:"A & B: 50% {test}\nTI  - next", agency:"A_B",release_date:"5/8/26"};
  const entry = {row,date:"2026-12-17"};
  assert.ok(citation(entry,"bib").includes("A \\& B: 50\\% \\{test\\}"));
  const ris = citation(entry,"ris");
  assert.equal(ris.match(/^TI  - /gm).length,1);
  assert.ok(ris.includes("DA  - 2026/05/08"));
});

test("backups preserve distinct snapshots and reject invalid keys and duplicate groups",()=>{
  const data=blank();
  const keys=[...records.keys()].filter(k=>k.includes("/DOW-UAP-D042-"));
  assert.equal(keys.length,2);
  data.notes[keys[0]]="Old report";
  data.bookmarks=keys;
  data.collections.push({name:"Cases",keys});
  assert.deepEqual(validate(JSON.parse(JSON.stringify(data)),records),data);
  assert.throws(()=>validate({...data,history:["not-a-record"]},records));
  assert.throws(()=>validate({...data,bookmarks:[keys[0],keys[0]]},records));
  assert.throws(()=>validate({...data,collections:[...data.collections,{name:"cases",keys}]},records));
  assert.throws(()=>validate({...data,notes:{constructor:"not a record"}},records));
});
