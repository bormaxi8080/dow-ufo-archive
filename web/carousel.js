/* Local archive previews. No dependencies, network services, or runtime generation. */
(function (root) {
  "use strict";
  const wrapIndex = (index, count) => ((index % count) + count) % count;
  function canAutoplay({ paused, hovered, focused, hidden, dialogOpen, count }) {
    return count > 1 && !paused && !hovered && !focused && !hidden && !dialogOpen;
  }
  function initCarousel(config, recordURL) {
    const gallery = document.getElementById("featured");
    if (!gallery || !config?.slides?.length) return;
    const slides = config.slides;
    const stage = document.getElementById("featured-stage");
    const anchor = document.getElementById("featured-image-link");
    const title = document.getElementById("featured-title");
    const caption = document.getElementById("featured-caption");
    const dots = document.getElementById("featured-dots");
    const status = document.getElementById("featured-status");
    const toggle = document.getElementById("featured-play");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const dialog = document.getElementById("detail");
    let index = 0, timer, paused = motion.matches, hovered = false, focused = false;
    let touch = null, suppressClick = false, preload;
    gallery.style.setProperty("--slide-duration", config.transition_ms + "ms");
    gallery.querySelector(".featured-controls").hidden = false;

    function schedule() {
      clearTimeout(timer);
      if (canAutoplay({ paused, hovered, focused, hidden: document.hidden || gallery.hidden,
          dialogOpen: dialog.open, count: slides.length })) {
        timer = setTimeout(() => render(index + 1, false), config.interval_ms);
      }
    }
    function updatePlay() {
      toggle.textContent = paused ? "▶" : "Ⅱ";
      toggle.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
      toggle.title = paused ? "Play slideshow" : "Pause slideshow";
    }
    function render(next, manual) {
      index = wrapIndex(next, slides.length);
      if (manual) { paused = true; updatePlay(); }
      const slide = slides[index];
      const url = recordURL(window.location.href, slide.snapshot, slide.record_id);
      anchor.href = title.href = url;
      anchor.setAttribute("aria-label", "Open record: " + slide.title);
      title.textContent = slide.title.replace(", ", " · ");
      caption.textContent = " · " + slide.agency;
      const image = document.createElement("img");
      image.alt = slide.alt;
      image.width = slide.width;
      image.height = slide.height;
      image.decoding = "async";
      image.className = "featured-photo";
      image.onerror = () => {
        const text = document.createElement("span");
        text.className = "featured-unavailable";
        text.textContent = "Preview unavailable — open the archive record.";
        image.replaceWith(text);
      };
      image.src = slide.preview;
      anchor.replaceChildren(image);
      for (const [i,dot] of Array.from(dots.children).entries()) {
        if (i === index) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      }
      status.setAttribute("aria-live", manual ? "polite" : "off");
      status.textContent = (index + 1) + " / " + slides.length;
      // Fetch only the next preview after the current one; never fetch source originals.
      preload = new Image();
      preload.src = slides[wrapIndex(index + 1, slides.length)].preview;
      schedule();
    }
    for (const [i,slide] of slides.entries()) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "featured-dot";
      dot.setAttribute("aria-label", "Show slide " + (i+1) + ": " + slide.title);
      dot.onclick = () => render(i, true);
      dots.append(dot);
    }
    document.getElementById("featured-prev").onclick = () => render(index - 1, true);
    document.getElementById("featured-next").onclick = () => render(index + 1, true);
    toggle.onclick = () => { paused = !paused; updatePlay(); schedule(); };
    gallery.addEventListener("pointerenter", e => {
      if (e.pointerType === "mouse") { hovered = true; schedule(); }
    });
    gallery.addEventListener("pointerleave", e => {
      if (e.pointerType === "mouse") { hovered = false; schedule(); }
    });
    gallery.addEventListener("focusin", () => { focused = true; schedule(); });
    gallery.addEventListener("focusout", e => {
      if (!gallery.contains(e.relatedTarget)) { focused = false; schedule(); }
    });
    gallery.addEventListener("keydown", e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const destinations = { ArrowLeft: index-1, ArrowRight: index+1, Home: 0, End: slides.length-1 };
      if (Object.hasOwn(destinations, e.key)) { e.preventDefault(); render(destinations[e.key], true); }
    });
    stage.addEventListener("pointerdown", e => {
      suppressClick = false;
      if (e.pointerType === "touch") {
        touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }
    });
    stage.addEventListener("pointerup", e => {
      if (!touch || touch.id !== e.pointerId) return;
      const dx = e.clientX-touch.x, dy = e.clientY-touch.y;
      touch = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5*Math.abs(dy)) {
        suppressClick = true;
        render(index + (dx < 0 ? 1 : -1), true);
      }
    });
    stage.addEventListener("pointercancel", () => { touch = null; });
    stage.addEventListener("click", e => {
      if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener("visibilitychange", schedule);
    new MutationObserver(schedule).observe(gallery, { attributes: true, attributeFilter: ["hidden"] });
    new MutationObserver(schedule).observe(dialog, { attributes: true, attributeFilter: ["open"] });
    motion.addEventListener("change", e => {
      if (e.matches) { paused = true; updatePlay(); }
      schedule();
    });
    updatePlay();
    render(0, false);
  }
  const api = { wrapIndex, canAutoplay, initCarousel };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ArchiveCarousel = api;
})(typeof window === "undefined" ? globalThis : window);
