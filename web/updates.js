/* Only reviewed captures drive catalogue badges, comparisons and the feed. */
(function(root) {
  "use strict";
  const reportURL = "https://raw.githubusercontent.com/bormaxi8080/dow-ufo-archive/refs/heads/codex/monitor-status/latest.json";
  function labels(rows, previous, latest) {
    const badges = new Map();
    if (previous) {
      for (const change of previous) {
        if (change.status === "Added") badges.set(change.id,"NEW");
        if (change.status === "Modified") badges.set(change.id,"UPDATED");
      }
    } else if (latest) {
      for (const row of rows) if (row.release_date === latest) badges.set(row.id,"NEW");
    }
    return badges;
  }
  function create({node,button,dateLabel,released,recordURL,csvCell,download:exportRecords,chooseRelease}) {
    const panel = document.getElementById("updates-panel");
    let capture, badges, previous, report = root.ARCHIVE_CHECK, requested = false;
    const note = text => node("p",text,"update-note");
    function external(text,url) {
      const a = node("a",text+" ↗");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      return a;
    }
    function showCheck() {
      const box = panel.querySelector(".check-report");
      if (!box) return;
      const {source, checked, links, files, indexed, run, snapshot} = report;
      box.replaceChildren(node("h2","Availability check"));
      box.append(note(checked.slice(0,10)+" · "+checked.slice(11,16)+" UTC · Snapshot "+snapshot));
      for (const [label,stats] of [["Original files",links.original],["Drive viewers",links.drive]]) {
        const row = node("div",undefined,"availability");
        const count = stats.reachable || 0;
        const bar = node("progress");
        bar.max = files;
        bar.value = count;
        bar.setAttribute("aria-label",label+" reachable");
        row.append(node("span",label),node("strong",count+" / "+files),bar);
        box.append(row);
        const other = Object.entries(stats).filter(([key])=>key!=="reachable").map(([key,n])=>n+" "+key);
        if (other.length) box.append(note(other.join(" · ")));
      }
      box.append(note(indexed+" of "+files+" files indexed in the mirror. Restricted responses do not establish that a file is missing."));
      if (/^\d+$/.test(run)) box.append(external("View check and review files",
        "https://github.com/bormaxi8080/dow-ufo-archive/actions/runs/"+run));
      const review = node("div",undefined,"review");
      review.append(node("h3","Source monitoring"));
      if (source.state !== "checked") {
        review.append(note("Official CSV " + (source.state === "invalid" ? "failed validation." :
          "unavailable" + (source.http ? " (HTTP "+source.http+")." : "."))));
      }
      const result = source.state === "checked" ? source : source.secondary;
      if (result?.state === "checked") {
        if (result !== source && /^[0-9a-f]{40}$/.test(result.revision) && /^\d{4}-\d\d-\d\d$/.test(result.date)) {
          review.append(external("Independent CSV · "+result.date,
            "https://github.com/SeeingBlue/uap-corpus-viewer/blob/"+result.revision+"/snapshots/"+result.date+"/uap-data.csv"));
        }
        if (result !== source && result.provider === "PURSUE UFO Tracker") {
          review.append(external("Independent CSV · PURSUE UFO Tracker","https://pursueufotracker.com/uap-data-csv"));
        }
        if (result.added || result.modified || result.removed) {
          review.append(note("Title matches for review · "+result.added+" added, "+result.modified+
            " modified, "+result.removed+" absent. Renames can affect these counts. Pending review."));
        } else {
          review.append(note("No differences found in "+result.records+" catalogue rows."));
        }
      } else review.append(note("No reliable change counts from this check."));
      box.append(review);
    }
    async function refresh() {
      if (requested || location.protocol !== "https:") return;
      requested = true;
      try {
        const response = await fetch(reportURL,{credentials:"omit",referrerPolicy:"no-referrer"});
        if (!response.ok) return;
        const data = await response.json();
        if (data.checked > report.checked && data.source && data.links?.original && data.links?.drive &&
            typeof data.checked === "string" && Number.isInteger(data.files)) {
          report = data;
          showCheck();
        }
      } catch { /* The dated report shipped with the archive remains available. */ }
    }
    function download(rows,from,to,format) {
      const json = format === "json";
      const text = json ? JSON.stringify({from,to,changes:rows},null,2) :
        ["from,to,status,id,title,fields",...rows.map(r=>[from,to,r.status,r.id,r.title,r.fields.join(", ")]
          .map(csvCell).join(","))].join("\n")+"\n";
      const a = node("a");
      a.download = "changes-"+from+"-"+to+"."+format;
      a.href = URL.createObjectURL(new Blob([text],{type:json ? "application/json" : "text/csv;charset=utf-8"}));
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
    function comparison(section, comparisons, dates) {
      section.append(node("h3","Snapshot comparison"));
      if (!dates.length) {
        section.append(note("This is the first reviewed snapshot. Comparisons become available with a second capture."));
        return;
      }
      const to = capture.info.date;
      const choice = node("select");
      choice.setAttribute("aria-label","Earlier snapshot");
      for (const date of dates) choice.add(new Option(dateLabel(date),date));
      const changes = node("div");
      function draw() {
        const from = choice.value, rows = comparisons[from];
        changes.replaceChildren();
        const exports = node("div",undefined,"exports");
        for (const format of ["csv","json"]) {
          exports.append(button("↓ "+format.toUpperCase(),()=>download(rows,from,to,format)));
        }
        changes.append(exports);
        for (const status of ["Added","Modified","Removed"]) {
          const group = rows.filter(r=>r.status===status);
          const details = node("details");
          details.append(node("summary",status+" · "+group.length));
          for (const row of group) {
            const a = node("a",row.title);
            const date = status === "Removed" ? from : to;
            a.href = recordURL(location.href.split("?")[0].split("#")[0]+"#updates",date,row.id);
            a.dataset.recordLink = "";
            details.append(a);
            if (row.fields.length) details.append(note("Changed fields · "+row.fields.join(", ")));
          }
          changes.append(details);
        }
      }
      choice.onchange = draw;
      section.append(choice,node("span"," → "+dateLabel(to)),changes);
      draw();
    }
    function render(current,visible,selected) {
      const changed = capture !== current;
      if (changed) {
        capture = current;
        const comparisons = root.ARCHIVE_HISTORY[current.info.date] || {};
        const dates = Object.keys(comparisons).sort().reverse();
        previous = comparisons[dates[0]];
        const releases = [...new Set(current.rows.map(r=>r.release_date))]
          .sort((a,b)=>released(b).localeCompare(released(a)));
        badges = labels(current.rows,previous,releases.length > 1 ? releases[0] : null);
        const releasesPanel = node("div",undefined,"release-panel");
        releasesPanel.append(node("h2","Source releases"),note("Reviewed snapshot · "+dateLabel(current.info.date)+
          " · "+current.info.records+" records. Select a release to filter the catalogue."));
        for (const value of releases) {
          const rows = current.rows.filter(r=>r.release_date===value);
          const b = button("",()=>chooseRelease(value),"release-choice");
          b.dataset.release = value;
          b.append(node("span",dateLabel(released(value))),node("strong",rows.length+" records"));
          releasesPanel.append(b);
        }
        const added = [...badges.values()].filter(label=>label==="NEW").length;
        releasesPanel.append(note(previous ? added+" new and "+(badges.size-added)+" updated since "+dates[0]+"." :
          added+" marked NEW in the latest release of this initial snapshot."));
        if (added) {
          const exports = node("div",undefined,"exports");
          exports.append(node("span","Export new"));
          for (const format of ["csv","json"]) {
            exports.append(button("↓ "+format.toUpperCase(),()=>exportRecords(format,
              current.rows.filter(row=>badges.get(row.id)==="NEW"),"new")));
          }
          releasesPanel.append(exports);
        }
        comparison(releasesPanel,comparisons,dates);
        panel.replaceChildren(releasesPanel,node("div",undefined,"check-report"));
        showCheck();
      }
      panel.hidden = !visible;
      if (visible) {
        for (const b of panel.querySelectorAll(".release-choice")) b.setAttribute("aria-pressed",selected.has(b.dataset.release));
        refresh();
      }
    }
    function badge(row) {
      const text = badges.get(row.id);
      if (!text) return;
      const badge = node("span",text,"change-badge");
      badge.title = previous ? "Since the previous reviewed snapshot" : "Latest release in the first snapshot";
      return badge;
    }
    return {render,badge};
  }
  if (typeof module === "object" && module.exports) module.exports = {labels};
  else root.ArchiveUpdates = {create};
})(typeof window === "undefined" ? globalThis : window);
