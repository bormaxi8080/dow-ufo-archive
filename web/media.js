/* Local gallery art, on-demand playback and the record dialog's photo viewer. */
"use strict";
window.ArchiveMedia = function ({node, button, link, featured, posters, pages, dialog}) {
  const photos = featured.slides.concat(featured.record_previews || []);
  let enteredFullscreen = false;
  function driveID(copy) {
    return copy?.url.match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)\/view(?:\?|$)/)?.[1];
  }
  function photo(row, snapshot, copy) {
    return photos.find(s => s.record_id === row.id &&
      (s.snapshot === snapshot || (copy && s.source_sha256 === copy.sha256)));
  }
  function thumbnail(row, snapshot, copy) {
    switch (row.document_kind) {
      case "image": return photo(row, snapshot, copy)?.preview;
      case "video": return posters[row.dvids_video_id];
      case "pdf": return pages[driveID(copy)];
    }
  }
  function card(el, row, snapshot, copy, pill, color) {
    const kind = row.document_kind;
    el.style.setProperty("--accent",color);
    el.dataset.format = kind;
    const frame = node("span",undefined,"media-frame");
    const src = thumbnail(row, snapshot, copy);
    const fallback = node("span", kind === "audio" ? "Audio recording" : pill.textContent, "format-art");
    if (src) {
      const img = node("img");
      img.alt = "";
      img.loading = "lazy";
      img.onerror = () => img.replaceWith(fallback);
      img.src = src;
      frame.append(img);
    } else frame.append(fallback);
    if (kind === "video") {
      const play = node("span",undefined,"play-mark");
      play.setAttribute("aria-hidden","true");
      frame.append(play);
    }
    const meta = node("span",undefined,"media-meta");
    meta.append(pill, node("span",row.agency));
    if (row.incident_date && row.incident_date !== "N/A") meta.append(node("span",row.incident_date));
    el.append(frame,meta,node("span",row.title,"media-title"));
  }
  function stop() {
    // A detached <audio> or <video> can continue playing in the background.
    for (const player of dialog.querySelectorAll("video,audio")) {
      player.onerror = null;
      player.pause();
      player.removeAttribute("src");
      player.load();
    }
    dialog.querySelector("iframe")?.remove();
  }
  function expanded(active) {
    dialog.classList.toggle("photo-view",active);
    const toggle = dialog.querySelector(".expand-photo");
    if (toggle) toggle.textContent = active ? "Exit full screen" : "Full screen";
    dialog.scrollTop = 0;
  }
  function exitPhoto() {
    if (!dialog.classList.contains("photo-view")) return false;
    expanded(false);
    if (enteredFullscreen && document.fullscreenElement === document.documentElement) {
      document.exitFullscreen().catch(() => {});
    }
    enteredFullscreen = false;
    return true;
  }
  document.addEventListener("fullscreenchange", () => {
    if (enteredFullscreen && !document.fullscreenElement) {
      enteredFullscreen = false;
      expanded(false);
    }
  });
  function showPhoto(content, row, snapshot, copy) {
    const slide = photo(row,snapshot,copy);
    const wrap = node("div",undefined,"photo");
    const controls = node("div",undefined,"actions");
    const toggle = button("Full screen",async () => {
      if (exitPhoto()) return;
      expanded(true);
      // Keep a viewport-sized viewer on devices without the Fullscreen API.
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        try {
          await document.documentElement.requestFullscreen();
          enteredFullscreen = true;
          if (!dialog.classList.contains("photo-view")) await document.exitFullscreen();
        } catch { /* The in-page viewer is already active. */ }
      }
    },"open expand-photo");
    const image = node("img");
    image.alt = slide?.alt || row.title;
    if (slide) {
      image.width = slide.width;
      image.height = slide.height;
      image.onerror = () => { image.hidden = toggle.hidden = true; };
      image.src = slide.preview;
    } else image.hidden = toggle.hidden = true;
    const load = button("Load image from the source", () => {
      const original = node("img");
      original.alt = image.alt;
      original.referrerPolicy = "no-referrer";
      load.disabled = true;
      load.textContent = "Loading…";
      original.onload = () => {
        image.replaceWith(original);
        toggle.hidden = false;
        load.remove();
      };
      original.onerror = () => {
        const error = node("span","Original unavailable. ");
        error.setAttribute("role","status");
        error.append(copy ? link("Open the Drive copy",copy.url) : link("Open the source entry",row.detail_url));
        load.replaceWith(error);
      };
      original.src = row.download_url;
    },"open");
    controls.append(toggle,load);
    wrap.append(image,controls);
    content.append(wrap);
    expanded(dialog.classList.contains("photo-view"));
  }
  function show(content, row, snapshot, copy) {
    const kind = row.document_kind;
    if (kind === "image") return showPhoto(content,row,snapshot,copy);
    exitPhoto();
    const wrap = node("div",undefined,"player");
    const actions = node("div",undefined,"actions");
    const hint = node("span",undefined,"media-hint");
    hint.setAttribute("role","status");
    if (kind === "video" || kind === "audio") {
      const player = node(kind);
      player.controls = true;
      player.preload = "none";
      player.setAttribute("aria-label",row.title);
      if (kind === "video") {
        player.playsInline = true;
        const poster = posters[row.dvids_video_id];
        if (poster) player.poster = poster;
      }
      player.onerror = () => { hint.textContent = "Playback unavailable. Try another source below."; };
      player.src = row.download_url;
      wrap.append(player);
    }
    const id = driveID(copy);
    if (id || kind === "pdf") {
      const preview = button(kind === "pdf" ? "Preview PDF" : "Use Drive player", () => {
        stop();
        const frame = node("iframe");
        frame.title = (id ? "Google Drive preview of " : "Preview of ") + row.title;
        frame.referrerPolicy = "no-referrer";
        frame.allowFullscreen = true;
        frame.src = id ? "https://drive.google.com/file/d/" + id + "/preview" : row.download_url;
        wrap.replaceChildren(frame);
        preview.remove();
        hint.textContent = "If the preview is unavailable, open the " + (id ? "Drive copy" : "original file") + " below.";
        frame.focus();
      },"open");
      actions.append(preview);
      if (kind === "pdf") {
        const src = pages[id];
        if (src) {
          const img = node("img");
          img.src = src;
          img.alt = "First page of " + row.title;
          img.onerror = () => img.remove();
          wrap.append(img);
        }
        hint.textContent = id ? "Opens here with Google Drive." : "Opens here from the original source.";
      }
    }
    actions.append(hint);
    if (kind === "pdf") content.append(actions,wrap);
    else content.append(wrap,actions);
  }
  function close() {
    stop();
    exitPhoto();
  }
  return {card, show, stop, close, exitPhoto};
};
