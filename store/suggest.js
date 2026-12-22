// Name suggestions under the sign-in box, like Tab in Minecraft's chat: the list gets shorter with every letter.
// Real players come live from vrc.lol's open search (51M+ profiles, no key, 180 requests a minute per visitor:
// https://vrc.lol/minecraft-api-docs). Every answer joins one sorted list, which starts with names.js, and a binary
// search finds the part that matches. The typed name itself is also checked with playerdb.co, so a player who is
// missing from the search still shows up, and if the search is down the page works as before.
(function () {
  "use strict";
  var SEARCH = "https://vrc.lol/minecraft-api?limit=100&suggest=";
  var pool = { java: (window.KNOWN_NAMES || []).slice(), bedrock: [] }; // sorted A-Z without caring about case
  var got = {};      // what the search said for each beginning: "wait", "all" (every name is here) or "part"
  var pauseUntil = 0; // the search asked us to slow down
  var input = document.getElementById("username"), form = document.getElementById("findForm");
  var box = document.getElementById("names"), info = document.getElementById("namesInfo");
  var found = document.getElementById("found");
  if (!input || !box) { return; }
  var rows = [], at = -1, timer = null, searchTimer = null, looked = {}, asked = 0;

  function bedrock() { var on = document.querySelector(".ed.on"); return !!on && on.dataset.ed === "bedrock"; }
  function typed() { return input.value.trim().replace(/^\./, ""); }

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

  // asks the search for one beginning; the answer is how many names came back
  function ask(text) {
    return fetch(SEARCH + encodeURIComponent(text)).then(function (r) {
      if (r.status === 429) { pauseUntil = Date.now() + 1000 * (+r.headers.get("Retry-After") || 20); }
      if (!r.ok) { throw new Error(r.status); }
      return r.json();
    }).then(function (list) {
      list.forEach(function (p) {
        var name = String(p.name || p.username || ""), types = p.types || ["Java"];
        if (types.indexOf("Java") >= 0 && /^[A-Za-z0-9_]{1,16}$/.test(name)) { insert(pool.java, name); }
        if (types.indexOf("Bedrock") >= 0 && /^[A-Za-z0-9_ ]{1,20}$/.test(name)) { insert(pool.bedrock, name); }
      });
      return list.length;
    });
  }
  // true when a shorter beginning already brought every name
  function complete(low) {
    for (var n = low.length; n >= 2; n--) { if (got[low.slice(0, n)] === "all") { return true; } }
    return false;
  }
  function search(text) {
    var low = text.toLowerCase();
    if (!/^[a-z0-9_]{2,16}$/.test(low) || got[low] || complete(low) || Date.now() < pauseUntil) { return; }
    got[low] = "wait";
    ask(low).then(function (n) {
      if (n) { got[low] = n < 100 ? "all" : "part"; return; }
      // Nothing back: either no such name, or so many that the search gave up ("ste"). Longer beginnings tell which.
      if (low.length > 7) { got[low] = "all"; return; }
      return Promise.all(["_", "1", "x"].map(function (c) { return ask(low + c).catch(function () { return 0; }); }))
        .then(function () { got[low] = "part"; });
    }).catch(function () { delete got[low]; }).then(function () { render(true); });
    render(true);
  }

  function recent() { try { return JSON.parse(localStorage.getItem("chocoNames") || "[]") || []; } catch (e) { return []; } }
  function remember(name, isBedrock) {
    var list = recent().filter(function (r) { return !(r.name === name && r.bedrock === isBedrock); });
    list.unshift({ name: name, bedrock: isBedrock });
    try { localStorage.setItem("chocoNames", JSON.stringify(list.slice(0, 5))); } catch (e) { /* private mode */ }
  }

  function row(name, tag, head) { return { name: name, tag: tag, head: head }; }

  // keep: names arrived while the player is already scrolling or picking, so the list must not jump
  function render(keep) {
    var chosen = keep === true && rows[at] ? rows[at].name : null, top = keep === true ? box.scrollTop : 0;
    var text = typed(), low = text.toLowerCase(), isBed = bedrock(), seen = {};
    rows = [];
    function add(r) { var k = r.name.toLowerCase(); if (!seen[k]) { seen[k] = 1; rows.push(r); } }
    var live = looked[(isBed ? "b:" : "j:") + low];
    if (live) { add(row(live.name, "Found", live.head)); }
    recent().forEach(function (r) { if (r.bedrock === isBed && r.name.toLowerCase().indexOf(low) === 0) { add(row(r.name, "Used here")); } });
    startingWith(isBed ? pool.bedrock : pool.java, text).slice(0, 400).forEach(function (n) { add(row(n)); });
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
    box.hidden = !rows.length || !found.hidden;
    input.setAttribute("aria-expanded", String(!box.hidden));
    if (chosen) { rows.some(function (r, i) { if (r.name === chosen) { mark(i); return true; } return false; }); }
    box.scrollTop = top;
    var busy = asked || got[low] === "wait";
    info.textContent = !found.hidden ? "" :
      !text ? (isBed ? "Type your Xbox gamertag and it shows up here." : "Scroll and pick, or start typing your name.") :
      !rows.length ? (busy ? "Searching…" : "No match yet. Keep typing the full name.") :
      busy ? "Searching for more…" :
      rows.length === 1 ? "1 match" :
      complete(low) ? rows.length + " matches" : rows.length + "+ matches. Keep typing to get closer.";
  }

  function lookUp() {
    clearTimeout(timer);
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { search(typed()); }, 220);
    var text = typed(), isBed = bedrock(), key = (isBed ? "b:" : "j:") + text.toLowerCase();
    if (key in looked || !(isBed ? /^[A-Za-z0-9 ]{3,20}$/ : /^[A-Za-z0-9_]{3,16}$/).test(text)) { return; }
    timer = setTimeout(function () {
      asked++;
      render(true);
      fetch("https://playerdb.co/api/player/" + (isBed ? "xbox/" : "minecraft/") + encodeURIComponent(text))
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var p = j && j.success !== false && j.data && j.data.player;
          looked[key] = p ? { name: p.username, head: p.avatar } : null;
        }, function () { /* offline or busy: Find me still works */ })
        .then(function () { asked--; render(true); });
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
