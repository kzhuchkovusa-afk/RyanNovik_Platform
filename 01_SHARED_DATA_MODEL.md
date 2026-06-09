# 01 — SHARED DATA MODEL (the contract)

Every screen in **Kirill's Game Lab** reuses one shared module so the suite stays
consistent and *config-driven*. To re-skin the whole thing for a different child you
change **one object** (`PROFILE`) plus each game's small `CONFIG` — the game logic,
storage format, and the parent dashboard never change.

The contract lives in code in two files that every page links **verbatim**:

- `assets/kb-shared.css` — iOS/PWA-safe CSS reset, design tokens, common components.
- `assets/kb-shared.js` — `PROFILE`, storage helpers, session log, scoring, streak,
  audio unlock, tiny FX, navigation. Exposed as the global `window.KB`.

> Why external files instead of copy-pasting into each HTML file? The whole point of
> the brief is "personalize the next child by changing the shared model in *one place*."
> A shared module delivers that literally; duplicating it into 5 files would defeat it.
> It is still framework-free vanilla JS and still installs to the iOS home screen.

---

## PROFILE (the only thing that changes per child)

```js
KB.PROFILE = {
  id: "kirill",
  name: "Kirill",
  age: 8,
  avatar: "🦖",            // tap-your-face login glyph
  accent: "#38E1B0",        // child accent (mint — gender-neutral)
  parentPIN: "1979",        // 4-digit gate for the dashboard
  // focus weighting — attention is primary, fast thinking secondary
  focus: { attention: 1.0, speed: 0.8, memory: 0.6 },
  boundaries: ["no-violence","no-scary","no-religious","no-gender-stereotypes"],
};
```

## SKILLS

Three skills, one game each. Labels/icons/blurbs come from `KB.scoring.SKILLS`.

| key         | label        | game        | file                    |
|-------------|--------------|-------------|-------------------------|
| `attention` | Focus Power  | Brick Hunt  | `game-brick-hunt.html`  |
| `speed`     | Quick Brain  | Ref Rush    | `game-ref-rush.html`    |
| `memory`    | Memory Power | Dino Match  | `game-dino-match.html`  |

## STORAGE (localStorage, JSON, namespaced under `kb.`)

| key                          | shape                                                |
|------------------------------|------------------------------------------------------|
| `kb.currentUser`             | `"kirill"` (last logged-in id, so reload → hub)      |
| `kb.<id>.sessions`           | `Session[]` (append-only gameplay log)               |
| `kb.<id>.streak`             | `{ count:Int, lastDay:"YYYY-MM-DD" }`                |
| `kb.audio`                   | `"on" | "off"`                                       |

### Session (one is appended each time a game finishes)

```js
{
  id: "s_<ts>_<rand>",
  skill: "attention" | "speed" | "memory",
  game:  "brick-hunt" | "ref-rush" | "dino-match",
  ts: 1717900000000,        // epoch ms
  score: 0..100,            // honest in-game performance, normalized BY THE GAME
  durationSec: Number,
  details: { ... }          // game-specific raw metrics (for transparency)
}
```

The **game** is responsible for turning its raw play into a fair `0..100` score
(see each game file). The **dashboard** only aggregates — it never invents numbers.

## SCORING → "Brain Power" (computed in `KB.scoring.brainPower(skill)`)

```
sessions = log for this skill, sorted oldest→newest
plays    = sessions.length
if plays < 3        → { state:"calibrating", plays }      // never a fake number
baseline = mean(score of first 3 plays)
current  = mean(score of last  3 plays)
deltaPct = round((current - baseline) / max(1,baseline) * 100)   // signed, honest
spark    = 14 entries, one per day (today-13..today): mean score that day or null
```

The dashboard shows **baseline → current**, **"+N% since start"** (signed), and the
14-day sparkline. Under 3 plays a skill reads **"Calibrating"**. Framing is honest:
this is *in-game progress over time*, not a clinical test.

## STREAK

`KB.streak.bump()` is called once per finished game. Same-day = no change;
yesterday = +1; older/none = reset to 1. The hub shows `🔥 N day streak`.

## AUDIO (iOS-safe)

`KB.audio.unlock()` is wired to the first `pointerdown` on every page (WebAudio
resume + silent buffer) so sound works on iOS. Helpers: `tap/correct/wrong/win/start`
are gentle synthesized tones — **no harsh buzzers** (no-fail feel). Mutable via
`KB.audio.toggle()`, persisted in `kb.audio`.

## NAVIGATION

`KB.nav.toHub()`, `KB.nav.toGame(file)`, `KB.nav.toParent()` — all relative paths so
it works on Netlify and from the home screen.

---

## BOUNDARIES (enforced in content, not just words)

- **No violence / combat.** Brick Hunt is *building only* (no mobs/weapons). Ref Rush
  is refereeing & racing signals, never tackles or crashes.
- **No scary / monsters.** Dinosaurs are friendly: a win is a **happy hop, never a roar**.
- **No religious content.**
- **No gender stereotypes** in art or copy — neutral accent, neutral encouragement.

## PWA / iOS HEAD (every page includes this verbatim)

```html
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#101a33">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<link rel="manifest" href="manifest.json">
```
