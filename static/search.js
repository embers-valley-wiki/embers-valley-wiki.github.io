// Header search: loads search.json on first use and filters as you type.
(function () {
  "use strict";
  var box = document.querySelector(".search");
  if (!box) return;
  var input = box.querySelector("input");
  var list = box.querySelector(".search__results");
  var base = box.getAttribute("data-base") || "/";
  var index = null, loading = null, results = [], active = -1;

  function load() {
    if (index) return Promise.resolve(index);
    if (!loading) {
      loading = fetch(base + "search.json")
        .then(function (r) { return r.json(); })
        .then(function (d) { index = d; return d; })
        .catch(function () { index = []; return index; });
    }
    return loading;
  }

  function norm(s) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function score(item, q, words) {
    var t = norm(item.t), a = norm((item.a || []).join(" ")), s = norm(item.s), x = norm(item.x);
    if (t === q) return 100;
    if (t.indexOf(q) === 0) return 80;
    var hay = t + " " + a + " " + s + " " + x, total = 0;
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (t.indexOf(w) >= 0) total += 20;
      else if (a.indexOf(w) >= 0) total += 15;
      else if (s.indexOf(w) >= 0) total += 6;
      else if (x.indexOf(w) >= 0) total += 2;
      else if (hay.indexOf(w) < 0) return 0;
    }
    return total;
  }

  function render() {
    list.innerHTML = "";
    var q = norm(input.value.trim());
    if (!q) { close(); return; }
    var words = q.split(/\s+/);
    results = index
      .map(function (it) { return { it: it, sc: score(it, q, words) }; })
      .filter(function (r) { return r.sc > 0; })
      .sort(function (a, b) { return b.sc - a.sc || a.it.t.localeCompare(b.it.t); })
      .slice(0, 8)
      .map(function (r) { return r.it; });
    active = results.length ? 0 : -1;
    if (!results.length) {
      var none = document.createElement("li");
      none.className = "r-none";
      none.textContent = "Nothing matches \u201c" + input.value.trim() + "\u201d.";
      list.appendChild(none);
    }
    results.forEach(function (it, i) {
      var li = document.createElement("li");
      li.id = "sr-" + i;
      li.setAttribute("role", "option");
      var t = document.createElement("span"); t.className = "r-title"; t.textContent = it.t;
      var k = document.createElement("span"); k.className = "r-kind"; k.textContent = it.k;
      li.appendChild(t); li.appendChild(k);
      if (it.s) { var s = document.createElement("span"); s.className = "r-sum"; s.textContent = it.s; li.appendChild(s); }
      li.addEventListener("mousedown", function (e) { e.preventDefault(); go(i); });
      list.appendChild(li);
    });
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    mark();
  }

  function mark() {
    Array.prototype.forEach.call(list.querySelectorAll("[role=option]"), function (li, i) {
      li.setAttribute("aria-selected", i === active ? "true" : "false");
    });
    if (active >= 0) input.setAttribute("aria-activedescendant", "sr-" + active);
    else input.removeAttribute("aria-activedescendant");
  }

  function close() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function go(i) {
    if (results[i]) location.href = results[i].u;
  }

  input.addEventListener("focus", load);
  input.addEventListener("input", function () { load().then(render); });
  input.addEventListener("blur", function () { setTimeout(close, 100); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown" && results.length) { active = (active + 1) % results.length; mark(); e.preventDefault(); }
    else if (e.key === "ArrowUp" && results.length) { active = (active - 1 + results.length) % results.length; mark(); e.preventDefault(); }
    else if (e.key === "Enter") { go(active); e.preventDefault(); }
    else if (e.key === "Escape") { input.value = ""; close(); }
  });
})();
