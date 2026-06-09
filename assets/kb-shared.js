/* ============================================================
   Kirill's Game Lab — SHARED JS  (window.KB)
   Reused verbatim by every page. Re-skin via PROFILE + each game CONFIG.
   Framework-free. See 01_SHARED_DATA_MODEL.md for the contract.
   ============================================================ */
(function () {
  "use strict";

  /* ---------- PROFILE (the only per-child block) ---------- */
  var PROFILE = {
    id: "kirill",
    name: "Kirill",
    age: 8,
    avatar: "🦖",
    accent: "#38E1B0",       // mint — gender-neutral
    parentPIN: "1979",
    focus: { attention: 1.0, speed: 0.8, memory: 0.6 },
    boundaries: ["no-violence", "no-scary", "no-religious", "no-gender-stereotypes"]
  };

  var SKILLS = {
    attention: { label: "Focus Power",  icon: "🔍", game: "brick-hunt",
      file: "game-brick-hunt.html", color: "#FFC93C",
      blurb: "Staying on one thing and tuning out the noise." },
    speed:     { label: "Quick Brain",  icon: "⚽", game: "ref-rush",
      file: "game-ref-rush.html",  color: "#4FB7FF",
      blurb: "Reading a situation and deciding fast." },
    memory:    { label: "Memory Power", icon: "🦕", game: "dino-match",
      file: "game-dino-match.html", color: "#FF8A65",
      blurb: "Holding pictures in mind and matching them." }
  };

  /* ---------- tiny DOM helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) for (var k in props) {
      if (k === "class") n.className = props[k];
      else if (k === "html") n.innerHTML = props[k];
      else if (k === "text") n.textContent = props[k];
      else if (k === "style" && typeof props[k] === "object") Object.assign(n.style, props[k]);
      else if (k.slice(0, 2) === "on" && typeof props[k] === "function") n.addEventListener(k.slice(2), props[k]);
      else if (props[k] != null) n.setAttribute(k, props[k]);
    }
    if (kids != null) (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }

  /* ---------- storage (namespaced JSON) ---------- */
  var NS = "kb.";
  var store = {
    get: function (key, fb) {
      try { var v = localStorage.getItem(NS + key); return v == null ? fb : JSON.parse(v); }
      catch (e) { return fb; }
    },
    set: function (key, val) { try { localStorage.setItem(NS + key, JSON.stringify(val)); } catch (e) {} },
    del: function (key) { try { localStorage.removeItem(NS + key); } catch (e) {} }
  };

  /* ---------- dates ---------- */
  function dayKey(ts) {
    var d = new Date(ts);
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }
  function todayKey() { return dayKey(Date.now()); }

  /* ---------- users ---------- */
  var user = {
    current: function () { return store.get("currentUser", null); },
    setCurrent: function (id) { store.set("currentUser", id); },
    logout: function () { store.del("currentUser"); },
    profile: function () { return PROFILE; } // single-child MVP; extend here for siblings
  };

  /* ---------- sessions ---------- */
  function uid() { return "s_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7); }
  var sessions = {
    key: function (id) { return (id || PROFILE.id) + ".sessions"; },
    all: function (id) { return store.get(this.key(id), []); },
    bySkill: function (skill, id) {
      return this.all(id).filter(function (s) { return s.skill === skill; })
        .sort(function (a, b) { return a.ts - b.ts; });
    },
    add: function (s) {
      var rec = {
        id: uid(),
        skill: s.skill,
        game: s.game,
        ts: s.ts || Date.now(),
        score: Math.max(0, Math.min(100, Math.round(s.score))),
        durationSec: Math.round(s.durationSec || 0),
        details: s.details || {}
      };
      var list = this.all();
      list.push(rec);
      if (list.length > 400) list = list.slice(-400); // keep storage bounded
      store.set(this.key(), list);
      streak.bump();
      return rec;
    },
    reset: function (id) { store.del(this.key(id)); store.del((id || PROFILE.id) + ".streak"); }
  };

  /* ---------- scoring → Brain Power ---------- */
  function mean(arr) { return arr.reduce(function (a, b) { return a + b; }, 0) / arr.length; }
  var scoring = {
    SKILLS: SKILLS,
    meta: function (skill) { return SKILLS[skill]; },
    brainPower: function (skill, id) {
      var list = sessions.bySkill(skill, id);
      var plays = list.length;
      var out = { skill: skill, plays: plays, state: "calibrating",
                  baseline: null, current: null, deltaPct: null,
                  spark: this.spark(list), lastTs: plays ? list[plays - 1].ts : null };
      if (plays < 3) return out;
      var scores = list.map(function (s) { return s.score; });
      var baseline = mean(scores.slice(0, 3));
      var current = mean(scores.slice(-3));
      out.state = "ready";
      out.baseline = Math.round(baseline);
      out.current = Math.round(current);
      out.deltaPct = Math.round(((current - baseline) / Math.max(1, baseline)) * 100);
      return out;
    },
    // 14 day buckets, oldest→newest; value = mean score that day or null
    spark: function (list) {
      var byDay = {};
      list.forEach(function (s) { (byDay[dayKey(s.ts)] = byDay[dayKey(s.ts)] || []).push(s.score); });
      var out = [], now = new Date();
      for (var i = 13; i >= 0; i--) {
        var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        var k = dayKey(d.getTime());
        out.push({ key: k, value: byDay[k] ? Math.round(mean(byDay[k])) : null });
      }
      return out;
    }
  };

  /* ---------- streak ---------- */
  var streak = {
    key: function () { return PROFILE.id + ".streak"; },
    get: function () { return store.get(this.key(), { count: 0, lastDay: null }); },
    bump: function () {
      var s = this.get(), t = todayKey();
      if (s.lastDay === t) return s;                     // already counted today
      var y = dayKey(Date.now() - 864e5);
      s.count = (s.lastDay === y) ? s.count + 1 : 1;     // continue or restart
      s.lastDay = t;
      store.set(this.key(), s);
      return s;
    },
    chipText: function () {
      var s = this.get();
      if (!s.count) return "New player 👋";
      return "🔥 " + s.count + " day" + (s.count > 1 ? "s" : "") + " streak";
    }
  };

  /* ---------- audio (iOS-safe, gentle, no-fail) ---------- */
  var audio = {
    ctx: null,
    get enabled() { return store.get("audio", "on") !== "off"; },
    toggle: function () { store.set("audio", this.enabled ? "off" : "on"); return this.enabled; },
    unlock: function () {
      try {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === "suspended") this.ctx.resume();
        // silent kick so iOS counts it as user-initiated
        var b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
        s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      } catch (e) {}
    },
    _tone: function (freq, dur, when, type, peak) {
      if (!this.enabled || !this.ctx) return;
      var t0 = this.ctx.currentTime + (when || 0);
      var o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak || 0.18, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    },
    tap:     function () { this._tone(520, 0.07, 0, "triangle", 0.12); },
    start:   function () { this._tone(523, 0.12, 0, "sine"); this._tone(784, 0.16, 0.1, "sine"); },
    correct: function () { this._tone(660, 0.1, 0, "sine"); this._tone(990, 0.16, 0.09, "sine"); },
    wrong:   function () { this._tone(300, 0.16, 0, "sine", 0.1); }, // soft, never a buzzer
    win:     function () { [523, 659, 784, 1047].forEach(function (f, i) { audio._tone(f, 0.22, i * 0.12, "sine"); }); }
  };

  /* ---------- tiny FX ---------- */
  var fx = {
    confetti: function (n) {
      var colors = ["#FFC93C", "#4FB7FF", "#FF8A65", "#38E1B0", "#C58BFF", "#FF7AA2"];
      n = n || 80;
      for (var i = 0; i < n; i++) {
        (function () {
          var p = el("div", { class: "kb-confetti" });
          p.style.left = Math.random() * 100 + "vw";
          p.style.background = colors[(Math.random() * colors.length) | 0];
          var dur = 1.6 + Math.random() * 1.4, delay = Math.random() * 0.5;
          p.style.animation = "kb-fall " + dur + "s linear " + delay + "s forwards";
          p.style.transform = "rotate(" + (Math.random() * 360) + "deg)";
          document.body.appendChild(p);
          setTimeout(function () { p.remove(); }, (dur + delay) * 1000 + 200);
        })();
      }
    },
    hop: function (node) { if (!node) return; node.classList.remove("kb-hop"); void node.offsetWidth; node.classList.add("kb-hop"); },
    toast: function (msg, ms) {
      var t = $("#kb-toast");
      if (!t) { t = el("div", { id: "kb-toast", class: "kb-toast" }); document.body.appendChild(t); }
      t.textContent = msg; t.setAttribute("data-on", "1");
      clearTimeout(t._t); t._t = setTimeout(function () { t.setAttribute("data-on", "0"); }, ms || 1600);
    }
  };

  /* ---------- navigation (relative paths) ---------- */
  var nav = {
    toHub: function () { location.href = "index.html"; },
    toGame: function (file) { location.href = file; },
    toParent: function () { location.href = "parent.html"; }
  };

  /* ---------- helpers ---------- */
  function pctSigned(n) { return (n >= 0 ? "+" : "−") + Math.abs(n) + "%"; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0; var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function fmtAgo(ts) {
    if (!ts) return "—";
    var d = Math.floor((Date.now() - ts) / 864e5);
    if (d <= 0) return "today";
    if (d === 1) return "yesterday";
    return d + " days ago";
  }

  function hexLum(hex) {
    var c = hex.replace("#", "");
    if (c.length === 3) c = c[0]+c[0]+c[1]+c[1]+c[2]+c[2];
    var r = parseInt(c.slice(0,2),16)/255, g = parseInt(c.slice(2,4),16)/255, b = parseInt(c.slice(4,6),16)/255;
    var f = function (x){ return x <= 0.03928 ? x/12.92 : Math.pow((x+0.055)/1.055, 2.4); };
    return 0.2126*f(r) + 0.7152*f(g) + 0.0722*f(b);
  }

  function applyAccent() {
    var root = document.documentElement;
    root.style.setProperty("--accent", PROFILE.accent);
    root.style.setProperty("--accent-ink", hexLum(PROFILE.accent) > 0.45 ? "#06281f" : "#ffffff");
  }

  /* ---------- boot ---------- */
  function boot() {
    applyAccent();
    // wire iOS audio unlock to the first interaction on every page
    var unlock = function () { audio.unlock(); window.removeEventListener("pointerdown", unlock); window.removeEventListener("touchstart", unlock); };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    // register service worker for offline + installability (best-effort)
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
    }
  }
  function ready(cb) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", cb);
    else cb();
  }

  /* ---------- export ---------- */
  window.KB = {
    PROFILE: PROFILE, SKILLS: SKILLS,
    $: $, $all: $all, el: el,
    store: store, user: user, sessions: sessions, scoring: scoring,
    streak: streak, audio: audio, fx: fx, nav: nav,
    pctSigned: pctSigned, shuffle: shuffle, clamp: clamp, pick: pick,
    fmtAgo: fmtAgo, dayKey: dayKey, todayKey: todayKey,
    ready: ready
  };

  ready(boot);
})();
