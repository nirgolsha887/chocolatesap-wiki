// Name suggestions under the sign-in box, like Tab in Minecraft's chat: the list gets shorter with every letter.
// Real players come live from vrc.lol's open search (51M+ profiles, no key, 180 requests a minute per visitor:
// https://vrc.lol/minecraft-api-docs). Every answer joins one sorted list, which starts with names.js, and a binary
// search finds the part that matches. One answer holds 100 names at most, in A-Z order, so scrolling down asks for the
// next part ("nir" -> "nira", "nirb"...) until every name is there. The typed name itself is also checked with playerdb.co, so a player who is
// missing from the search still shows up, and if the search is down the page works as before.
(function () {
  "use strict";
  var SEARCH = "https://vrc.lol/minecraft-api?limit=100&suggest=";
  var pool = { java: (window.KNOWN_NAMES || []).slice(), bedrock: [] }; // sorted A-Z without caring about case
  // What the search said for each beginning: "wait", "all" (every name is here) or "part" (every name up to `upTo`).
  // `big`: so many names that the search gave up and sent none ("the").
  var got = {};
  var NEXT = "0123456789_abcdefghijklmnopqrstuvwxyz"; // A-Z order, as the search sorts
  var STEP = 100, AT_ONCE = 6, PER_MINUTE = 150;      // the search allows 180 a minute
  var want = STEP, sent = [], pauseUntil = 0, wakeUp = null, fails = 0;
  var input = document.getElementById("username"), form = document.getElementById("findForm");
  var box = document.getElementById("names"), info = document.getElementById("namesInfo");
  var found = document.getElementById("found");
  if (!input || !box) { return; }
  var rows = [], at = -1, timer = null, searchTimer = null, looked = {}, asked = 0;

  function bedrock() { var on = document.querySelector(".ed.on"); return !!on && on.dataset.ed === "bedrock"; }
  function typed() { return input.value.trim().replace(/^\./, "").replace(/#/g, ""); }

  // first place in the sorted list that is not before `key`
  function lowerBound(list, key) {
    var lo = 0, hi = list.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (list[mid].toLowerCase() < key) { lo = mid + 1; } else { hi = mid; } }
    return lo;
  }
  function startingWith(list, text) {
    var key = text.toLowerCase();
    return key ? list.slice(lowerBound(list, key), lowerBound(list, key + "\uffff")) : list;
  }
  function insert(list, name) {
    var key = name.toLowerCase(), i = lowerBound(list, key);
    if (i === list.length || list[i].toLowerCase() !== key) { list.splice(i, 0, name); }
  }

  // asks the search for one beginning; the answer is the names as sent, A-Z
  function ask(text) {
    sent.push(Date.now());
    return fetch(SEARCH + encodeURIComponent(text)).then(function (r) {
      if (r.status === 429) { pauseUntil = Date.now() + 1000 * (+r.headers.get("Retry-After") || 20); }
      if (r.status >= 500) { return null; } // sometimes it gives up on a common beginning this way
      if (!r.ok) { throw new Error(r.status); }
      return r.json();
    }).then(function (list) {
      return list && list.map(function (p) {
        var name = String(p.name || p.username || ""), types = p.types || ["Java"];
        if (types.indexOf("Java") >= 0 && /^[A-Za-z0-9_]{1,16}$/.test(name)) { insert(pool.java, name); }
        if (types.indexOf("Bedrock") >= 0 && /^[A-Za-z0-9_ ]{1,20}$/.test(name)) { insert(pool.bedrock, name); }
        return name;
      });
    });
  }
  // how long to wait before the next question, so the search never has to refuse us
  function busyFor() {
    var now = Date.now();
    sent = sent.filter(function (t) { return now - t < 60000; });
    return Math.max(pauseUntil - now, sent.length >= PER_MINUTE ? sent[0] + 60000 - now : 0, 0);
  }
  // true when a shorter beginning already brought every name
  function complete(low) {
    for (var n = low.length; n >= 2; n--) { var g = got[low.slice(0, n)]; if (g && g.is === "all") { return true; } }
    return false;
  }
  // The beginnings that are still missing under `low`, first in A-Z order first. Waiting ones count too.
  function missing(low, max, list) {
    list = list || [];
    var g = got[low];
    if (!g || g.is === "wait") { list.push(low); return list; }
    if (g.is === "all" || low.length >= 16) { return list; }
    for (var i = 0; i < NEXT.length && list.length < max; i++) {
      var next = low + NEXT[i];
      if (next + "\uffff" > g.upTo) { missing(next, max, list); }
    }
    return list;
  }
  function load(low) {
    var parent = got[low.slice(0, -1)];
    got[low] = { is: "wait" };
    return ask(low).then(function (names) {
      if (names && names.length >= 100) { got[low] = { is: "part", upTo: names[names.length - 1].toLowerCase() }; return; }
      // Nothing back: no such name, or too many of them. Too many is only possible if the shorter beginning had too
      // many as well, or was never asked. Three longer beginnings tell which.
      if (names && (names.length || low.length > 8 || (parent && parent.is === "part" && !parent.big))) { got[low] = { is: "all" }; return; }
      return Promise.all(["_", "1", "x"].map(function (c) { return ask(low + c); })).then(function (tries) {
        var some = tries.some(function (t) { return t && t.length; });
        if (!some && (!names || tries.indexOf(null) >= 0)) { throw new Error("no answer"); }
        got[low] = some ? { is: "part", upTo: "", big: true } : { is: "all" };
      });
    }).then(function () { fails = 0; }, function () { // down or busy: try again later, and later still
      delete got[low];
      pauseUntil = Math.max(pauseUntil, Date.now() + Math.min(60000, 2000 * Math.pow(2, Math.min(5, ++fails))));
    });
  }
  // brings names until the list is as long as it is scrolled
  function fill() {
    var low = typed().toLowerCase();
    if (!/^[a-z0-9_]{2,16}$/.test(low) || complete(low) || !found.hidden) { return; }
    // The search has few Bedrock names among the Java ones, so for Bedrock it is asked once and not all the way down.
    if (got[low] && (bedrock() || ready(low).length >= want)) { return; }
    var wait = busyFor();
    if (wait) { clearTimeout(wakeUp); wakeUp = setTimeout(fill, wait + 50); return; }
    missing(low, AT_ONCE).filter(function (m) { return !got[m]; }).forEach(function (m) {
      load(m).then(function () { render(true); fill(); });
    });
  }
  // The names to show: up to the first missing part, so names are only ever added at the end of the list.
  function ready(low) {
    var list = startingWith(bedrock() ? pool.bedrock : pool.java, low), g = got[low];
    if (bedrock() || !g || g.is !== "part" || complete(low)) { return list; }
    var gap = missing(low, 1)[0];
    var sure = gap ? list.slice(0, Math.max(lowerBound(list, gap), g.upTo ? lowerBound(list, g.upTo + "!") : 0)) : list;
    return sure.length ? sure : list;
  }

  function recent() { try { return JSON.parse(localStorage.getItem("chocoNames") || "[]") || []; } catch (e) { return []; } }
  function remember(name, isBedrock) {
    var list = recent().filter(function (r) { return !(r.name === name && r.bedrock === isBedrock); });
    list.unshift({ name: name, bedrock: isBedrock });
    try { localStorage.setItem("chocoNames", JSON.stringify(list.slice(0, 5))); } catch (e) { /* private mode */ }
  }

  function row(name, tag, head) { return { name: name, tag: tag, head: head }; }

  function draw(r, i, low) {
    var el = document.createElement("div"), isBed = bedrock();
    el.className = "nm"; el.id = "nm" + i; el.dataset.i = i;
    el.setAttribute("role", "option"); el.setAttribute("aria-selected", "false");
    var img = document.createElement("img");
    img.alt = ""; img.loading = "lazy"; img.width = 28; img.height = 28;
    img.onerror = function () { this.style.visibility = "hidden"; };
    if (r.head || !isBed) { img.src = r.head || "https://crafthead.net/avatar/" + encodeURIComponent(r.name) + "/32"; } else { img.style.visibility = "hidden"; }
    var b = document.createElement("b"), rest = document.createElement("span");
    var n = low && r.name.toLowerCase().indexOf(low) === 0 ? low.length : 0;
    b.textContent = r.name.slice(0, n); rest.appendChild(b); rest.appendChild(document.createTextNode(r.name.slice(n)));
    el.appendChild(img); el.appendChild(rest);
    if (r.tag) { var t = document.createElement("small"); t.textContent = r.tag; el.appendChild(t); }
    // arrow to the player's page on NameMC (Java) or mcBedrock.net (Bedrock)
    var a = document.createElement("a"), site = isBed ? "mcBedrock.net" : "NameMC";
    a.className = "nmc"; a.textContent = "↗\uFE0E"; a.title = (isBed ? "Profile on " : "Skins on ") + site; a.tabIndex = -1;
    a.href = (isBed ? "https://mcbedrock.net/players/" : "https://namemc.com/profile/") + encodeURIComponent(r.name);
    a.target = "_blank"; a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", r.name + " on " + site + " (opens a new tab)");
    el.appendChild(a);
    return el;
  }

  // keep: names arrived while the player is already scrolling or picking, so what is on screen stays as it is
  function render(keep) {
    keep = keep === true;
    if (!keep) { want = STEP; }
    var chosen = keep && rows[at] ? rows[at].name : null, top = keep ? box.scrollTop : 0;
    var text = typed(), low = text.toLowerCase(), isBed = bedrock(), seen = {}, old = keep ? rows : [];
    rows = [];
    function add(r) { var k = r.name.toLowerCase(); if (!seen[k]) { seen[k] = 1; rows.push(r); } }
    var live = looked[(isBed ? "b:" : "j:") + low];
    if (live) { add(row(live.name, "Found", live.head)); }
    recent().forEach(function (r) { if (r.bedrock === isBed && r.name.toLowerCase().indexOf(low) === 0) { add(row(r.name, "Used here")); } });
    var names = ready(low);
    names.slice(0, want).forEach(function (n) { add(row(n)); });
    at = -1;
    input.removeAttribute("aria-activedescendant");
    var same = 0; // rows that are on screen already
    while (same < rows.length && same < old.length && rows[same].name === old[same].name && rows[same].tag === old[same].tag) { same++; }
    while (box.children.length > same) { box.removeChild(box.lastChild); }
    var more = document.createDocumentFragment();
    rows.slice(same).forEach(function (r, i) { more.appendChild(draw(r, same + i, low)); });
    box.appendChild(more);
    box.hidden = !rows.length || !found.hidden;
    input.setAttribute("aria-expanded", String(!box.hidden));
    if (chosen) { rows.some(function (r, i) { if (r.name === chosen) { mark(i, true); return true; } return false; }); }
    box.scrollTop = top;
    var all = complete(low) || (got[low] && got[low].is === "part" && !missing(low, 1).length), g = got[low];
    var busy = asked || (g && g.is === "wait") || (g && !all && !isBed && names.length < want);
    var count = Math.max(startingWith(isBed ? pool.bedrock : pool.java, low).length, rows.length).toLocaleString("en-US"); // never goes down
    info.textContent = !found.hidden ? "" :
      !text ? (isBed ? "Phone, PC, PlayStation, Xbox or Switch: type the gamertag you see in Minecraft." : "Scroll and pick, or start typing your name.") :
      !rows.length ? (busy ? "Searching…" : "No match yet. Keep typing the full name.") :
      all ? (count === "1" ? "1 match" : count + " matches") :
      busy ? count + " names so far. Searching for more…" :
      isBed ? "Not here? Type your full gamertag." :
      count + " names so far. Scroll down for more, or keep typing.";
  }
  // the player is near the end of the list: make it longer
  function longer() {
    if (box.hidden || rows.length < want) { return; }
    want += STEP;
    render(true);
    fill();
  }

  function lookUp() {
    clearTimeout(timer);
    clearTimeout(searchTimer);
    searchTimer = setTimeout(fill, 220);
    var text = typed(), isBed = bedrock(), key = (isBed ? "b:" : "j:") + text.toLowerCase();
    if (key in looked || !(isBed ? /^[A-Za-z0-9 ]{3,20}$/ : /^[A-Za-z0-9_]{3,16}$/).test(text)) { return; }
    timer = setTimeout(function () {
      asked++;
      render(true);
      fetch("https://playerdb.co/api/player/" + (isBed ? "xbox/" : "minecraft/") + encodeURIComponent(text))
        .then(function (r) { if (r.status === 429 || r.status >= 500) { throw new Error("busy"); } return r.json(); })
        .then(function (j) {
          var p = j && j.success !== false && j.data && j.data.player;
          looked[key] = p ? { name: p.username, head: p.avatar } : null;
        }, function () { /* offline or busy: Find me still works */ })
        .then(function () { asked--; render(true); });
    }, isBed ? 900 : 400); // the Bedrock check gets busy quickly, so it waits until the typing stops
  }

  function mark(i, still) {
    if (!rows.length) { return; }
    if (box.children[at]) { box.children[at].setAttribute("aria-selected", "false"); }
    at = (i + rows.length) % rows.length;
    var el = box.children[at];
    el.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", el.id);
    if (still) { return; }
    box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2);
    if (at > rows.length - 20) { longer(); }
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
  box.addEventListener("scroll", function () {
    if (box.scrollTop + box.clientHeight > box.scrollHeight - 600) { longer(); }
  }, { passive: true });
  box.addEventListener("click", function (e) { if (e.target.closest(".nmc")) { return; } var el = e.target.closest(".nm"); if (el) { pick(+el.dataset.i); } });
  document.getElementById("itsMe").addEventListener("click", function () {
    var name = document.getElementById("foundName").textContent.replace(/^\./, "");
    remember(bedrock() ? name.replace(/_/g, " ") : name, bedrock()); // the server writes a gamertag's spaces as _
  });
  document.querySelectorAll(".ed").forEach(function (b) { b.addEventListener("click", function () { render(); lookUp(); }); });
  // the list steps aside while "Is this you?" is open, and comes back after it
  new MutationObserver(render).observe(found, { attributes: true, attributeFilter: ["hidden"] });
  render();
})();
