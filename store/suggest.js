// Name suggestions under the sign-in box, like Tab in Minecraft's chat: the list gets shorter with every letter.
// Known names come from names.js (sorted, so a binary search finds the matching part), names used on this device come
// first, and what is typed is also looked up live, so a player who is not in the list still shows up.
(function () {
  "use strict";
  var KNOWN = window.KNOWN_NAMES || [];
  var input = document.getElementById("username"), form = document.getElementById("findForm");
  var box = document.getElementById("names"), info = document.getElementById("namesInfo");
  var found = document.getElementById("found");
  if (!input || !box) { return; }
  var rows = [], at = -1, timer = null, looked = {}, asked = 0;

  function bedrock() { var on = document.querySelector(".ed.on"); return !!on && on.dataset.ed === "bedrock"; }
  function typed() { return input.value.trim().replace(/^\./, ""); }

  // first place in the sorted list that is not before `key`
  function lowerBound(key) {
    var lo = 0, hi = KNOWN.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (KNOWN[mid].toLowerCase() < key) { lo = mid + 1; } else { hi = mid; } }
    return lo;
  }
  function startingWith(text) {
    var key = text.toLowerCase();
    return key ? KNOWN.slice(lowerBound(key), lowerBound(key + "\uffff")) : KNOWN;
  }

  function recent() { try { return JSON.parse(localStorage.getItem("chocoNames") || "[]") || []; } catch (e) { return []; } }
  function remember(name, isBedrock) {
    var list = recent().filter(function (r) { return !(r.name === name && r.bedrock === isBedrock); });
    list.unshift({ name: name, bedrock: isBedrock });
    try { localStorage.setItem("chocoNames", JSON.stringify(list.slice(0, 5))); } catch (e) { /* private mode */ }
  }

  function row(name, tag, head) { return { name: name, tag: tag, head: head }; }

  function render() {
    var text = typed(), low = text.toLowerCase(), isBed = bedrock(), seen = {};
    rows = [];
    function add(r) { var k = r.name.toLowerCase(); if (!seen[k]) { seen[k] = 1; rows.push(r); } }
    var live = looked[(isBed ? "b:" : "j:") + low];
    if (live) { add(row(live.name, "Found", live.head)); }
    recent().forEach(function (r) { if (r.bedrock === isBed && r.name.toLowerCase().indexOf(low) === 0) { add(row(r.name, "Used here")); } });
    if (!isBed) { startingWith(text).forEach(function (n) { add(row(n)); }); }
    at = -1;
    input.removeAttribute("aria-activedescendant");
    box.textContent = "";
    rows.forEach(function (r, i) {
      var el = document.createElement("div");
      el.className = "nm"; el.id = "nm" + i; el.dataset.i = i;
      el.setAttribute("role", "option"); el.setAttribute("aria-selected", "false");
      var img = document.createElement("img");
      img.alt = ""; img.loading = "lazy"; img.width = 28; img.height = 28;
      img.onerror = function () { this.style.visibility = "hidden"; };
      if (r.head || !isBed) { img.src = r.head || "https://crafthead.net/avatar/" + encodeURIComponent(r.name) + "/32"; } else { img.style.visibility = "hidden"; }
      var b = document.createElement("b"), rest = document.createElement("span");
      var n = low && r.name.toLowerCase().indexOf(low) === 0 ? text.length : 0;
      b.textContent = r.name.slice(0, n); rest.appendChild(b); rest.appendChild(document.createTextNode(r.name.slice(n)));
      el.appendChild(img); el.appendChild(rest);
      if (r.tag) { var t = document.createElement("small"); t.textContent = r.tag; el.appendChild(t); }
      box.appendChild(el);
    });
    box.scrollTop = 0;
    box.hidden = !rows.length || !found.hidden;
    input.setAttribute("aria-expanded", String(!box.hidden));
    info.textContent = !found.hidden ? "" :
      !text ? (isBed ? "Type your Xbox gamertag and it shows up here." : "Scroll and pick, or start typing your name.") :
      rows.length ? rows.length + (rows.length === 1 ? " match" : " matches") + (live ? "" : ". Keep typing to get closer.") :
      asked ? "Looking…" : "No match yet. Keep typing the full name.";
  }

  function lookUp() {
    clearTimeout(timer);
    var text = typed(), isBed = bedrock(), key = (isBed ? "b:" : "j:") + text.toLowerCase();
    if (key in looked || !(isBed ? /^[A-Za-z0-9 ]{3,20}$/ : /^[A-Za-z0-9_]{3,16}$/).test(text)) { return; }
    timer = setTimeout(function () {
      asked++;
      render();
      fetch("https://playerdb.co/api/player/" + (isBed ? "xbox/" : "minecraft/") + encodeURIComponent(text))
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var p = j && j.success !== false && j.data && j.data.player;
          looked[key] = p ? { name: p.username, head: p.avatar } : null;
        }, function () { /* offline or busy: Find me still works */ })
        .then(function () { asked--; render(); });
    }, 400);
  }

  function mark(i) {
    if (!rows.length) { return; }
    if (box.children[at]) { box.children[at].setAttribute("aria-selected", "false"); }
    at = (i + rows.length) % rows.length;
    var el = box.children[at];
    el.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", el.id);
    box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2);
  }
  function pick(i) { input.value = rows[i].name; box.hidden = true; form.requestSubmit(); }

  input.addEventListener("input", function () { found.hidden = true; render(); lookUp(); });
  input.addEventListener("keydown", function (e) {
    if (box.hidden) { return; }
    if (e.key === "ArrowDown") { e.preventDefault(); mark(at + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); mark(at < 0 ? -1 : at - 1); }
    else if (e.key === "Enter" && at >= 0) { e.preventDefault(); pick(at); }
    else if (e.key === "Tab" && !e.shiftKey && typed() && rows[0] && rows[0].name.toLowerCase() !== typed().toLowerCase()) {
      e.preventDefault(); input.value = rows[Math.max(0, at)].name; render(); lookUp(); // completes the name, as in the game
    }
  });
  box.addEventListener("click", function (e) { var el = e.target.closest(".nm"); if (el) { pick(+el.dataset.i); } });
  document.getElementById("itsMe").addEventListener("click", function () {
    remember(document.getElementById("foundName").textContent.replace(/^\./, ""), bedrock());
  });
  document.querySelectorAll(".ed").forEach(function (b) { b.addEventListener("click", function () { render(); lookUp(); }); });
  // the list steps aside while "Is this you?" is open, and comes back after it
  new MutationObserver(render).observe(found, { attributes: true, attributeFilter: ["hidden"] });
  render();
})();
