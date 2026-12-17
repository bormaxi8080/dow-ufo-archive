/* Research data never travels with catalogue links or bibliographic exports. */
(function(root) {
  "use strict";
  const storageKey = "dow-ufo-archive.research.v1";
  const site = "https://bormaxi8080.github.io/dow-ufo-archive/";
  const blank = () => ({version:1, bookmarks:[], notes:{}, collections:[], history:[], tracking:true});
  const keyOf = (date,id) => date + "/" + id;
  const clean = text => text.replace(/\s+/g," ").trim();
  const tex = text => clean(text).replace(/[\\{}%&#_$^~]/g, c =>
    ({"\\":"\\textbackslash{}","^":"\\textasciicircum{}","~":"\\textasciitilde{}"})[c] || "\\"+c);

  function citation({row,date}, format) {
    const [m,d,y] = row.release_date.split("/");
    const year = y.length===2 ? "20"+y : y;
    const day = [year,m.padStart(2,"0"),d.padStart(2,"0")].join("/");
    const url = new URL(site);
    url.searchParams.set("snapshot",date);
    url.searchParams.set("record",row.id);
    const id = "UAP-"+date+"-"+row.id;
    if (format==="ris") return [
      "TY  - GEN","ID  - "+id,"TI  - "+clean(row.title),"AU  - "+clean(row.agency),
      "PY  - "+year,"DA  - "+day,"UR  - "+url.href,
      "N1  - UFO / UAP Archive, snapshot "+date+". Source: "+row.detail_url,"ER  - "
    ].join("\r\n")+"\r\n";
    return "@misc{"+id.replace(/[^a-zA-Z0-9_-]/g,"-")+",\n"+
      "  author = {{"+tex(row.agency)+"}},\n  title = {{"+tex(row.title)+"}},\n"+
      "  year = {"+year+"},\n  url = {"+url.href+"},\n"+
      "  note = {UFO / UAP Archive, released "+day+", snapshot "+date+"}\n}\n";
  }

  function validate(value, records) {
    const list = a => Array.isArray(a) && new Set(a).size===a.length && a.every(k=>records.has(k));
    const names = new Set();
    if (value?.version!==1 || typeof value.tracking!=="boolean" || !list(value.bookmarks) ||
        !list(value.history) || value.history.length>100 ||
        !value.notes || typeof value.notes!=="object" || Array.isArray(value.notes) ||
        !Object.entries(value.notes).every(([k,v])=>records.has(k) && typeof v==="string") ||
        !Array.isArray(value.collections)) throw Error("Invalid research backup or unknown snapshot.");
    for (const item of value.collections) {
      if (typeof item?.name!=="string" || !item.name.trim() || item.name.length>80 ||
          names.has(item.name.toLowerCase()) || !list(item.keys)) throw Error("Invalid collection.");
      names.add(item.name.toLowerCase());
    }
    return value;
  }

  function create({snapshots,node,button,recordURL,openDialog,launcher}) {
    const records = new Map();
    for (const {info,rows} of snapshots) {
      for (const row of rows) records.set(keyOf(info.date,row.id),{date:info.date,row});
    }
    let state = blank(), original = null, warning = "";
    const status = node("p","","research-status");
    status.setAttribute("role","status");
    function read() {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw!==original) {
          state = raw===null ? blank() : validate(JSON.parse(raw),records);
          original = raw;
        }
      } catch {
        warning = "Browser storage unavailable or unreadable. Changes are in memory only. Download a backup before leaving.";
      }
    }
    function update(message="") {
      launcher.textContent = "My research" + (state.bookmarks.length ? " · "+state.bookmarks.length : "");
      status.textContent = warning || message;
    }
    function save(message) {
      if (!warning) {
        try {
          if (localStorage.getItem(storageKey)!==original) throw Error("Another tab changed the library");
          const next = JSON.stringify(state);
          localStorage.setItem(storageKey,next);
          original = next;
        } catch {
          warning = "Could not save changes. Storage may be full or another tab changed the library. Back up this session before reloading.";
        }
      }
      update(message);
    }
    read();
    update();
    function download(name,body,type) {
      const a=node("a");
      a.href=URL.createObjectURL(new Blob([body],{type}));
      a.download=name;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
    const action = (label,fn)=>button(label,fn,"open");
    function citations(keys) {
      const box=node("div",undefined,"actions cite");
      box.append(node("span","Cite"));
      for (const [label,ext] of [["BibTeX","bib"],["RIS","ris"]]) {
        box.append(action(label,()=>download("uap-"+keys.length+"."+ext,
          keys.map(k=>citation(records.get(k),ext)).join("\r\n"),"text/plain;charset=utf-8")));
      }
      return box;
    }
    function toggle(keys,key) {
      const i=keys.indexOf(key);
      if (i<0) keys.unshift(key);
      else keys.splice(i,1);
    }
    function naming(parent,done,collection) {
      const form=node("form",undefined,"actions");
      const input=node("input");
      input.placeholder="Collection name";
      input.setAttribute("aria-label","Collection name");
      input.maxLength=80;
      input.required=true;
      input.value=collection?.name || "";
      form.append(input,node("button",collection?"Rename":"Create collection","open"));
      form.onsubmit=e=>{
        e.preventDefault();
        const name=input.value.trim();
        if (!name || state.collections.some(c=>c!==collection && c.name.toLowerCase()===name.toLowerCase())) {
          update("Choose a unique collection name.");
          return;
        }
        const item=collection || {keys:[]};
        item.name=name;
        if (!collection) state.collections.push(item);
        input.value="";
        done(item);
      };
      parent.append(form);
    }

    function record(parent,row,date) {
      if (!warning) read();
      const key=keyOf(date,row.id);
      if (state.tracking && state.history[0]!==key) {
        state.history=[key,...state.history.filter(k=>k!==key)].slice(0,100);
        save();
      }
      const box=node("section",undefined,"research");
      const tools=node("div",undefined,"actions");
      const star=action("",()=>{
        toggle(state.bookmarks,key);
        save(state.bookmarks.includes(key)?"Bookmarked":"Bookmark removed");
        paint();
      });
      function paint() {
        const on=state.bookmarks.includes(key);
        star.textContent=on?"Bookmarked":"Bookmark";
        star.setAttribute("aria-pressed",String(on));
      }
      paint();
      const panel=node("div",undefined,"research-editor");
      panel.hidden=true;
      const edit=action("Notes & collections",()=>{
        panel.hidden=!panel.hidden;
        edit.setAttribute("aria-expanded",String(!panel.hidden));
        if (!panel.hidden) note.focus({preventScroll:true});
      });
      edit.setAttribute("aria-expanded","false");
      const note=node("textarea");
      note.placeholder="Add a private research note…";
      note.setAttribute("aria-label","Research note");
      note.rows=4;
      note.value=state.notes[key] || "";
      note.oninput=()=>{
        if (note.value.trim()) state.notes[key]=note.value;
        else delete state.notes[key];
        save("Saved in this browser");
      };
      const choices=node("div",undefined,"collection-choices");
      function draw() {
        choices.replaceChildren();
        for (const group of state.collections) {
          const label=node("label"), check=node("input");
          check.type="checkbox";
          check.checked=group.keys.includes(key);
          check.onchange=()=>{toggle(group.keys,key);save("Collection updated");};
          label.append(check,group.name);
          choices.append(label);
        }
      }
      draw();
      panel.append(node("small","Notes save automatically in this browser."),note,node("strong","Collections"),choices);
      naming(panel,item=>{item.keys.push(key);draw();save("Collection created and record added");});
      tools.append(star,edit,citations([key]));
      update();
      box.append(tools,panel,status);
      parent.append(box);
    }

    function library(tab="Bookmarks",group=null) {
      if (!warning) read();
      const parent=openDialog("Research tools","My research");
      const box=node("section",undefined,"research");
      parent.append(box);
      const tabs=node("div",undefined,"actions");
      for (const name of ["Bookmarks","Collections","Notes","History"]) {
        const b=action(name,()=>library(name));
        b.setAttribute("aria-pressed",String(name===tab));
        tabs.append(b);
      }
      box.append(tabs,status);
      update();
      let keys=state.bookmarks;
      if (tab==="Collections") {
        if (!state.collections.includes(group)) group=null;
        if (!group) {
          naming(box,item=>{save();library(tab,item);});
          for (const item of state.collections) {
            box.append(button(item.name+" · "+item.keys.length,()=>library(tab,item),"research-group"));
          }
          keys=null;
        } else {
          box.append(node("h3",group.name));
          naming(box,()=>{save();library(tab,group);},group);
          box.append(action("Delete collection",()=>{
            if (!confirm("Delete this collection? Notes and bookmarks will stay.")) return;
            state.collections.splice(state.collections.indexOf(group),1);
            save(); library(tab);
          }));
          keys=group.keys;
        }
      }
      if (tab==="Notes") keys=Object.keys(state.notes);
      if (tab==="History") {
        keys=state.history;
        const bar=node("div",undefined,"actions");
        bar.append(action(state.tracking?"Pause history":"Resume history",()=>{
          state.tracking=!state.tracking;
          save(); library(tab);
        }),action("Clear history",()=>{
          if (confirm("Clear viewing history in this browser?")) {
            state.history=[]; save(); library(tab);
          }
        }));
        box.append(node("small","Last 100 distinct records viewed, newest first."),bar);
      }
      if (keys) {
        if (keys.length) box.append(citations(keys));
        else box.append(node("p",{
          Bookmarks:"Open a record and select Bookmark to keep it here.",
          Notes:"Open Notes & collections in a record to write your first note.",
          Collections:"Add records using Notes & collections in a record.",
          History:"No records in your viewing history."
        }[tab]));
        for (const key of keys) {
          const {date,row}=records.get(key);
          const item=node("div",undefined,"research-item");
          const a=node("a",row.title);
          a.href=recordURL(location.href.split(/[?#]/)[0],date,row.id);
          a.dataset.recordLink="";
          item.append(node("small",row.agency+" · Snapshot "+date),a);
          if (state.notes[key]) item.append(node("p",state.notes[key]));
          item.append(action(tab==="Notes"?"Delete note":"Remove",()=>{
            if (tab==="Notes") {
              if (!confirm("Delete this note?")) return;
              delete state.notes[key];
            } else toggle(keys,key);
            save(); library(tab,group);
          }));
          box.append(item);
        }
      }
      const file=node("input");
      file.type="file"; file.accept=".json"; file.hidden=true;
      file.onchange=async()=>{
        try {
          const backup=validate(JSON.parse(await file.files[0].text()),records);
          if (!confirm("Replace this browser’s research data with the backup?")) return;
          state=backup; save(); library();
          update("Backup restored");
        } catch { update("Cannot restore this backup. Check the file and snapshot versions."); }
      };
      const footer=node("div",undefined,"research-footer");
      const bar=node("div",undefined,"actions");
      bar.append(action("Download backup",()=>download("uap-research.json",JSON.stringify(state,null,2),"application/json")),
        action("Restore backup",()=>{file.value="";file.click();}),file);
      footer.append(node("small","Stored only in this browser. Backups include notes and history. Save one before clearing site data or switching devices."),bar);
      box.append(footer);
    }
    launcher.onclick=()=>library();
    return {record};
  }
  const api={create,blank,validate,keyOf,citation};
  if (typeof module!=="undefined") module.exports=api;
  else root.ArchiveResearch=api;
})(globalThis);
