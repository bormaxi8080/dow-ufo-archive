/* Load a local script instead of fetch so file:// copies work too. */
"use strict";
window.PdfSearch = function ({node, button, link, normal}) {
  let pending, index, terms = [];
  const hits = new Map();
  const note = document.getElementById("pdf-status");
  function load() {
    if (!pending) pending = new Promise((resolve,reject) => {
      const script = document.createElement("script");
      script.src = "web/pdf-index.js";
      script.onload = () => {
        index = window.PDF_PAGES;
        if (!index) return script.onerror();
        resolve();
      };
      script.onerror = () => {
        pending = undefined;
        script.remove();
        reject(new Error("PDF index unavailable. Check web/pdf-index.js and retry."));
      };
      document.head.append(script);
    });
    return pending;
  }

  function prepare(field, query, words, refresh) {
    hits.clear();
    note.textContent = "";
    const enabled = ["text","full","phrase"].includes(field);
    terms = enabled ? [...new Set(words)] : [];
    if (field === "phrase") terms = [normal(query.replace(/^"|"$/g,""))].filter(Boolean);
    if (!terms.length || index) return true;
    note.textContent = "Loading searchable PDF text…";
    load().then(refresh, e => {
      if (note.textContent) {
        note.textContent = e.message;
        document.getElementById("count").textContent = "Search unavailable";
      }
    });
    return false;
  }

  function matches(field, metadata, digest, words) {
    if (Object.hasOwn(metadata,field)) {
      return words.every(w => metadata[field].includes(w));
    }
    const pages = index?.[digest];
    if (!terms.length) return field !== "text" || Boolean(digest);
    const needed = new Set(terms.filter(w => field === "text" || !metadata.all.includes(w)));
    if (!pages) return !needed.size;
    let first;
    for (let i=0; i<pages.length; i++) {
      const page = pages[i];
      const value = page.lower ??= normal(page.text);
      for (const term of terms) {
        const position = value.indexOf(term);
        if (position < 0) continue;
        needed.delete(term);
        first ??= {i,position};
      }
      if (first && !needed.size) break;
    }
    if (!needed.size && first) hits.set(digest,first);
    return !needed.size;
  }

  function highlight(box, text, words) {
    if (!words.length) { box.textContent = text; return; }
    const lower = text.toLowerCase();
    let start = 0;
    while (start < text.length) {
      let offset = text.length, size = 0;
      for (const word of words) {
        const at = lower.indexOf(word,start);
        if (at >= 0 && at < offset) { offset = at; size = word.length; }
      }
      box.append(text.slice(start,offset));
      if (size) box.append(node("mark",text.slice(offset,offset+size)));
      start = offset + size;
    }
  }

  function snippet(title,digest) {
    const hit = hits.get(digest);
    if (!hit) return;
    const text = index[digest][hit.i].text.trim().replace(/\s+/g," ");
    const start = Math.max(0,hit.position-60);
    const box = node("span",undefined,"pdf-snippet");
    box.append(node("b","Page "+(hit.i+1)+" · "));
    highlight(box,(start ? "…" : "") + text.slice(start,start+175) + (text.length>start+175 ? "…" : ""),terms);
    title.append(box);
  }

  function reader(content, row, digest) {
    const box = node("section",undefined,"pdf-reader");
    const open = button("View text",show,"open");
    const words = [...terms];
    box.append(open);
    content.append(box);
    async function show() {
      open.disabled = true;
      open.textContent = "Loading text…";
      try {
        await load();
        if (!box.isConnected) return;
        const pages = index[digest];
        if (!pages) throw new Error("No text index for this edition.");
        const found = [];
        const strings = pages.map(p => p.text.trim().replace(/\s+/g," "));
        if (words.length) strings.forEach((s,i) => {
          if (words.some(w => s.toLowerCase().includes(w))) found.push(i);
        });
        let current = found[0] ?? 0;
        const text = node("div",undefined,"page-text");
        text.tabIndex = 0;
        text.setAttribute("aria-label","Extracted PDF text");
        const status = node("span");
        status.setAttribute("aria-live","polite");
        const controls = node("div",undefined,"actions");
        const previous = button("← Page",()=>draw(current-1),"open");
        const next = button("Page →",()=>draw(current+1),"open");
        const original = link("Open PDF page",row.download_url,"open");
        const download = button("Download TXT",()=>{
          const a = node("a");
          a.download = row.id+".txt";
          const body = pages.map((p,i)=>"Page "+(i+1)+" ["+p.method+"]\n"+p.text).join("\n\n");
          a.href = URL.createObjectURL(new Blob([body],{type:"text/plain;charset=utf-8"}));
          a.click();
          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        },"open");
        const jumpTo = node("select");
        jumpTo.setAttribute("aria-label","Go to PDF page");
        for (let i=0; i<pages.length; i++) jumpTo.add(new Option("Page "+(i+1),String(i)));
        jumpTo.onchange = ()=>draw(Number(jumpTo.value));
        controls.append(previous,jumpTo,next,original,download);
        let active = 0;
        function jump(direction) {
          const marks = text.querySelectorAll("mark");
          if (!marks[active+direction]) {
            const target = direction > 0 ? found.find(i=>i>current) ?? found[0] :
              found.filter(i=>i<current).pop() ?? found.at(-1);
            draw(target,direction < 0);
          } else {
            active += direction;
            focusHit();
          }
        }
        function focusHit() {
          const marks = text.querySelectorAll("mark");
          for (const mark of marks) mark.classList.remove("current");
          const hit = marks[active];
          if (hit) {
            hit.classList.add("current");
            text.scrollTop = hit.offsetTop - text.clientHeight/3;
          }
        }
        if (found.length) controls.append(button("Previous match",()=>jump(-1),"open"),
          button("Next match",()=>jump(1),"open"));
        const covered = pages.filter(p=>p.text.trim()).length;
        box.replaceChildren(node("h3","Document text"),node("p",covered+" of "+pages.length+
          " pages with text. Machine extraction may contain errors. Check the PDF before quoting."),controls,status,text);
        function draw(i,last=false) {
          current = i;
          jumpTo.value = String(i);
          const p = pages[i];
          previous.disabled = i===0;
          next.disabled = i===pages.length-1;
          original.href = row.download_url+"#page="+(i+1);
          const quality = !p.text ? "No text detected" : p.method==="embedded" ? "PDF text layer" : "OCR";
          status.textContent = "Page "+(i+1)+" of "+pages.length+" · "+quality+
            (p.review && p.text ? " · Check extraction quality" : "");
          text.replaceChildren();
          if (p.text) highlight(text,words.length ? strings[i] : p.text,words);
          else text.textContent = "No text detected on this page. Check the original image or Drive copy.";
          text.scrollTop = 0;
          active = last ? text.querySelectorAll("mark").length-1 : 0;
          focusHit();
        }
        draw(current);
      } catch (e) {
        open.disabled = false;
        open.textContent = "Retry";
        box.replaceChildren(node("p",e.message),open);
      }
    }
    if (hits.has(digest)) show();
  }
  return {prepare,matches,snippet,reader};
};
