const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

test("PDF search spans pages for words but keeps phrases on one page", async () => {
  const window = {};
  const note = {};
  const document = {
    getElementById:()=>note, createElement:()=>({}),
    head:{append:script=>{
      window.PDF_PAGES = {first:[{text:"Project\nBLUE BOOK"},{text:"Nevada"}]};
      script.onload();
    }}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../web/pdf-search.js"),"utf8"),{window,document});
  const normal = s=>s.toLowerCase().trim().replace(/\s+/g," ");
  const search = window.PdfSearch({normal});
  const meta = {all:"classified report"};
  const words = ["blue","nevada"];
  assert.equal(search.prepare("all","blue",["blue"]),true);
  assert.equal(window.PDF_PAGES,undefined);
  await new Promise(done=>search.prepare("text","blue nevada",words,done));
  function matches(field,terms,key="first") {
    search.prepare(field,terms.join(" "),terms);
    return search.matches(field,meta,key,terms);
  }
  assert.ok(matches("text",words));
  assert.ok(matches("phrase",["project","blue","book"]));
  assert.ok(!matches("phrase",["book","nevada"]));
  assert.ok(matches("full",["classified","nevada"]));
  assert.ok(!matches("text",["classified"]));
  assert.ok(!matches("text",["blue"],"other"));
  assert.ok(!matches("all",["blue"]));
});
