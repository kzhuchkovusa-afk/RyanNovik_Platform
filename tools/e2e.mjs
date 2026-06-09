/* End-to-end smoke test with Playwright (headless Chromium).
   Auto-plays every game to completion, verifies sessions are saved, then drives the
   parent PIN pad and checks the dashboard shows real scores (not "Calibrating").
   Run via tools/run_e2e.sh (starts a static server first). */
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { chromium } = require("/opt/node22/lib/node_modules/playwright");

const BASE = process.env.BASE || "http://localhost:8088";
let pass = 0, fail = 0;
const ok = (n, c) => (c ? (pass++, console.log("  ✓ " + n)) : (fail++, console.error("  ✗ " + n)));

/* ---- in-page solvers (serialized to the browser; DOM-only) ---- */
function solveDino() {
  if (document.getElementById("done") && !document.getElementById("done").hidden) return "done";
  const cards = [...document.querySelectorAll(".card")].filter(c => !c.classList.contains("done") && !c.classList.contains("flip"));
  const by = {};
  cards.forEach(c => { const s = c.getAttribute("data-sym"); (by[s] = by[s] || []).push(c); });
  for (const s in by) if (by[s].length >= 2) { by[s][0].click(); by[s][1].click(); return "solved"; }
  return "wait";
}
function solveBrick() {
  if (!document.getElementById("done").hidden) return "done";
  const stage = document.getElementById("stage");
  const boardA = document.getElementById("boardA");
  if (boardA) { // spot-the-difference: click B cells whose emoji differs from A by index
    const a = [...boardA.querySelectorAll(".cell")];
    const b = [...document.querySelectorAll(".boards2 .board:not(#boardA) .cell")];
    let acted = false;
    b.forEach((c, i) => { if (!c.classList.contains("hit") && a[i] && c.textContent !== a[i].textContent) { c.click(); acted = true; } });
    return acted ? "solved" : "wait";
  }
  if (stage.querySelector('.cell[aria-label="target"]')) { // find-it
    const t = [...stage.querySelectorAll('.cell[aria-label="target"]')].filter(c => !c.classList.contains("hit"));
    if (t.length) { t.forEach(c => c.click()); return "solved"; }
    return "wait";
  }
  const cells = [...stage.querySelectorAll(".board .cell")]; // odd-one-out: click the minority emoji
  if (cells.length) {
    const count = {}; cells.forEach(c => count[c.textContent] = (count[c.textContent] || 0) + 1);
    let odd = null, min = 1e9; for (const k in count) if (count[k] < min) { min = count[k]; odd = k; }
    const c = cells.find(x => x.textContent === odd && !x.classList.contains("hit"));
    if (c) { c.click(); return "solved"; }
  }
  return "wait";
}
function solveRef() {
  if (!document.getElementById("done").hidden) return "done";
  const scene = document.getElementById("scene"), choices = document.getElementById("choices");
  const light = scene.querySelector(".light");
  if (light) { if (light.classList.contains("go")) { light.click(); return "solved"; } return "wait"; }
  const goalbox = scene.querySelector(".goalbox");
  if (goalbox) {
    const ball = goalbox.querySelector(".ball");
    const isGoal = ball.style.left === "47%" && ball.style.top === "50%";
    const btns = [...choices.querySelectorAll("button")];
    const goalBtn = btns.find(b => /^GOAL/.test(b.textContent));
    const noBtn = btns.find(b => /NO GOAL/.test(b.textContent));
    (isGoal ? goalBtn : noBtn).click(); return "solved";
  }
  const vs = scene.querySelector(".vs");
  if (vs) {
    const sp = vs.querySelectorAll("span");
    const same = sp[0].textContent === sp[2].textContent;
    const btns = [...choices.querySelectorAll("button")];
    (same ? btns.find(b => /SAME/.test(b.textContent)) : btns.find(b => /DIFFERENT/.test(b.textContent))).click();
    return "solved";
  }
  const opts = [...scene.querySelectorAll(".opt")];
  if (opts.length) {
    const prompt = document.getElementById("prompt").textContent;
    const t = opts.find(o => prompt.includes(o.textContent));
    if (t) { t.click(); return "solved"; }
  }
  return "wait";
}

(async () => {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", e => pageErrors.push(e.message));

  async function play(file, solver, n) {
    for (let t = 0; t < n; t++) {
      await page.goto(BASE + "/" + file, { waitUntil: "load" });
      await page.waitForSelector("#startBtn");
      await page.click("#startBtn");
      let done = false;
      for (let i = 0; i < 500 && !done; i++) {
        const r = await page.evaluate(solver);
        if (r === "done") { done = true; break; }
        await page.waitForTimeout(r === "solved" ? 720 : 150);
      }
      if (!done) throw new Error(file + ": did not finish play #" + (t + 1));
    }
  }

  try {
    console.log("e2e: hub login");
    await page.goto(BASE + "/index.html", { waitUntil: "load" });
    await page.waitForSelector(".kb-face");
    await page.click(".kb-face");
    ok("hub shows after login", await page.evaluate(() => !document.getElementById("hub").hidden));
    ok("three game tiles present", (await page.$$(".kb-tile")).length === 3);

    console.log("e2e: playing games (3x each)");
    await play("game-dino-match.html", solveDino, 3);
    await play("game-brick-hunt.html", solveBrick, 3);
    await play("game-ref-rush.html", solveRef, 3);

    const counts = await page.evaluate(() => {
      const a = JSON.parse(localStorage.getItem("kb.kirill.sessions") || "[]");
      const c = {}; a.forEach(s => c[s.skill] = (c[s.skill] || 0) + 1); return c;
    });
    ok("memory sessions saved (≥3)", counts.memory >= 3);
    ok("attention sessions saved (≥3)", counts.attention >= 3);
    ok("speed sessions saved (≥3)", counts.speed >= 3);

    const sample = await page.evaluate(() => JSON.parse(localStorage.getItem("kb.kirill.sessions") || "[]")[0]);
    ok("session has 0–100 score", sample && sample.score >= 0 && sample.score <= 100);

    console.log("e2e: parent dashboard");
    await page.goto(BASE + "/parent.html", { waitUntil: "load" });
    await page.waitForSelector(".key");
    await page.evaluate(() => { ["1", "9", "7", "9"].forEach(d => { [...document.querySelectorAll(".key")].find(b => b.textContent === d).click(); }); });
    await page.waitForSelector("#dash:not([hidden])", { timeout: 4000 });
    ok("correct PIN opens dashboard", await page.evaluate(() => !document.getElementById("dash").hidden));

    const cards = await page.evaluate(() => [...document.querySelectorAll(".bp-card")].map(c => ({
      calib: /Calibrating/.test(c.textContent),
      num: (c.querySelector(".bp-score .num") || {}).textContent || null,
      hasSpark: !!c.querySelector("svg")
    })));
    ok("dashboard has 3 cards", cards.length === 3);
    ok("no card is Calibrating after 3 plays", cards.every(c => !c.calib));
    ok("every card shows a numeric Brain Power score", cards.every(c => c.num && /^\d+$/.test(c.num)));
    ok("every card shows a sparkline", cards.every(c => c.hasSpark));

    ok("no uncaught page errors anywhere", pageErrors.length === 0);
    if (pageErrors.length) console.error("   pageerrors:", pageErrors);
  } catch (e) {
    fail++; console.error("  ✗ EXCEPTION: " + e.message);
  } finally {
    await browser.close();
  }

  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
