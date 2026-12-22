// ChocolateCraft: what makes every button feel like snapping a square of chocolate.
// A press breaks off crumbs, plays a short snap made in the browser (no sound files), and springs back.
(function () {
  var BUTTONS = "button, a.door, a.brand, nav a";
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var CHOC = ["#54270F", "#7A3C1B", "#9A5429", "#C98A4B"], GOLD = ["#F5B82E", "#FFE08A", "#7A3C1B", "#C4252B"];

  // ---------------------------------------------------------------- sound
  var soundOn = true;
  try { soundOn = localStorage.getItem("chocoSound") !== "off"; } catch (e) { /* private mode */ }
  var ctx = null, noise = null;
  function audio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { return null; }
    if (!ctx) {
      ctx = new AC();
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
      var d = noise.getChannelData(0);
      for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
    }
    if (ctx.state === "suspended") { ctx.resume(); }
    return ctx;
  }
  function crack(at, freq, vol, len) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.1;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(at); s.stop(at + len);
  }
  function tone(at, from, to, vol, len, type) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + len);
  }
  function play(kind) {
    if (!soundOn || !audio()) { return; }
    var t = ctx.currentTime + 0.005, v = 0.94 + Math.random() * 0.12; // never exactly the same twice
    if (kind === "tick") { crack(t, 3200 * v, 0.1, 0.025); tone(t, 420 * v, 260, 0.06, 0.05); return; }
    if (kind === "no") { tone(t, 210 * v, 95, 0.2, 0.12); crack(t, 900 * v, 0.1, 0.05); return; }
    // snap: two quick cracks and a low thud
    crack(t, 2600 * v, 0.3, 0.035); crack(t + 0.022, 1700 * v, 0.2, 0.05); tone(t, 190 * v, 80, 0.2, 0.09);
    if (kind === "yes") { tone(t + 0.05, 659, 662, 0.07, 0.16, "triangle"); tone(t + 0.12, 988, 992, 0.07, 0.24, "triangle"); }
  }

  // ---------------------------------------------------------------- crumbs
  function crumbs(x, y, n, colors) {
    if (calm.matches || !document.body.animate || document.getElementsByClassName("crumb").length > 70) { return; }
    for (var i = 0; i < n; i++) {
      var c = document.createElement("i"), size = 5 + Math.random() * 8;
      c.className = "crumb"; c.setAttribute("aria-hidden", "true");
      c.style.width = size + "px"; c.style.height = size * (0.7 + Math.random() * 0.5) + "px";
      c.style.background = colors[i % colors.length];
      document.body.appendChild(c);
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.5, v = 170 + Math.random() * 240, vx = Math.cos(a) * v, vy = Math.sin(a) * v;
      var spin = (Math.random() - 0.5) * 900, life = 0.55 + Math.random() * 0.3, frames = [];
      for (var k = 0; k <= 8; k++) {
        var s = life * k / 8;
        frames.push({ transform: "translate(" + (x + vx * s - size / 2) + "px," + (y + vy * s + 720 * s * s - size / 2) + "px) rotate(" + spin * s + "deg)", opacity: k < 6 ? 1 : (8 - k) / 2 });
      }
      c.animate(frames, { duration: life * 1000, easing: "linear" }).onfinish = function () { this.effect.target.remove(); };
    }
  }

  function kindOf(b) {
    if (b.matches(".ok, .buy, .gold-btn, .cart-btn, .find-btn, .shop, .door.store")) { return "yes"; }
    if (b.matches(".no, .rm, .x, .out")) { return "no"; }
    if (b.matches(".btn, .copy, .door, .top a")) { return "snap"; }
    return "tick";
  }
  function pop(b) { b.classList.remove("popped"); void b.offsetWidth; b.classList.add("popped"); }
  function press(b, x, y) {
    var kind = kindOf(b);
    play(kind);
    crumbs(x, y, kind === "yes" ? 14 : kind === "snap" ? 9 : 5, kind === "yes" ? GOLD : CHOC);
  }
  function hit(e) { var b = e.target.closest && e.target.closest(BUTTONS); return b && !b.disabled ? b : null; }

  // a mouse feels it on the way down; a finger on the tap (so scrolling over a button stays quiet); a keyboard on the click
  var downOn = null;
  document.addEventListener("pointerdown", function (e) {
    downOn = null;
    var b = hit(e);
    if (b && e.pointerType === "mouse" && e.button === 0) { downOn = b; press(b, e.clientX, e.clientY); }
  });
  document.addEventListener("click", function (e) {
    var b = hit(e);
    if (!b) { return; }
    if (downOn !== b) {
      var r = b.getBoundingClientRect(), key = e.detail === 0;
      press(b, key ? r.left + r.width / 2 : e.clientX, key ? r.top + r.height / 2 : e.clientY);
      if (navigator.vibrate && !key) { navigator.vibrate(8); }
    }
    downOn = null;
    pop(b);
  }, true);

  // ---------------------------------------------------------------- small rewards
  // "Copied!" turns green
  document.querySelectorAll("button.copy").forEach(function (b) {
    new MutationObserver(function () { b.classList.toggle("done", /^Copied/.test(b.textContent)); }).observe(b, { childList: true, characterData: true, subtree: true });
  });
  // something landed in the cart: the cart button jumps
  var count = document.getElementById("cartCount"), last = 0;
  if (count) {
    new MutationObserver(function () {
      var n = +count.textContent || 0, cart = document.getElementById("cartBtn");
      if (n > last && !cart.hidden) { var r = cart.getBoundingClientRect(); pop(cart); crumbs(r.left + r.width / 2, r.top, 8, GOLD); }
      last = n;
    }).observe(count, { childList: true, characterData: true, subtree: true });
  }

  // sound on/off, remembered in this browser
  var slot = document.querySelector("[data-sound]");
  if (slot) {
    var s = document.createElement("button");
    s.type = "button"; s.className = "sound";
    var show = function () { s.textContent = soundOn ? "🔊" : "🔇"; s.setAttribute("aria-pressed", soundOn); s.setAttribute("aria-label", "Button sounds"); s.title = soundOn ? "Button sounds: on" : "Button sounds: off"; };
    s.addEventListener("click", function () {
      soundOn = !soundOn;
      try { localStorage.setItem("chocoSound", soundOn ? "on" : "off"); } catch (e) { /* private mode */ }
      show(); play("snap");
    });
    show(); slot.appendChild(s);
  }
})();
