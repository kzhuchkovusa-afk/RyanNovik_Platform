/* Syntax-checks every inline <script> in our HTML files (catches typos without a browser).
   Run: node tools/check_html.mjs */
import fs from "node:fs";

const files = ["index.html", "parent.html", "game-brick-hunt.html", "game-ref-rush.html", "game-dino-match.html"];
let errors = 0;

for (const f of files) {
  const html = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
  let m, n = 0;
  while ((m = re.exec(html))) {
    if (/\bsrc=/.test(m[1])) continue; // external script, nothing inline to check
    n++;
    try {
      // validates syntax without executing
      new Function(m[2]);
      console.log("  ✓ " + f + " (inline script #" + n + ")");
    } catch (e) {
      errors++;
      console.error("  ✗ " + f + " (inline script #" + n + "): " + e.message);
    }
  }
}

console.log(errors ? "\nFAILED: " + errors + " syntax error(s)" : "\nAll inline scripts OK");
process.exit(errors ? 1 : 0);
