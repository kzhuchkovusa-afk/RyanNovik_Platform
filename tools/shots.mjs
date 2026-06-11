/* Capture iPhone-sized screenshots of every screen for visual QA. */
import { createRequire } from "module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("/opt/node22/lib/node_modules/playwright");

const BASE = process.env.BASE || "http://localhost:8088";
const OUT = new URL("./shots/", import.meta.url);
fs.mkdirSync(OUT, { recursive: true });
const shot = (page, name, full = false) => page.screenshot({ path: new URL(name + ".png", OUT).pathname, fullPage: full });

function seedHistory() {
  const now = Date.now(), day = 864e5;
  const mk = (skill, game, score, d) => ({ id: "s_" + Math.random().toString(36).slice(2), skill, game, ts: now - d * day + Math.random() * 36e5, score, durationSec: 40, details: {} });
  const out = [];
  [[12,55],[11,58],[9,61],[7,66],[5,71],[3,78],[1,84],[0,88]].forEach(([d,s]) => out.push(mk("attention","brick-hunt",s,d)));
  [[10,50],[8,57],[6,62],[4,67],[2,74],[0,80]].forEach(([d,s]) => out.push(mk("speed","ref-rush",s,d)));
  [[9,60],[6,66],[3,72],[1,77],[0,83]].forEach(([d,s]) => out.push(mk("memory","dino-match",s,d)));
  out.sort((a,b) => a.ts - b.ts);
  localStorage.setItem("kb.kirill.sessions", JSON.stringify(out));
  localStorage.setItem("kb.currentUser", JSON.stringify("kirill"));
  localStorage.setItem("kb.kirill.streak", JSON.stringify({ count: 5, lastDay: new Date().toISOString().slice(0,10) }));
}

(async () => {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const page = await browser.newPage({ ...devices["iPhone 12"], deviceScaleFactor: 2 });

  // hub (seed first so streak shows)
  await page.goto(BASE + "/index.html", { waitUntil: "load" });
  await page.evaluate(seedHistory);
  await page.goto(BASE + "/index.html", { waitUntil: "load" });
  await page.waitForTimeout(300);
  await shot(page, "1-hub");

  // brick hunt — first round (find-it)
  await page.goto(BASE + "/game-brick-hunt.html", { waitUntil: "load" });
  await shot(page, "2-brick-start");
  await page.click("#startBtn"); await page.waitForTimeout(400);
  await shot(page, "3-brick-find");

  // ref rush — advance to a "goal or no goal" call
  await page.goto(BASE + "/game-ref-rush.html", { waitUntil: "load" });
  await page.click("#startBtn");
  for (let i = 0; i < 40; i++) {
    const isGoal = await page.evaluate(() => !!document.querySelector(".goalbox"));
    if (isGoal) break;
    // clear non-goal rounds quickly (green / others) without finishing
    await page.evaluate(() => {
      const light = document.querySelector(".light");
      if (light && light.classList.contains("go")) return light.click();
      const vs = document.querySelector(".vs"); if (vs) return document.querySelector("#choices button").click();
      const opt = document.querySelector(".opt"); if (opt) { const p = document.getElementById("prompt").textContent; ([...document.querySelectorAll(".opt")].find(o => p.includes(o.textContent)) || opt).click(); }
    });
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(200);
  await shot(page, "4-ref-call");

  // dino — reveal a matched pair
  await page.goto(BASE + "/game-dino-match.html", { waitUntil: "load" });
  await page.click("#startBtn"); await page.waitForTimeout(300);
  await page.evaluate(() => {
    const by = {}; [...document.querySelectorAll(".card")].forEach(c => { const s = c.getAttribute("data-sym"); (by[s] = by[s] || []).push(c); });
    for (const s in by) if (by[s].length >= 2) { by[s][0].click(); by[s][1].click(); break; }
    // also flip one more for visual interest
    const f = [...document.querySelectorAll(".card")].find(c => !c.classList.contains("flip") && !c.classList.contains("done")); if (f) f.click();
  });
  await page.waitForTimeout(350);
  await shot(page, "5-dino-play");

  // parent dashboard
  await page.goto(BASE + "/parent.html", { waitUntil: "load" });
  await shot(page, "6-parent-pin");
  await page.evaluate(() => { ["1","9","7","9"].forEach(d => [...document.querySelectorAll(".key")].find(b => b.textContent === d).click()); });
  await page.waitForSelector("#dash:not([hidden])");
  await page.waitForTimeout(300);
  await shot(page, "7-parent-dash", true);

  await browser.close();
  console.log("screenshots written to tools/shots/");
})();
