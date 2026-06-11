/* Unit-tests the REAL shared logic (scoring / streak / sessions / sparkline)
   by running assets/kb-shared.js inside a minimal DOM stub. Run: node tools/test_shared.mjs */
import fs from "node:fs";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../assets/kb-shared.js", import.meta.url), "utf8");

const map = new Map();
const localStorage = {
  getItem: (k) => (map.has(k) ? map.get(k) : null),
  setItem: (k, v) => map.set(k, String(v)),
  removeItem: (k) => map.delete(k)
};
const noopEl = () => ({
  style: {}, classList: { add() {}, remove() {}, contains() { return false; } },
  setAttribute() {}, removeAttribute() {}, appendChild() {}, addEventListener() {},
  querySelector() { return null; }, textContent: "", innerHTML: ""
});
const document = {
  readyState: "complete",
  documentElement: { style: { setProperty() {} } },
  addEventListener() {}, createElement: noopEl, createTextNode: () => ({}),
  querySelector() { return null; }, querySelectorAll() { return []; }
};
const sandbox = {
  console, JSON, Math, Date, setTimeout, clearTimeout,
  localStorage, document, navigator: {},
  addEventListener() {}, removeEventListener() {}
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const KB = sandbox.KB;

let pass = 0, fail = 0;
function ok(name, cond) { cond ? (pass++, console.log("  ✓ " + name)) : (fail++, console.error("  ✗ " + name)); }
function eq(name, a, b) { ok(name + "  (" + JSON.stringify(a) + " == " + JSON.stringify(b) + ")", a === b); }

console.log("kb-shared logic tests");

// --- calibrating ---
KB.sessions.reset();
let bp = KB.scoring.brainPower("attention");
eq("0 plays → calibrating", bp.state, "calibrating");
eq("0 plays → plays=0", bp.plays, 0);
eq("spark always length 14", bp.spark.length, 14);

let t = Date.now() - 5 * 864e5;
function addAttn(score, dayOffset) {
  // bypass streak side-effects irrelevant here; use real add
  KB.sessions.add({ skill: "attention", game: "brick-hunt", score, durationSec: 30, ts: t + dayOffset });
}
addAttn(40, 1); addAttn(45, 2);
bp = KB.scoring.brainPower("attention");
eq("2 plays → still calibrating", bp.state, "calibrating");

// --- ready + improvement ---
KB.sessions.reset();
[40, 40, 40, 80, 80, 80].forEach((s, i) => KB.sessions.add({ skill: "attention", game: "brick-hunt", score: s, durationSec: 20, ts: Date.now() - (6 - i) * 3600e3 }));
bp = KB.scoring.brainPower("attention");
eq("6 plays → ready", bp.state, "ready");
eq("baseline = mean(first 3)", bp.baseline, 40);
eq("current = mean(last 3)", bp.current, 80);
eq("deltaPct = +100", bp.deltaPct, 100);

// --- decline shows honestly (signed) ---
KB.sessions.reset();
[90, 90, 90, 60, 60, 60].forEach((s, i) => KB.sessions.add({ skill: "memory", game: "dino-match", score: s, durationSec: 20, ts: Date.now() - (6 - i) * 3600e3 }));
bp = KB.scoring.brainPower("memory");
eq("decline deltaPct negative", bp.deltaPct, -33);
eq("pctSigned formats negative", KB.pctSigned(bp.deltaPct), "−33%");
eq("pctSigned formats positive", KB.pctSigned(12), "+12%");

// --- score clamping ---
KB.sessions.reset();
KB.sessions.add({ skill: "speed", game: "ref-rush", score: 150, durationSec: 10 });
eq("score clamps to 100", KB.sessions.bySkill("speed")[0].score, 100);
KB.sessions.add({ skill: "speed", game: "ref-rush", score: -20, durationSec: 10 });
eq("score clamps to 0", KB.sessions.bySkill("speed")[1].score, 0);

// --- streak ---
map.delete("kb." + KB.PROFILE.id + ".streak");
let s1 = KB.streak.bump();
eq("first bump → 1", s1.count, 1);
let s2 = KB.streak.bump();
eq("same-day bump → still 1", s2.count, 1);
// simulate a continued streak from yesterday
const yesterday = KB.dayKey(Date.now() - 864e5);
KB.store.set(KB.PROFILE.id + ".streak", { count: 5, lastDay: yesterday });
let s3 = KB.streak.bump();
eq("yesterday + today → 6", s3.count, 6);
// gap resets
KB.store.set(KB.PROFILE.id + ".streak", { count: 9, lastDay: KB.dayKey(Date.now() - 3 * 864e5) });
let s4 = KB.streak.bump();
eq("gap → resets to 1", s4.count, 1);

// --- sparkline buckets today ---
KB.sessions.reset();
KB.sessions.add({ skill: "attention", game: "brick-hunt", score: 70, durationSec: 20 });
bp = KB.scoring.brainPower("attention");
eq("today bucket filled", bp.spark[13].value, 70);
eq("older buckets null", bp.spark[0].value, null);

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
