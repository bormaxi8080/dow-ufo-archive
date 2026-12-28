/* Local analysis of the current selection. No geocoder or external tiles. */
(function (root) {
  "use strict";
  // Editorial label anchors [longitude, latitude], never reported coordinates.
  const anchors = {
    "New Mexico":[-106,34], "Western United States":[-117,41], Texas:[-99,31],
    "Detroit, MI":[-83,42], "Southern United States":[-91,33],
    "North America":[-110,54], "Southeastern United States":[-83,33],
    "Midwestern United States":[-94,43], "United States":[-98,39], Mexico:[-102,23],
    "North Atlantic Ocean":[-41,34], "Pacific Ocean":[-153,2],
    Germany:[10,51], Netherlands:[5,52], Azerbaijan:[48,40], Georgia:[43,42],
    "Mediterranean Sea":[18,35], Greece:[22,39], "Aegean Sea":[25,38],
    Iraq:[44,33], Syria:[39,35], "Arabian Gulf":[51,27], "Gulf of Oman":[59,24],
    "Arabian Sea":[65,15], "Gulf of Aden":[48,12], "Strait of Hormuz":[56,26],
    Iran:[54,32], "Middle East":[42,29], "United Arab Emirates":[54,24], Djibouti:[43,11.5],
    "East China Sea":[126,28], Japan:[138,36], "Yellow Sea":[123,36], Kazakhstan:[67,48],
    Turkmenistan:[59,39], "Papua New Guinea":[145,-6]
  };
  function locationGroup(name) {
    if (Object.hasOwn(anchors,name)) return "On map";
    if (["Moon","Low Earth Orbit","Cislunar Space"].includes(name)) return "Space";
    return name === "Unknown" ? "Unknown" : "Other areas";
  }
  function counts(rows, key) {
    const totals = new Map();
    for (const row of rows) {
      const label = key(row);
      totals.set(label,(totals.get(label) || 0) + 1);
    }
    return [...totals].sort(([a,n],[b,m]) => m-n || a.localeCompare(b,"en"));
  }
  function incidentOrder(spans, descending) {
    return (a,b) => {
      const left = spans[a.id], right = spans[b.id];
      if (!left || !right) return Number(!left) - Number(!right);
      return left[0].localeCompare(right[0]) * (descending ? -1 : 1);
    };
  }
  function summary(rows, capture, basename) {
    const files = new Map();
    let dated = 0, linked = 0;
    for (const row of rows) {
      const name = basename(row);
      const size = capture.files[name]?.bytes ?? row.download_bytes;
      if (!files.has(name) || (size != null && size !== "")) files.set(name,size);
      if (capture.incidents[row.id]) dated++;
      if (Object.hasOwn(capture.related,row.id)) linked++;
    }
    let bytes = 0, missing = 0;
    for (const value of files.values()) {
      if (value == null || value === "" || !Number.isFinite(Number(value))) missing++;
      else bytes += Number(value);
    }
    return {files:files.size,bytes,missing,dated,linked};
  }
  // Merge intersecting buttons in screen pixels so that touch targets stay separate.
  function clusters(locations, width, height, camera) {
    const groups = [];
    for (const [name,count] of locations) {
      if (!Object.hasOwn(anchors,name)) continue;
      const [lon,lat] = anchors[name];
      const x = width * (.5 + (lon - camera.lon) * camera.zoom / 360);
      const y = height * (.5 - (lat - camera.lat) * camera.zoom / 180);
      if (x < 0 || y < 0 || x > width || y > height) continue;
      const cx = Math.min(width - 20,Math.max(20,x));
      const cy = Math.min(height - 20,Math.max(20,y));
      let group = groups.find(g => Math.hypot(g.x - cx,g.y - cy) < 42);
      if (!group) {
        group = {x:cx,y:cy,total:0,places:[]};
        groups.push(group);
      }
      group.total += count;
      group.places.push([name,count]);
    }
    return groups;
  }
  function create({node,button,known,basename,kinds,decade,released,dateLabel,selectPlace,selectFacet,jump}) {
    const panel = document.getElementById("analysis");
    const home = {zoom:1,lon:0,lat:0};
    let camera = {...home}, observer, previousLocations;
    const note = text => node("p",text,"analysis-note");
    function map(rows) {
      const locations = counts(rows,r => known(r.incident_location));
      const key = JSON.stringify(locations);
      if (previousLocations !== key) camera = {...home};
      previousLocations = key;
      const groups = counts(rows,r => locationGroup(known(r.incident_location)));
      const total = groups.find(([name]) => name === "On map")?.[1] || 0;
      const top = node("div",undefined,"map-top");
      top.append(node("h3","Mapped records · " + total + " of " + rows.length));
      const choices = node("select");
      choices.setAttribute("aria-label","Locations in results");
      choices.add(new Option("Choose a location",""));
      for (const group of ["On map","Space","Other areas","Unknown"]) {
        const members = locations.filter(([name]) => locationGroup(name) === group);
        if (!members.length) continue;
        const list = node("optgroup");
        list.label = group;
        for (const [name,count] of members) list.append(new Option(name + " · " + count,name));
        choices.append(list);
      }
      choices.onchange = () => { if (choices.value) selectPlace(choices.value); };
      top.append(choices);
      panel.append(top);
      const status = node("div",undefined,"map-status");
      status.setAttribute("role","status");
      const legend = node("div",undefined,"map-legend");
      for (const [name,count] of groups) {
        const label = node("span",name + " " + count);
        if (name === "On map") label.className = "mapped";
        legend.append(label);
      }
      if (total) {
        const viewport = node("div",undefined,"world");
        viewport.tabIndex = 0;
        viewport.setAttribute("role","group");
        viewport.setAttribute("aria-label","Regional map. Use plus and minus to zoom and arrow keys to pan.");
        const land = node("div",undefined,"land");
        const pins = node("div",undefined,"markers");
        const zoom = node("div",undefined,"zoom");
        const minus = button("−",() => change(camera.zoom / 2));
        const plus = button("+",() => change(camera.zoom * 2));
        const reset = button("World",() => change(1,0,0));
        minus.setAttribute("aria-label","Zoom out");
        plus.setAttribute("aria-label","Zoom in");
        zoom.append(minus,plus,reset);
        top.append(zoom);
        viewport.append(land,pins);
        const details = node("div",undefined,"map-places");
        const hint = "Green circles group locations. Blue circles filter by one location. Click the map to zoom in.";
        function change(zoom,lon=camera.lon,lat=camera.lat) {
          zoom = Math.max(1,Math.min(32,zoom));
          const limit = (n,max) => Math.min(max,Math.max(-max,n));
          camera = {zoom,lon:limit(lon,180-180/zoom),lat:limit(lat,90-90/zoom)};
          draw();
        }
        function draw() {
          const {zoom,lon,lat} = camera;
          minus.disabled = reset.disabled = zoom === 1;
          plus.disabled = zoom === 32;
          land.style.width = land.style.height = zoom*100+"%";
          land.style.left = (50-(lon+180)*zoom/3.6)+"%";
          land.style.top = (50-(90-lat)*zoom/1.8)+"%";
          pins.replaceChildren();
          details.replaceChildren();
          status.textContent = hint;
          for (const group of clusters(locations,viewport.clientWidth,viewport.clientHeight,camera)) {
            const {places,total,x,y} = group;
            const label = places.map(([name,n]) => name + " (" + n + ")").join(", ");
            const pin = button(String(total),() => {
              if (places.length === 1) return selectPlace(places[0][0]);
              details.replaceChildren();
              for (const [name,count] of places) {
                details.append(button(name + " · " + count,() => selectPlace(name)));
              }
              status.textContent = "Select one of these locations to filter records.";
              details.firstChild.focus({preventScroll:true});
            },"map-pin");
            pin.setAttribute("aria-label",label);
            pin.title = label;
            pin.classList.toggle("cluster",places.length > 1);
            pin.style.left = x+"px";
            pin.style.top = y+"px";
            const caption = places.length > 3 ? places.length + " locations · " + total + " records. Select to see the list." : label;
            pin.onfocus = pin.onmouseenter = () => { if (!details.childElementCount) status.textContent = caption; };
            pin.onblur = pin.onmouseleave = () => { if (!details.childElementCount) status.textContent = hint; };
            pins.append(pin);
          }
          if (!pins.childElementCount) status.textContent = "No markers here. Choose World to see all mapped results.";
        }
        viewport.onclick = event => {
          if (event.target.closest("button")) return;
          const box = viewport.getBoundingClientRect();
          change(camera.zoom*2,camera.lon+((event.clientX-box.left)/box.width-.5)*360/camera.zoom,
            camera.lat-((event.clientY-box.top)/box.height-.5)*180/camera.zoom);
        };
        viewport.onkeydown = event => {
          const moves = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
          const move = moves[event.key];
          if (!move && !["+","=","-"].includes(event.key)) return;
          event.preventDefault();
          viewport.focus({preventScroll:true});
          if (move) change(camera.zoom,camera.lon+move[0]*65/camera.zoom,camera.lat+move[1]*35/camera.zoom);
          else change(camera.zoom*(event.key === "-" ? .5 : 2));
        };
        panel.append(viewport,status,details);
        draw();
        observer = new ResizeObserver(draw);
        observer.observe(viewport);
      } else panel.append(note("These records have no mapped location. Use the location list to explore them."));
      panel.append(legend,note("Circles count records by approximate region. They do not pinpoint incidents. Space, command areas and unknown locations remain in the list."));
      const credit = node("a","Land outlines · Natural Earth ↗","land-credit");
      credit.href = "https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/";
      credit.target = "_blank";
      credit.rel = "noopener noreferrer";
      panel.append(credit);
    }
    function timeline(rows,capture) {
      const year = r => capture.incidents[r.id]?.[0].slice(0,4) || "Undated";
      const years = counts(rows,year).sort(([a],[b]) => a.localeCompare(b,"en"));
      const dated = years.filter(([value]) => value !== "Undated");
      const start = dated[0]?.[0], end = dated.at(-1)?.[0];
      const heading = node("div",undefined,"map-top");
      heading.append(node("h3",start ? "Incident timeline · " + start + (start === end ? "" : "–"+end) : "Undated records"));
      const select = node("select");
      select.setAttribute("aria-label","Jump to first record by year");
      select.add(new Option("Jump to year",""));
      for (const [value,count] of years) select.add(new Option(value+" · "+count,value));
      select.onchange = () => {
        const index = rows.findIndex(r => year(r) === select.value);
        if (index >= 0) jump(index);
      };
      heading.append(select);
      const chart = node("div",undefined,"decade-chart");
      const decades = counts(rows,r => decade(r.incident_date)).sort(([a],[b]) => a.localeCompare(b,"en"));
      const max = Math.max(...decades.map(([,n]) => n));
      for (const [value,count] of decades) {
        const bar = button("",() => selectFacet("decade",value));
        bar.dataset.decade = value;
        bar.append(node("strong",count),node("span"),node("small",value));
        bar.style.setProperty("--height",100*count/max+"px");
        bar.style.setProperty("--width",100*count/max+"%");
        chart.append(bar);
      }
      panel.append(heading,chart,note("Choose a decade to filter. Each record counts once, by the start of its reported period. Dates below keep the original precision."));
    }
    function statistics(rows,capture) {
      const {files,bytes,missing,dated,linked} = summary(rows,capture,basename);
      const metrics = node("dl",undefined,"metrics");
      const size = bytes >= 1e9 ? (bytes / 1e9).toFixed(3) + " GB" :
        bytes >= 1e6 ? (bytes / 1e6).toFixed(2) + " MB" : Math.ceil(bytes/1000) + " kB";
      for (const [label,value] of [["Distinct files",files],["Known size",size],
          ["Dated records",dated],["With links",linked]]) {
        const pair = node("div");
        pair.append(node("dt",label),node("dd",value));
        metrics.append(pair);
      }
      const grid = node("div",undefined,"stat-grid");
      for (const [key,name] of [["agency","Agency"],["document_kind","Format"],["release_date","Release date"]]) {
        const block = node("div");
        block.append(node("h3",name));
        for (const [value,count] of counts(rows,r => r[key])) {
          const label = key === "release_date" ? dateLabel(released(value)) : kinds[value]?.[0] || value;
          const b = button("",() => selectFacet(key,value),"stat-bar");
          const percent = count/rows.length*100;
          b.style.setProperty("--width",percent+"%");
          b.style.setProperty("--color",kinds[value]?.[1] || "var(--video)");
          b.append(node("span",label),node("strong",count),node("small",percent.toFixed(1)+"%"),node("i"));
          block.append(b);
        }
        grid.append(block);
      }
      panel.append(metrics,grid,note("Select a bar to filter. Percentages use matching records. File totals count each attachment once." +
        (missing ? " Files without a known size: "+missing+"." : "")));
    }
    return (view,rows,capture) => {
      observer?.disconnect();
      panel.replaceChildren();
      panel.hidden = !view || !rows.length;
      if (panel.hidden) return;
      if (view === "map") map(rows);
      else if (view === "timeline") timeline(rows,capture);
      else statistics(rows,capture);
    };
  }
  const api = {create,counts,clusters,summary,incidentOrder,locationGroup,anchors};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ArchiveExplore = api;
})(typeof window === "undefined" ? globalThis : window);
