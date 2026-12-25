# The check before a deploy

```
npm run build
npm run check
```

It opens every sim in a headless browser, plays about a minute of each scene, presses the buttons and prints one line per
scene: `ok`, or `FAIL` with what is wrong. It ends with an error when anything is, so a deploy can wait for it. A full run
takes about fifteen minutes on four cores. Something every sim has wrong is printed once. It needs the cache from `npm run assets` (`.cache-render`) and Playwright.

| Command | What it does |
|---|---|
| `npm run check` | every sim, the homescreen, the loadout builder, the source and the files |
| `npm run check -- zulrah toa:akkha` | one sim, or one scene of it |
| `npm run check -- --list` | the names of all scenes |
| `npm run check -- inferno --seed 7` | other luck: the same seed (1 unless you say) plays the same fights every time |
| `npm run check -- --no-ui` | leave out the buttons and windows |
| `npm run check -- --selftest` | put old bugs back one at a time; each has to be found |
| `npm run check -- --shots` | a picture of every scene's end in `.check/` |

`--jobs N` sets how many scenes run at once and `--ticks N` how long the fight lasts (100). `.check/report.json` has the
last full run.

## What it looks for

- **Ticks.** 600 ms apart, still on time after frames that hang for 150, 350 and 700 ms, never bunched up; 50 client
  cycles a second. No game code that waits on real time (`setTimeout`) instead of ticks.
- **Facing.** Every map object a sim draws itself stands the way the game's map has it. Attackers face you a tick after
  they attack. Npc sizes and turn speeds match the cache.
- **Hits and projectiles.** Each hit is compared with the drawn landing of its projectile: not earlier, and not more than
  a tick later.
- **Things not drawn.** Projectiles and ground graphics that never appear, attackable npcs without a model, animations and
  graphics that aren't in the asset bundle, things that blink out for a tick.
- **Clicking.** Everything with an option can be hit with the mouse from some side, and using it gets you there. The tile
  under the mouse is the tile you walk to. A dropped item shows and can be picked up.
- **Fights.** Your hits land, something attacks you, nothing leaves the map or stays
  standing on you, a restart brings everything back.
- **Buttons and windows**, at three window sizes. Nothing covered, off the screen or cut off; toggles change and look
  different when on; Escape closes a window and only that; the game's own tabs open; after a death "Try again" works.
- **Files.** Missing files, requests to other sites, console errors, crashes, and Cloudflare's limits on files.

## What it can't tell

- Whether a mechanic, damage, attack speed or timing is right **compared with the real game**. A wrong number that is
  drawn and lands consistently passes. That takes the wiki or a recording.
- Whether something looks or sounds right: a wrong model, colour or sound that does load passes.
- Anything it doesn't get to. Its player is simple and can't die: it hits the nearest thing and doesn't pray, dodge or
  solve puzzles, so later phases are only seen where a scene starts in them (`PHASES` in `scenarios.mjs`), and the puzzle
  rooms (`QUIET`) are only checked for clicking, facing and drawing.
- How smooth it is on a real computer. The browser here has no graphics card and a clock of its own.

## When it fails

Fix the sim. If the finding is fine as it is, add it to `scripts/check/known.mjs` with the reason; it then prints as
`known` and a full run says when it no longer turns up.

For a new kind of bug, add the check (`page-audit.js` for the fight, `page-ui.js` and `ui.mjs` for the buttons,
`source.mjs` for the code) and a way to put the bug back in `breaks.mjs`, then run `--selftest`.

A new boss is picked up from its `card.ts`. Add its later phases to `PHASES`.

## How it works

The page's clock (`performance.now` and `requestAnimationFrame`) is replaced by one the check moves itself
(`page-clock.js`), so the engine's own loop plays the same fight on a slow and a fast computer, faster than real time.
Most frames are placed but not painted, since software rendering would take most of the run. What the map and the npcs
should look like is read from the game cache (`cache-truth.mjs`).
