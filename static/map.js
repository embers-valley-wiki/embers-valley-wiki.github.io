// Interactive world map: pan, zoom and clickable markers.
(function () {
  "use strict";
  var atlas = document.querySelector(".atlas");
  var dataEl = document.getElementById("atlas-data");
  if (!atlas || !dataEl) return;

  var markers = JSON.parse(dataEl.textContent || "[]");
  var viewport = atlas.querySelector(".atlas__viewport");
  var sheet = atlas.querySelector(".atlas__sheet");
  var img = atlas.querySelector(".atlas__image");
  var layer = atlas.querySelector(".atlas__markers");
  if (!img) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var state = { s: 1, x: 0, y: 0, fit: 1, max: 4 };
  var W = 0, H = 0;

  // ── markers ──────────────────────────────────────────────────────────
  var bySlug = {};
  markers.forEach(function (m) {
    var a = document.createElement("a");
    a.className = "marker" + (m.explored ? "" : " is-unexplored") + (m.dm_hidden ? " is-dm-hidden" : "");
    a.href = m.href;
    a.style.left = m.x + "%";
    a.style.top = m.y + "%";
    a.setAttribute("aria-label", m.label + (m.explored ? "" : ", not explored yet"));
    var g = document.createElement("span");
    g.className = "glyph glyph--" + m.marker + (m.explored ? "" : " is-unexplored");
    var tip = document.createElement("span");
    tip.className = "marker__tip";
    tip.setAttribute("aria-hidden", "true");
    tip.textContent = m.label;
    if (!m.explored) {
      var small = document.createElement("small");
      small.textContent = "Not explored yet";
      tip.appendChild(small);
    }
    a.appendChild(g);
    a.appendChild(tip);
    a.addEventListener("focus", function () { ensureVisible(m); });
    layer.appendChild(a);
    bySlug[m.slug] = { el: a, m: m };
  });

  // ── layout ───────────────────────────────────────────────────────────
  function sizeAtlas() {
    var top = atlas.getBoundingClientRect().top + window.scrollY;
    atlas.style.height = Math.max(320, window.innerHeight - top) + "px";
  }

  function apply() {
    sheet.style.transform = "translate(" + state.x + "px," + state.y + "px) scale(" + state.s + ")";
    // Markers stay a constant size on screen once zoomed in, and shrink a little
    // at the whole-map view so they don't cover the names.
    var onScreen = Math.min(1, Math.max(0.55, state.s * 1.3));
    sheet.style.setProperty("--k", (onScreen / state.s).toFixed(4));
  }

  function clamp() {
    var vw = viewport.clientWidth, vh = viewport.clientHeight;
    var w = W * state.s, h = H * state.s;
    state.x = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, state.x));
    state.y = h <= vh ? (vh - h) / 2 : Math.min(0, Math.max(vh - h, state.y));
  }

  function zoomAt(newScale, cx, cy) {
    newScale = Math.max(state.fit, Math.min(state.max, newScale));
    var k = newScale / state.s;
    state.x = cx - (cx - state.x) * k;
    state.y = cy - (cy - state.y) * k;
    state.s = newScale;
    clamp();
    apply();
  }

  function fit(fill) {
    var vw = viewport.clientWidth, vh = viewport.clientHeight;
    state.fit = Math.min(vw / W, vh / H);
    state.max = Math.max(state.fit * 6, 1.5);
    // On a tall, narrow screen, open with the map filling the height; Fit shows it all.
    state.s = fill && vw < vh ? Math.min(state.max, vh / H) : state.fit;
    state.x = (vw - W * state.s) / 2;
    state.y = (vh - H * state.s) / 2;
    clamp();
    apply();
  }

  function centreOn(m, scale) {
    var vw = viewport.clientWidth, vh = viewport.clientHeight;
    state.s = Math.max(state.fit, Math.min(state.max, scale));
    state.x = vw / 2 - (m.x / 100) * W * state.s;
    state.y = vh / 2 - (m.y / 100) * H * state.s;
    clamp();
    apply();
  }

  function ensureVisible(m) {
    var vw = viewport.clientWidth, vh = viewport.clientHeight;
    var px = state.x + (m.x / 100) * W * state.s, py = state.y + (m.y / 100) * H * state.s;
    if (px < 40 || py < 40 || px > vw - 40 || py > vh - 40) centreOn(m, state.s);
  }

  function init() {
    W = img.naturalWidth;
    H = img.naturalHeight;
    sheet.style.width = W + "px";
    sheet.style.height = H + "px";
    sizeAtlas();
    fit(true);
    var at = new URLSearchParams(location.search).get("at");
    if (at && bySlug[at]) {
      centreOn(bySlug[at].m, state.fit * 2.5);
      var b = document.createElement("span");
      b.className = "beacon";
      bySlug[at].el.appendChild(b);
      bySlug[at].el.focus({ preventScroll: true });
    }
  }

  if (img.complete && img.naturalWidth) init();
  else img.addEventListener("load", init);

  window.addEventListener("resize", function () {
    var cx = viewport.clientWidth / 2, cy = viewport.clientHeight / 2;
    var mx = (cx - state.x) / state.s, my = (cy - state.y) / state.s, rel = state.s / state.fit;
    sizeAtlas();
    var vw = viewport.clientWidth, vh = viewport.clientHeight;
    state.fit = Math.min(vw / W, vh / H);
    state.max = Math.max(state.fit * 6, 1.5);
    state.s = state.fit * rel;
    state.x = vw / 2 - mx * state.s;
    state.y = vh / 2 - my * state.s;
    clamp();
    apply();
  });

  // ── wheel, drag and pinch ────────────────────────────────────────────
  viewport.addEventListener("wheel", function (e) {
    e.preventDefault();
    var r = viewport.getBoundingClientRect();
    var factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018));
    zoomAt(state.s * factor, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  var pointers = {}, drag = null, pinch = null, moved = 0;

  viewport.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pointers);
    if (ids.length === 1) {
      drag = { x: e.clientX, y: e.clientY, sx: state.x, sy: state.y };
      moved = 0;
    } else if (ids.length === 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: state.s };
      drag = null;
    }
  });

  viewport.addEventListener("pointermove", function (e) {
    if (!pointers[e.pointerId]) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pointers);
    if (pinch && ids.length === 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      var r = viewport.getBoundingClientRect();
      zoomAt(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d,
             (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      moved = 99;
      return;
    }
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
    if (moved > 4) {
      if (!viewport.classList.contains("is-dragging")) {
        viewport.classList.add("is-dragging");
        viewport.setPointerCapture(e.pointerId);
      }
      state.x = drag.sx + dx;
      state.y = drag.sy + dy;
      clamp();
      apply();
    }
  });

  function endPointer(e) {
    delete pointers[e.pointerId];
    if (Object.keys(pointers).length < 2) pinch = null;
    if (Object.keys(pointers).length === 0) {
      drag = null;
      viewport.classList.remove("is-dragging");
    }
  }
  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);

  // A drag that ends on a marker shouldn't open it.
  layer.addEventListener("click", function (e) {
    if (moved > 4) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  viewport.addEventListener("dblclick", function (e) {
    if (e.target.closest(".marker")) return;
    var r = viewport.getBoundingClientRect();
    zoomAt(state.s * 2, e.clientX - r.left, e.clientY - r.top);
  });

  // ── buttons and keys ─────────────────────────────────────────────────
  atlas.querySelectorAll("[data-zoom]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var cx = viewport.clientWidth / 2, cy = viewport.clientHeight / 2;
      var z = btn.getAttribute("data-zoom");
      if (z === "in") zoomAt(state.s * 1.6, cx, cy);
      else if (z === "out") zoomAt(state.s / 1.6, cx, cy);
      else fit();
    });
  });

  document.addEventListener("keydown", function (e) {
    if (e.target.closest("input, textarea")) return;
    var cx = viewport.clientWidth / 2, cy = viewport.clientHeight / 2, step = 80;
    switch (e.key) {
      case "+": case "=": zoomAt(state.s * 1.6, cx, cy); break;
      case "-": case "_": zoomAt(state.s / 1.6, cx, cy); break;
      case "0": fit(); break;
      case "ArrowLeft": state.x += step; clamp(); apply(); break;
      case "ArrowRight": state.x -= step; clamp(); apply(); break;
      case "ArrowUp": state.y += step; clamp(); apply(); break;
      case "ArrowDown": state.y -= step; clamp(); apply(); break;
      default: return;
    }
    e.preventDefault();
  });

  if (reduceMotion) atlas.classList.add("is-still");
})();
