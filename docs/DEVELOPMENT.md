# Development notes

How the site is built, how to add a boss, and per-boss details and guessed numbers. Before a deploy, `npm run check`
plays every sim and looks for the bugs the site has had: [CHECKS.md](CHECKS.md).

Some encounter data was generated from a private OpenRune server project (`scripts/gen-sounds.mjs` and
`scripts/gen-wardens.mjs` read its files). The output is committed in `src/generated/`; without those files the two
scripts keep it as is.

## How it is built

- Engine: [OldSchoolSDK](https://github.com/OldSchoolSDK/osrs-sdk) (GPL-3), pinned in
  `scripts/setup-deps.sh` and patched by `patches/osrs-sdk-cox.patch`: animated locs (Olm is
  made of them), single-room scenes cut from a cache region (`rooms` assets: one plane and tile
  rectangle or several planes seen from above, optionally showing some locs as others, e.g. planted roots), floor
  heights for rooms that aren't flat (units, outlines, projectiles and the camera follow the floor), static map collision
  with walls in pathing, NPC steps and line of sight, and left-click options on NPCs that can't
  be attacked (feeding a grub, picking a blossom).
  `patches/osrs-sdk-hitsplats.patch` adds the poison and venom hitsplats (applied after the cox patch;
  keep its hunks out of the cox patch when regenerating that one from `git diff`).
  `patches/osrs-sdk-ticks.patch` keeps the 600 ms tick after a stall: the engine used to run every missed tick
  one frame apart once the page caught up (a slow first acid phase, a busy machine), so fights jumped ahead.
  `patches/osrs-sdk-perf.patch` keeps the frame cheap: a textured model draws one call per run of faces
  sharing a texture (not one per triangle), and an actor builds a spotanim's mesh only once one is attached
  to it (not a hidden mesh for every spotanim in the bundle).
  `patches/osrs-sdk-tooltip.patch` keeps the hover text inside the game view (it ran under the sidebar
  when hovering the inventory's right column).
  `patches/osrs-sdk-level-text.patch` writes the hover level the game's way, "(level-725)", and leaves it
  out for npcs whose cache level is 0 (most raid npcs); every npc's level comes from its cache definition
  (`scripts/gen-npc-levels.mjs`, part of `npm run gen`, -> `src/generated/npc-levels.ts`).
  `patches/osrs-sdk-styles.patch` names the combat tab's buttons the way the game does (Chop, Slash, Lunge,
  Block for a sword; Flick, Lash, Deflect for a whip) for every weapon category, draws a button even where
  the engine has no icon for that category, and lets a weapon name its own buttons. Gear-setup weapons pick
  their category by name (`src/core/weaponStyles.ts`), so each button also hits with its own attack type.
  This directory is GPL-3 for that reason (`LICENSE`).
  `patches/osrs-sdk-lighting.patch` lights locs with negative contrast (the Gauntlet's glass
  floor tiles) the way the client does. `patches/osrs-sdk-kits.patch` draws the player's bare body
  parts from the cache identity kits (`kits` assets, `src/boss-kit/kits.ts`), hidden the way worn
  gear hides them, so a player in only a few pieces (the Gauntlet) isn't half invisible.
  `patches/osrs-sdk-terrain-click.patch` places a click where the mouse ray first meets the drawn cache terrain
  (its own triangles, so steep slopes in Scabaras, the Barrows hills and tunnels pick the tile under the mouse),
  or the room's floor heights where the floor you stand on isn't that terrain (Akkha's platform over a pit), not a
  flat plane at ground level, so a raised stair, bridge or corridor (Duke Sucellus' asylum) can be clicked; the hovered
  tile, true tiles and tile markers are drawn on that floor too.
  `patches/osrs-sdk-camera.patch` lets a region start the camera at its own pitch and zoom (`initialCamera`), never
  closer than the player had it, so a boss taller than the screen (TzKal-Zuk) starts in view.
  `patches/osrs-sdk-turn.patch` lets a unit set its own turn speed (`turnRate`); monsters use their cache
  npc's rotation speed (`NPC_TURN` in `src/generated/npc-levels.ts`, 0 for Duke's and the Hueycoatl's forms).
  `patches/osrs-sdk-solid-npcs.patch` lets a unit block the player's path (`blocksPlayers`), for the few solid npcs
  (see "Standing under a boss").
  `patches/osrs-sdk-spotcap.patch` drops a spot animation when the renderer's instance pool is full instead of
  throwing every frame.
  `patches/osrs-sdk-world-items.patch` puts items on the floor in the 3D view (the engine only drew them in its 2D
  view): a dropped item shows as its inventory icon standing on its tile, hovering or left-clicking it gives "Take",
  right-click lists Take for each item there, and the player walks over and picks it up on arrival. A stackable joins
  the stack already carried, even with a full pack; anything else needs a free slot or stays on the floor with the
  game's "You don't have enough inventory space to hold that item." (`Player.gameMessage`, wired to the chat box).
  `patches/osrs-sdk-boss-bar.patch` lets a boss show something else in the top boss bar, in its own colours
  (`bossBar()` on the mob): the Doom of Mokhaiotl's shield, in blue, while it is shielded.
  `patches/osrs-sdk-texture-anim.patch` scrolls animated cache textures the way the client does (the fire and infernal
  capes' lava, lava pools, waterfalls): the asset build keeps each texture's direction and speed, and the model moves
  the texture `speed` of its 128 pixels each 20 ms client cycle.
  `patches/osrs-sdk-z-side-panels.patch` (named to apply last) makes the side panels read like the game's: hover names,
  one grid for where a prayer or spell is drawn and clicked, real numbers over the painted-in ones, quick-prayer
  setup, skills and total level, unarmed combat options. The page fills two hooks (`src/site/PanelWindows.tsx`): "View
  equipment stats" and a skill's level. It also fits the Loadout window to a laptop screen and lets the sidebar drop
  "Advanced settings" (those options live in Settings > Game).
- The asset build reads the cache through `scripts/reader` (the pinned osrscachereader plus
  loc recolours and regions stitched across map squares).
- Tick eating: npc hits are capped at the player's hitpoints when they are rolled, not when they land, so food
  eaten in between is kept (the wiki's rule, also [Scim.GG](https://github.com/scimgg/scimgg)'s
  `docs/architecture/tick-eating.md`). Engine weapon rolls (`Weapon.rollDamage`, so `FxBridge.npcHit` and the
  bosses' `roll` hooks) always did; delayed `Fx.hazard` hits now do too, capped when they are queued.
- Encounter logic is engine-neutral TypeScript ported from the lab's OpenRune content
  (`src/cox/olm`, `src/cox/rooms`, `src/toa/rooms`), checked against the OSRS wiki and unit tested with `node --test`.
- Room floors (`src/cox/data/rooms.ts`, `src/bosses/<key>/rooms.ts`) and their collision (`scripts/gen-collision.mjs`, from
  tile settings and loc footprints/walls in the cache) come straight from the cache. Both read it through
  `scripts/reader`, the pinned cache reader plus two things it lacks: regions with y of 128 or more are a
  64x64 window stitched from two regions (for arenas across a region border, like Zulrah's shrine), and loc
  recolours and retextures, which the reader decodes but never applied (pillars and rocks kept their
  model's own colours).
- `src/cox/sdk` and `src/toa/sdk` run that logic inside the engine: units, projectiles, graphics, hits, prayers.
- Projectiles (`fx.projectile(from, to, spot, ticks, heights)`) take the client's own numbers: start and end height in
  full cache units (128 a tile; old-protocol and Kronos heights are quarter units, 43 there is 172 here), `delay` and
  `travel` in 20 ms client cycles (the server's startTime and endTime - startTime), the slope `angle` (1/256ths of a turn)
  and `progress` (cache units it starts out along its path). With an angle or progress it flies the client's curve
  (`src/boss-kit/clientFlight.ts`): leave at the angle, fall at a constant rate onto the target, model pitched along it,
  so angle 0 still drops onto you rather than flying straight. With `travel` it lands when the client's would, which
  is often a tick before the hit (the server hits 1 + endTime/30 ticks after launch). Numbers come from the server
  ports' captures or the cache projanims (`magic_spell`, `bolt`, `crystal_*`), listed per boss under its own notes.
- Item icons (`scripts/gen-item-icons.mjs`, run by `npm run assets`) are rendered from each
  item's inventory model the way the game client draws its 36x32 sprites, textured faces included (a fire cape is
  its lava texture lit by the face's brightness, not the face's placeholder colour, which drew it white).
- Gameval names (`npc.olm_head`, `seq.olm_head_idle_front`, ...) are the same names the server
  uses; `scripts/gen-gamevals.mjs` resolves them to cache ids.

## Run

```sh
npm run setup     # fetches + builds the pinned engine and cache reader (once)
npm run assets    # downloads the OSRS cache from OpenRS2 and extracts models/scenes, item icons and site sprites (once)
npm run gen       # gameval ids, room collision, gear-setup items (after changing names, rooms or gear.ts)
npm run build && npm run art   # optional: homescreen banners (wiki screenshots + shots of sims without one; needs Playwright)
npm start         # http://127.0.0.1:8000 (homescreen), play.html?sim=<key> for one sim
```

`npm run build` makes a production build in `dist/` (`npm start` serves a development one). `dist/_headers` lets
Cloudflare tell browsers to keep the content-hashed game assets; the page asks for the asset manifest as
`manifest.json?v=<hash>`, so a new asset build is picked up at once.

## Tab keys

Every sim switches side tabs with keys like the game client: F1 combat, F2 skills, F4 worn equipment, F5 prayer,
F6 spellbook, F10 settings and Esc inventory. **Keys** in the sidebar picks a key per tab (F1-F12, Esc or the
number row) or the **Number keys** preset (1-7 in tab-bar order); the choice is saved in the browser for every
boss (`src/site/tabKeys.ts`). The engine's own key setting in its in-game Settings tab stays in step.

## Death screen

After a death the screen names the hit that killed you, what to do about it, and the last hits with whether each was
avoidable (`src/core/deathReport.ts`, `src/site/DeathReportCard.tsx`). `src/bosses/<key>/deaths.ts` holds the words,
keyed by the name the stats show for the hit, or `"name/style"` (melee, range, magic) where one monster has several
attacks. `pray: null` means moving is the answer, `chip: true` that nothing is. Without a tip, a hit asks for the
prayer of its style. `test/deathReport.test.ts` fails when a named hit has no tip.

- Give every `Fx.hazard` a source name, and `need` when its style alone doesn't say which prayer stops it.
- "Practise this attack" (`src/site/practiseAttack.ts`) winds the fight back `lead` ticks (default 8) before the hit.
  When the boss has a drill for that hit, the button opens the drill instead (`drillFor`, see Drills).

## Guides

A boss with `src/bosses/<key>/guide.ts` gets a **Guide** button on the homescreen and in its sim's sidebar: numbered
"see it, do it" cards (what you see in the fight, then the one thing to do), then the fight's loop from `card.ts`
(`src/site/guide.ts`, `src/site/GuideWindow.tsx`). A guide in parts (`part` on every step) gets a tab for each: a raid
has one per room, named like the room in `card.ts`, and the sim's button opens the tab of the room you are in.

`npm run guides` (also part of `npm run art`, after `npm run build`) takes each step's picture from the sim. It stops
the game's clock and steps the ticks by hand, so a picture is of the same moment on every machine. Pictures land in
`public/site-art/guide-<key>-<n>.jpg` (not committed, like the banners); a card without a `shot` shows text only.
`node scripts/shoot-guides.mjs cox toa:3,7` takes only those. A `shot` has:

- `query`: the address parameters, with a fixed seed. Shots with the same query share one page in tick order; add
  `page=2` for a page of its own.
- `tick` and `after`: the world tick to stop on, then the ms of animation to play.
- `place` or `walk`: puts the player on a tile, or walks them there. `attack`: they attack the boss (or the monster
  with that name).
- `script`: code run with `region` and `player`, for a moment that chance decides (`region.controller.fight` is the
  fight). `at`: the tick `place`, `walk`, `attack` and `script` happen on.
- `yaw`, `pitch`, `distance`, `hidePlayer`: the camera. `ring`: a yellow ring round the cue, `[x, y, radius]` in percent of the picture's width.

To find a tick, play the seed and log the fight's attacks with their `globalTickCounter`. After changing a fight's
timing, take its pictures again and look at them: the tick may now show something else.

Fight Caves has a **Jad healers** practice start (`?wave=healers`): Jad at half health with his healers out.

To take the whole feature away, set `GUIDES_ON = false` in `src/site/guide.ts`: no buttons, no window, no shots.

## Drills

A drill keeps a real fight inside one mechanic and scores each repeat: Vorkath's acid walk, Hunllef's prayer switches.
The **Drills** button (homescreen and sim sidebar) lists them, `play.html?sim=<boss>&drill=<key>` starts one, and the
page then counts clean rounds over the game view until the last one, where the results come up. Damage still lands and
sounds, but health, prayer and run energy refill after each round and nobody dies. A best score per drill is kept in
`localStorage` (`rs-lab-drills`), not for runs that were slowed down.

A drill never copies a mechanic. Its run (`DrillRun` in `src/core/drills.ts`) looks at the boss's own fight after every
game tick, steers it back to the mechanic (Vorkath's next special is always acid) and returns the rounds that finished,
so a timing fixed in the fight is fixed in the drill. To add one:

1. `src/bosses/<key>/drills.ts` exports `drills: DrillCard[]`: name, goal, what a clean round is, how many rounds, and
   the damage sources it practises, named as in the post-fight stats. Plain data, since the homescreen reads it.
2. `src/bosses/<key>/drillRuns.ts` has the run. It only gets the engine-neutral fight, so `test/drills.test.ts` plays it.
   When every attack that checks a prayer is a round, `PrayerDrill` is all it takes.
3. `sim.tsx` passes `drills: { <key>: (region) => new MyRun(region.controller!.fight) }` to `bossSim`.

`drillFor(boss, source, style)` (`src/site/drills/drills.ts`) finds the drill for something that hit the player.

## Overlays

**Overlays** in the sidebar turns on training aids, saved in the browser for every boss (`src/site/overlays/`):

- Tick metronome (a 1-8 tick cycle, optional click every tick) and a fight timer that starts when the fight does.
- Prayer flick strip: the last 20 ticks, the overhead held on each, and every attack checked against it, marked
  prayed (green), flicked on that tick (yellow) or missed (red), with a bar across the current tick. An attack checked
  off-prayer also flashes the prayer it needed. The signal is `SimPlayer.protects()`, which encounter logic calls only
  when an attack checks prayer (`SimPlayer.onPrayerCheck`, `src/core/prayerLog.ts`); read `overhead` instead when a
  boss only picks an attack from it.
- RuneLite-style tiles: NPC tiles, true tile, hovered and destination tile, each with a colour. Tile markers
  (right-click a tile, Mark / Unmark Tile) are kept per boss and room.

## Plugins

Settings, **Plugins** lists RuneLite plugins the real client has, with their own option names and defaults, each off
until switched on and saved in the browser for every boss (`src/site/plugins/`, pure logic in `src/core/plugins.ts` and
`src/core/menuSwaps.ts`, tests in `test/plugins.test.ts`). Only aids real RuneLite offers belong here (no prayer hotkeys).

- NPC Indicators (core): names list with `*` wildcards, shift + right-click Tag / Un-tag, tile, true tile and south west
  true tile outlines, menu names in the highlight colour, ignore dead NPCs. Hull and outline styles aren't drawn.
- Entity Hider (core): hide dead NPCs (the engine's `Settings.hideDeadNpcs`; hidden NPCs can't be clicked either).
- Attack Timer Metronome (plugin hub): the cooldown count over your head (`Player.attackDelay`), last tick colour,
  zero-based count, lost attack ticks in red, attack bar.
- Custom Menu Swaps (plugin hub): the plugin's `option,target[,top option[,top target]]` rules decide left-click on
  NPCs, players, ground items and Walk here; the chosen entry also tops the right-click menu and the hover text. The
  parser is based on Scim.GG's (MIT, `docs/THIRD_PARTY_NOTICES.md`).
- Anti Drag (core): the inventory's drag delay (`Settings.antiDrag`, client ticks; 5 without the plugin), on shift only,
  disable on control.

The hooks wrap engine prototypes once at page load (`installPlugins()` in `src/site/play.tsx`): `ClickController`'s menu
building and left click, `ContextMenu.setMenuOptions`, `Player.drawUILayer` and `World.tickRegion`. Highlights are
non-saveable `TileMarker`s that follow their NPC, so the engine draws them like marked tiles.

## Loadout builder

`builder.html?boss=<key>` builds any setup from the items the sim can play (every gear-setup item plus
`src/site/builderItems.ts`): OSRS-style worn equipment and inventory, item search by slot, and live DPS against the
boss (`src/core/dps.ts`, the wiki's formulas with 99s; monster stats from the wiki in `src/bosses/<key>/targets.ts`,
including awakened versions). Setups start from the wiki presets, save in the browser and play as
`play.html?sim=<key>&kit=<name>~<worn ids>~<inventory ids>` (`src/core/kit.ts`); the sim sidebar's Gear list shows
saved setups and links back to the builder.

## Practice modes and share links

Every sim's sidebar has a Practice block (src/site/practice/): the boss's own options declared as
`setup` choices in its `bossSim(...)` (mode, `&phase=` start, forced patterns; the first option is the
default and stays out of the address), game speed (`&speed=0.75|0.5|0.25`, sets `Settings.tickMs`, no
reload), invincibility (`&invincible=1`: a hit that would kill puts you back on full hitpoints and is
counted) and Copy link, which copies the page address with the fight's live `&seed=` (and without
`&from=`). `&seed=N` works on every seeded sim and also seeds the engine's `Random`, so a link replays
the same fight. Every fight is random by default: a fresh seed on load, Restart, Try again and Retry room
(raids keep their layout seed, but each room's rolls are fresh). A link's `&seed=` plays once and leaves
the address, so a reload or a changed option is random again; **Same seed** replays the current fight. A yellow PRACTICE banner shows over the game view while any of these is on, and
`practice.active` (state.ts) says so to code that saves personal bests. A shortcut
taken mid-fight (right-clicking Zuk or Sol to skip a phase, some of Sol's attacks off) calls `practice.ease(...)`,
which marks the fight as practice until the next reset. Late starts that need the
fight to exist first go in `applyStart`, which runs after each tick until it returns true, and again
after every reset. Starts: Duke (brew, fight, near enrage; old `&awake=1` still works), Whisperer
(figure, fight, near enrage), Vardorvis, Leviathan and Araxxor (near enrage), Muspah (near shield),
Hydra (any of its four phases), Vorkath (acid or spawn first), Hueycoatl (body, summit, tail, final),
Fight Cave (wave), Barrows (hills, a crypt, tunnels), Hunllef (preset kit or prep), Zulrah (rotation),
CoX and ToA (the room list). "Near enrage" leaves the boss just above its enrage hitpoints, so your
next hit enrages it.

## Progress over the last 20 tries

`src/core/attempts.ts` saves every attempt in localStorage (`rs-lab-attempts`); `src/core/progress.ts` picks the tries out of it
and `src/site/ProgressPanel.tsx` draws them (the Progress tab of Stats & replays, and Progress in the homescreen's record).
A try is a kill or a death in a normal fight: practice runs (`practice.active`), taken-over replays and restarts are kept apart
and never push a try out. Each version of a fight has its own 20 tries and its own best: every non-default `setup` choice that isn't
a start names one, plus `variant` in `bossSim(...)` (Inferno and Colosseum start waves) and the ToA raid level. Prayer mistakes are a
share of the attacks that asked for a prayer and damage is per minute, so an early death doesn't read as a good try.
Each try also keeps what killed you and its avoidable hits (`mistakes` in `src/core/deathReport.ts`), added up above the charts.

## Replays: mouse and take-over

Every attempt is filmed from the game canvas (src/site/replay/). Alongside the video the recorder keeps the mouse
over the canvas (positions as fractions of it, ~60 a second, and each left or right click), and the replay draws it
over the video (`PointerLayer.tsx`, the Mouse box or M); the downloaded video has no mouse in it.

**Take over here** (in the replay, at the tick shown) puts the live fight back exactly as it stood at that tick and
counts down three ticks before it plays on, with the hits so far carried over and no personal best. It works from a
tick-by-tick history of the fight (`src/core/stateHistory.ts`, wired up in `replay/takeover.ts`): each tick it walks
everything reachable from the region and stores each object's own values when they changed; taking over writes them
back into the same objects (nothing is copied), so closures and timers that hold game objects still work. A tick
costs well under a millisecond and a fight a few thousand values a tick; the last three attempts keep their history
within `HISTORY_BUDGET`. Not wound back: render objects (three.js, DOM, a unit's `cachedModel` and actor listener),
frozen data, settings, and anything a sim keeps outside its region in module variables or closures (register those
with `addTakeoverRoot`). A generator can't be wound back either (one still running at the tick that went on after it
ends there), so boss attack scripts are plain data instead: Leviathan's and the Whisperer's keep the attack under way
as a `Plan` object (kind, step, loop counts) that the history rewinds like any other.
`node scripts/check-takeover.mjs [key ...]` (after `npm run build`) checks sims: it rewinds 40 ticks and plays them
again with the same dice, comparing the fight every tick.

## Sounds

Sound is on by default; the sidebar's Sound effects and Area sounds sliders (0 mutes) are kept in the browser
(`rs-lab-sound`) for every page and follow the engine's own sound toggles in its Settings tab. The engine ships
with sound off and never unlocked the browser's audio, which is why the sims used to be silent
(`patches/osrs-sdk-sound.patch` unlocks it on the first click or key and adds the slider gains).

Where sounds come from, so new sims get most of them for free:

- Animations: the cache's own frame sounds play with every npc, spotanim and player animation (`npm run assets`
  packs each sound an extracted animation names). Newer bosses (DT2, Araxxor, Hueycoatl, Hydra, raids) are
  covered this way.
- `src/bosses/<key>/sounds.ts` (`SimSounds` in `src/core/sounds.ts`): for animations the cache leaves silent
  because the live server sends their sounds (Vorkath, Zulrah, Fight Cave, Barrows, Hunllef, Leviathan),
  `{ seqs: { "seq.x": "synth.y" } }` or `[frame, "synth.y"]` pairs. `scripts/reader` bakes them into the
  animations as area sounds, so whatever plays the animation plays the sound. Rebuild with `npm run assets`.
- Events no animation marks (a projectile landing, one animation used for two attack styles): `fx.sound(name, at?)`
  from engine-neutral fight code (`FxBridge` plays it), or `sfx(name, at?)` from `src/boss-kit/sfx.ts`.
- Player weapons: each weapon's attack sound per combat style from the server's `items.toml`
  (`scripts/gen-sounds.mjs`, part of `npm run gen`, -> `src/generated/weapon-sounds.ts`). Weapons with their own
  sound in the engine keep it. Eating, potions, prayers and equipping use the engine's sounds.

Every `"synth.<name>"` written under `src/` (names from RuneLite's `SoundEffectID`, the game's own) is resolved by
`npm run gen` and shipped in the sound pack. Zulrah and TzTok-Jad have no named sounds in the game's list, so
theirs are the closest named ones (sea snakes, TzHaar) until someone matches the real ids.

## Adding a boss

One folder, nothing else to edit: the site finds it.

```
src/bosses/<key>/
  card.ts     export const card: BossCard   homescreen entry (plain data, no engine imports)
  sim.tsx     export default bossSim({...})  the fight page, loaded only when played
  rooms.ts    export const ROOMS = {...}      optional: arena scene(s), plain data like src/cox/data/rooms.ts
  assets.ts   export const ASSETS = {...}     optional: npcs, locs, spotAnims, rooms, ... for npm run assets
  sprites.json [{ name, model, ... }]        optional: cache models drawn as interface pictures (below)
  gear.ts     export const GEAR: GearSetup[]  optional: setups by budget, shown on the homescreen and picked in the sim
  targets.ts  export const TARGETS: DpsTarget[] optional: wiki combat stats the loadout builder's DPS uses
  deaths.ts   export const deaths: Record<string, HitTip>  what to do about each hit, for the death screen (see Death screen)
  sounds.ts   export const SOUNDS: SimSounds  optional: sounds for animations the cache leaves silent (see Sounds)
  tiles.ts    export const TILE_PACKS: TilePack[] optional: community tile marker packs (see Tile packs)
```

- `card.ts` (`src/site/card.ts` documents every field): name, kind (`boss`/`raid`), area, a one-line blurb,
  attack styles, Combat Achievements tier, the boss's hiscores icon name, `status` (`building` shows it as in
  the works) and `loop`: the fight at a glance as 3-6 short steps (`{ label: "Acid walk", kind: "special" }`),
  which the homescreen draws as a cycle.
- `sim.tsx`: `bossSim({ create: (loadouts, params) => new MyRegion(loadouts ?? [myLoadout]), loadouts: [myLoadout], Panel?, Overlay?, deathNotes? })`
  gives the shared page (back to the site, restart with a new seed, Same seed if the region has a `seed`, settings, loadout) and the
  death screen (`src/site/DeathScreen.tsx`: "Oh dear, you are dead!", the lines `deathNotes(region)` returns, and
  Try again, also on Enter or Space). Export `{ App }` instead for full control, as the raids do (`raidSim` in
  `src/app/CoxApp.tsx`, which mounts the same death screen with "Retry room").
- `rooms.ts`: a `RoomRegion` subclass can stand in any room listed there (`super(loadouts, "vorkath", "Vorkath")`);
  `npm run gen` builds its collision. Add the same room to `ASSETS.rooms` so `npm run assets` cuts its scene.
- `assets.ts`: same shape as `COX_ASSETS` in `src/assets.ts`, merged by `osrs-assets.config.ts`. Use gameval names
  through `gv()` from `src/assets.ts`; `npm run gen` resolves any new `"npc.x"` names it finds under `src/`.
- `sprites.json`: interface model components (if3 `type=model`) for overlays such as Vardorvis' strangle.
  `scripts/gen-model-sprites.mjs` (part of `npm run assets`) draws each from the cache the way the client
  does (lighting, xan/yan/zan, zoom, `ortho`), as a strip of frames when it names a `seq`, into
  `public/model-sprites/`; `ModelStrip` in `src/boss-kit/` plays a strip. Shared fight helpers live in
  `src/boss-kit/` too (anglerfish and other food, `PropMob` for animated props, page hooks).

- `gear.ts` (`src/site/gear.ts` documents the shape; `src/bosses/cox/gear.ts` is an example): setups with a `tier`
  (`budget`, `mid` or `max`), the worn items by slot and up to 28 inventory slots, every item by its in-game name
  as the OSRS wiki's {{Equipment}}/{{Inventory}} templates write it, and `source` naming the wiki section it comes
  from. `npm run gen` resolves each name against the cache (`scripts/gen-gear.mjs` -> `src/generated/gear-items.ts`)
  and stops on a name it can't find; then `npm run assets` bundles the worn models and item icons.

Address parameters after `sim=<key>` belong to the sim (`play.html?sim=cox&room=tekton`). The card's `query`
is what the homescreen's Fight button adds. The banner is `cover`, an in-game screenshot from the OSRS Wiki (file
name and optional crop focus), when the wiki has a good one; otherwise `art` tells `npm run art` which page to
photograph (and, if the player's camera doesn't face the boss, a fixed yaw/pitch/distance).

## The homescreen

`index.html` is a Boss Log in the style of the in-game Collection Log: a steel-bordered window, the bosses as
a list with their hiscores icons (dimmed while in the works, like an unobtained item), and per boss a banner
shot, the prayers that block its attacks, the Combat Achievements tier of its hardest tasks, its fight loop
as a diagram and, for raids, a link to every room. Everything visual comes from the cache at build time
(`scripts/gen-site-sprites.mjs`: boss icons, overhead prayers, tier swords, steel border, stone button,
interface backing), from OSRS Wiki screenshots (`scripts/fetch-cover-art.mjs`, credited on each banner with a
link to the wiki file page) or from the sims themselves (`scripts/shoot-site-art.mjs`); nothing from Jagex is
committed.
Bosses another thread is building show from `src/site/upcoming.ts` until their own card exists.

## Gear setups

The homescreen shows a boss's `gear.ts` setups as Budget / Mid / Max tabs with the game's equipment and
inventory layout and the worn bonuses; Fight adds `&gear=<key>`, and the sim's sidebar has the same choice
("Sim kit" is the boss's own loadout). Setups are lists of item names; `src/site/gearItems.ts` turns every item
the engine has no class for into one from its cache stats:

- armour, jewellery, capes and ammo carry their cache bonuses (blessings count without a ranged weapon); where
  the wiki's DPS calculator gives an item other bonuses than the rev 236 cache (later rebalances, Pegasian
  boots' +1 ranged strength, the stand-ins' own stats), `WIKI_STATS` in `scripts/gen-gear.mjs` wins.
  `node scripts/check-gear-stats.mjs` lists any item that still differs;
- melee weapons hit with their best bonus (sword styles tab), crossbows and bows need matching ammo, enchanted
  ruby and diamond bolts proc as on the wiki, powered staves use their own max hit formula, and other staves
  and wands autocast Fire Surge, or the Surge of the target's elemental weakness (Wind Surge on the Barrows
  brothers). Every Surge hits 24 at 95+ Magic (wiki); a weakness adds its severity in % of the base attack
  roll and of the 24 (`src/core/weakness.ts`, weaknesses by in-game monster name in
  `src/generated/weaknesses.ts`, from `node scripts/gen-weaknesses.mjs`);
- dragonbane weapons (lance, crossbow, wand) get their wiki bonus against a mob with `isDragon` (the Great Olm
  has it); Osmumten's fang rolls its stab attack twice and keeps the higher roll (in ToA: re-rolls a miss), and
  keeps its damage between 15% of max and max less 15%;
- potions act as the engine's nearest one (sanfew serum as super restore plus a poison cure, divine potions as
  the plain ones), ranging/magic/super/prayer potions boost as on the wiki, anglerfish overheal;
- rune pouches hold the runes the setup's `pouch` lists (the wiki's {{Rune pouch}} beside its inventory; 1,000
  each where it gives no count, `npm run gen` checks they fit: 3 kinds in a rune pouch, 4 in a divine one).
  Left-click Open shows them over the game like the game's pouch window, with any runes carried loose
  (`src/site/RunePouchPanel.tsx`); spells the sim casts pay from the pouch (`pouchOf`, `src/core/runes.ts` with
  combination runes). The homescreen's pouch icon lists the runes on hover. Lockpicks and the like just sit in
  the inventory.

Not modelled: set effects other than the engine's own, salve/slayer bonuses, keris and
inquisitor passives, the swamp trident's venom. Items newer than the rev 236 cache play as the nearest older
one (`STAND_INS` in `scripts/gen-gear.mjs`: necklace of rupture as anguish, seeking dragon arrows as dragon
arrows, dragon shortsword as dragon sword). A boss that registers its own class for an item id (as the
engine's items, `RaidItems` and a boss's items do) wins over the generic one. In CoX, a gear setup gets the
tools a room needs (pickaxe, axe, tinderbox) in free slots, or over its last slots when full.

## Player projectiles

Every arrow, bolt, dart, thrown weapon and spell a player fires flies the client's way (`src/site/playerFlight.ts`):
the server's projanim for that kind of attack (`src/core/projanims.ts`, copied from the OpenRune server's table:
arrows leave 163 units up, bolts 155, spells 172 from the raised hand, powered staves 92) sets the launch height,
the launch delay after the attack, the slope and the start distance (`src/boss-kit/clientFlight.ts`), and the
projectile lands its projanim's end height above the target's floor, not half way up a big boss. It lands no later
than the engine's hit. Weapons that name no projectile of their own (the gear setups' classes, the engine's bow of
faerdhinen, chinchompas, kodai) get their cache spotanim from `src/core/playerSpots.ts`: bows and crossbows show the
ammo they fire, staves the Surge they autocast, tridents and the sanguinesti staff their own orb. Their spotanims are
extracted by `osrs-assets.config.ts` with every sim's.

## Special attacks

`src/site/specials.ts` gives every gear-setup weapon with a special its wiki special (numbers in
`src/core/specials.ts`, tested in `test/specials.test.ts`), on whatever class holds the item: the engine's
own, a boss's, or the generic gear class. The engine draws the spec bar and orb and calls the weapon's
`specialAttack()`; the equipped weapon is armed with one that runs ordinary attacks while a `Strike` bends
their accuracy, max hit, hit chance or damage roll. The engine's own dragon claws and blowpipe specials stay.

- Energy: 10% every 50 ticks, every 25 with a lightbearer; "You do not have enough special attack energy
  left." and a normal attack when short. Liquid adrenaline (ToA) halves the cost as before.
- Gear switches keep the player on their target, as in game, so switch-and-spec works without clicking
  the boss again.
- Defence drains: warhammer 30% / maul 35% of current Defence on a damaging hit; Bandos godsword drains
  by damage in the wiki order; bone dagger by damage; arclight/emberlight 5% + 1 (x2/x3 on a mob with
  `isDemon`). Tekton: the first warhammer or maul spec always lands, a later miss still drains 5%, a
  Bandos godsword spec drains at least 10. ToA bosses stop at their wiki floors (Zebak, Ba-Ba, Kephri 20
  below base, Obelisk 40, Wardens 30). The Olm's parts are separate mobs, so drains stay on the part hit.
- Zaryte crossbow: Evoke doubles accuracy and makes ruby/diamond bolt effects certain on a landed hit; its
  passive makes ruby bolts 22% (cap 110) and diamond bolts 126% at all times. Dragon crossbow specials
  never proc bolts.
- Burning claws burns (10 damage over 40 ticks, up to five) and the chainmace bleed (20 over 10 ticks)
  land as hidden one-point and four-point hits; they use the normal red hitsplat.

Guessed or left out: binds and stuns (tentacle, hasta, scorching bow) only hold size-1 mobs, as bosses
are bind-immune; tentacle and webweaver poison on mobs, the dragon pickaxe's Mining boost and the
whip's run-energy drain do nothing here; the 2h sword, dragon crossbow and rune thrownaxe treat every
area as multi-combat; spec hits land on the same tick as a normal hit (the elder maul's one-tick-slower
animation is not modelled); Keris partisan of the sun only works on the ToA page.

## Raid pages

`npm test` runs the encounter logic tests. `?room=tekton`, `vanguards`, `vasa`, `vespula`, `muttadiles`, `guardians`, `mystics`, `shamans`, `iceDemon`, `tightrope`, `crabs`, `thieving` or `olm` picks the room (the
sidebar lists them).

`?raid=<seed>` (or **Solo raid** in the sidebar; add `&large=1` for the large map pool) plays a whole
solo raid: the seed lays out the floors the way the server does (combat rooms in their cycle order,
puzzles, a resource room per floor), and the
rooms follow one another with the raider's hitpoints, stats, doses and items carried over and one
clock running. Resource and scavenger rooms are listed but skipped: the raid loadout stands in for prep. `?debug` marks the Olm arena corners.

### Tombs of Amascut

`?room=scabaras` is the Path of Scabaras (pass a barrier; sequence, additions, lights out and obelisk
rooms on two branches, each first room opening the other branch's second room, the crawl hole and
stepping stone between them, then the matching floor), `?room=kephri` is Kephri (dropped fireballs,
dung strikes, egg clutches, two stuns with swarms, guardians and bomber scarabs, then her final phase), `?room=apmeken` is the Path of Apmeken (take a hammer and potions, eight baboon waves where brawlers, throwers and mages take max hits from the style that beats theirs, shamans with thralls, volatile and cursed baboons, and Apmeken's Sight calling a roof support to repair or a vent to pour a potion on), `?room=baba` is Ba-Ba (melee autos, rockfall and rock throws you hide from behind rubble, sarcophagi or a baboon, shockwaves and stomps, baboon discharges that break open sarcophagi, and the rolling-stones phases at 66% and 33% with a cracked boulder per row), `?room=crondis` is the Path of Crondis (take a water container, fill it at the four waterfalls past the spear walls and acid trails, water the palm to 175 while crocodiles bite it and you, each hazard hit spilling water and making the next bite hurt more), `?room=zebak` is Zebak (ranged and magic autos that split over the island, melee with a bleed from beside his head, the Great Roar with three boulders, acid and water jugs you push, pull or hit into a boulder to clear the tiles behind it, Tidal Waves rows with a gap that wash you into the crocodile water until you climb the rock steps, and with Not Just a Head blood barrages and blood clouds), `?room=het` is the Path of Het puzzle (carry, place, turn and push mirrors, break the weak walls,
bounce the beam into the shielded statue, then mine the seal while it is weak), `?room=akkha` is Akkha, `?room=wardens` is the Wardens' first room (phase one: block the obelisk's energy orbs, dodge the pyramids and charged shots, break the obelisk; phase two: the winning warden's shield, core and the obelisk's skulls, beam and windmill; it then drops you into phase three) and `?room=wardensFinal` is phase three on its own (`&god=elidinis` or `tumeken`: slams, siphons at every 20%, Zebak/Akkha/Ba-Ba/Kephri phantoms, the enraged lightning and floor collapse). ToA rooms take the raid's invocations and the room's path
level from the address: `&inv=keep_back,stay_vigilant,feeling_special&path=2` (keys in
`src/toa/invocations.ts`; single-choice groups and prerequisites follow the lobby). The raid
level is the sum of the invocations and scales hitpoints (+0.4% a level), max hits and accuracy
(`src/toa/scaling.ts`, port of the server's `ToaCombatant`).

The "Invocations" button under Tombs of Amascut opens a picker laid out like the lobby's
invocation tab: every invocation by category with the cache's icons and its raid level, the lobby's
rules (one per attempts / time limit / helpful spirit / path level group, prerequisites), presets
(Entry, 150, Expert 300, 500, plus your own saved "Mine"), the raid level bar and mode. Apply writes
`&inv=` and reloads, so share links and seeds carry the invocations; a raid starts over on the
same seed, and after its first room the picker is read-only (the lobby locks them too).
Raid-wide invocations (`src/toa/sdk/ToaInvocationEffects.ts`): attempts (Try Again 10 ... Hardcore
Run 1; a death uses one, then the raid is over), time limits (the raid clock counts against 40/35/30/25
minutes; missing it costs 20-50 raid levels), Quiet Prayers (10% of a prayed npc hit lands), Deadly
Prayers (hits drain a fifth of their damage from prayer), On a Diet (no food), Dehydration (no brews,
nectar or ambrosia) and Overly Draining (specials cost 100%, 50% on liquid adrenaline). Blowing
Mud does nothing solo, as on the wiki.

`?toa=<seed>` (or "Solo raid" under Tombs of Amascut) runs a whole solo raid: the four paths in a
seeded order, each puzzle then its boss, then the Wardens. Pathseeker/finder/master raise every path
once, twice or three times on entering the raid, and Walk the Path's four level ups go to the paths
left as you finish them (`src/toa/raid.ts`, as on the wiki), and
`&inv=` applies to every room. Before the third path and before the Wardens a helpful spirit offers
three supply bundles (life, chaos, power; sizes from the server, cut by the "help" invocations and
On a Diet). The bundle goes in a supplies bag: Open shows its 28 slots (click to withdraw,
right-click to drop), Withdraw-All and Resupply move doses out, and supplies in the inventory have
a "Store" option. Nectar, silk dressing, tears of Elidinis, blessed crystal scarabs, liquid
adrenaline, smelling salts and ambrosia work as on the wiki (`src/toa/supplies.ts`).

## Boss pages

### Vardorvis

`play.html?sim=vardorvis` (`&mode=awakened` for the awakened fight): the Stranglewood arena from the
cache. The first hit raises the tendril barrier. Vardorvis slashes every 5 ticks and heals half of
what his slashes and spikes deal, and his strength rises and defence falls as he loses hitpoints. Swinging axes
come every 13 ticks (8 when he's enraged, and always in awakened), 1 to 4 of them by hitpoints, and leave a bleed
(6, 11 and 16 ticks after the axe, and 2 ticks after every tick you run). Every sixth attack (fifth awakened) he
dashes round you and leaves spikes (in place when you stand against the barrier), and he launches a crack under
you when he can't reach you for two attack cycles. Below 570 of 700 (1134 of 1400) his heads gaze: pray the right
style or lose 10 prayer and protection for 3 ticks (awakened heads also hit 4-6, and come in pairs below half). He
then also strangles in place of a wave of axes: click the spores inside the window (5 ticks, 3 awakened) or take 25
(40). Below 231 hitpoints (280 awakened) he enrages. The
strangle screen is the game's own `vardorvis_qte` interface, drawn from its cache models and animations.
Logic: `src/bosses/vardorvis/vardorvis.ts` and `spikes.ts` (the dash's tiles; engine-neutral, `test/vardorvis.test.ts`).
The Gear picker adds the wiki's setups (`gear.ts`): whip and Barrows, Blade of Saeldor and Bandos,
soulreaper axe and Oathplate, each with the page's inventory. Cooked moonlight antelope heals 14, then 12
seven ticks later (`src/boss-kit/food.ts`); a haemostatic dressing stops the bleed and heals 5.

### Phantom Muspah

`play.html?sim=muspah` (`&form=ranged` or `&form=melee` to pick the starting form, random otherwise):
the Ghorrock Dungeon lair from the cache. The ranged form (weak to ranged) shoots every 6 ticks, one
in six a magic orb: Protect from Magic must be up when the orb is 3 ticks in, or it hits and corrupts
your prayer (3, 6 and 9 points 10, 20 and 30 ticks later). After 100 damage it turns into the melee
form (weak to magic), which hits harder and through Protect from Melee the longer it stands still;
80 damage, and from the second swap at least 4 hits, swap it back. Every swap slams spikes under you
and round the arena: 2 ticks of warning, then 15-25 damage that heals it 75%. Below 637 and 425 it uses
its two specials, in an order set by its starting form: Lightning Clouds (it blinks round the arena
leaving drifting clouds, then comes back in melee form) and Homing Spikes (existing spikes slide at you,
one tile every 2 ticks, and stop at other spikes). Below 127 it teleports home and sends out a shockwave
only spikes stop, then raises a 75-point Soul Split shield: hits do nothing, Smite drains a quarter of
each hit, its own attacks drain 2 and Soul Split heals it half of what it deals. If its hitpoints reach
0 before the shield and you don't hit it again, it skips the shield. Afterwards it grows spikes every 4
attacks. Logic: `src/bosses/muspah/muspah.ts` (engine-neutral, `test/muspah.test.ts`).
The Gear picker adds the wiki's setups (`gear.ts`): a ranged-only rune crossbow kit, Bow of Faerdhinen
with a Sanguinesti staff switch, and twisted bow with a Tumeken's shadow switch.

### Corrupted Hunllef

`play.html?sim=hunllef` (`&mode=normal` for the Crystalline Hunllef, Corrupted otherwise): the
Gauntlet's boss room from the cache (region 7768, or 7512 for normal) with the arena floor redrawn tile
by tile from its plain, warning and burning locs. It starts with 4 ranged attacks, then 4 magic, one
every 5 ticks; one magic attack in four (at most once in 20 ticks) is the prayer-disable orb that turns
your overheads off when it lands. Protection counts when it attacks. Its own max hit falls with the
crystal armour tiers you wear (sum 0-9, the wiki's tables at 0, 3, 6 and 9). It prays against melee
first and switches to whichever style hit it 6 times off its prayer. Standing under it gets you
trampled. Tornadoes (stage + 1 in Corrupted, stage in normal; never as the 4th attack) appear on the
outer ring away from you, chase you a tile a tick and hit every tick they share your tile. The floor
lights a pattern, warns, then burns 10-20 a tick, faster each third of its hitpoints; below a third the
wiki's 8 safe tiles never burn. Kits are Gauntlet gear:
crystal (corrupted) halberd, bow and staff with the wiki bonuses (staff max 23/31/39), helm, body and
legs by tier, paddlefish, crystal paddlefish as combo food, egniol potions. Logic:
`src/bosses/hunllef/hunllef.ts` (engine-neutral, `test/hunllef.test.ts`).

`&prep=1` starts in the maze instead: the server's layout (7x7 rooms of 16x16 cache templates,
`scripts/gen-gauntlet.mjs` reads them and their locs), lit room by room from the start, with
resource nodes (ore, bark, fibre, herbs, fishing spots), the tools table, the range, the water pump,
the recipe book and the singing bowl. Skill monsters and the three demi-bosses attack and drop
shards, frames and weapon parts; the bowl makes armour, weapons up to perfected, vials, combo food and the
teleport and escape crystals at the wiki's shard costs. When the 10 minutes (7:30 in Corrupted) run out, or
you pass the boss barrier, what you made goes to the Hunllef (`?from=prep`). Logic:
`src/bosses/hunllef/maze.ts` and `prep.ts` (engine-neutral, `test/gauntlet.test.ts`).

### Alchemical Hydra

`play.html?sim=hydra` (`&style=ranged` or `&style=magic` for its first attack, random otherwise): the
Karuulm chamber from the cache (region 5536). It isn't on the lab server, so the fight follows the wiki
and the OpenOSRS hydra helper's bookkeeping. Four phases, one per 275 hitpoints, each its own npc
model: it attacks every 6 ticks (4 in the last), switches style after every 3 attacks, and uses its
phase's special after the 3rd attack, then every 9. Until it stands on the right chemical vent when
the vents spray (red, green, blue for the first three phases) it takes a quarter of each hit; a wrong
vent raises its max hit (17x2 to 26x2, 35 to 52); the right protection prayer still blocks all of it. Specials: five poison blobs (3x3 splash, 0-7 and
poison, pools that hurt while you stand on them), lightning from the four corners that closes in a
tile a tick (0-22 and a 5-tick bind), and in the flame phase it walks back to the middle, stuns you,
breathes two 5-deep fire walls in an L round you and sends a tracking fire after you (fire 0-25 a
tick, then a burn of 5 every 4 ticks). The last phase alternates styles every attack, starting with
the other one, and throws poison as its special. It walks until it stands next to you, so you lure it
onto a vent by standing on the far side. Logic: `src/bosses/hydra/hydra.ts` (engine-neutral,
`test/hydra.test.ts`). The Gear picker adds the wiki's ranged setups (`gear.ts`): toxic blowpipe in
blessed d'hide, Bow of Faerdhinen in crystal, twisted bow in Masori.

### Vorkath

`play.html?sim=vorkath` (`src/bosses/vorkath`): Ungael's arena and Vorkath from the cache. Poke him
awake; he attacks every 5 ticks (melee only from beside him, ranged, magic, dragonfire, venom and
prayer-disabling breath, firebombs on the tile you stood on) and after six attacks alternates two
specials: the acid walk (75 pools spat around and under you, then 25 rapid-fire fireballs at your
tile; acid hurts 1-10 and heals him, he takes half damage until it ends) and the zombified spawn
(the ice breath freezes you, the spawn lands ten tiles away and walks at you; Crumble Undead kills it
outright, otherwise it explodes for up to 60 scaled by its hitpoints left, and he takes no damage
while it lives). Dragonfire follows the wiki's shield/potion/prayer table, venom ramps 6, 8, ... 20.
The page's own kit is the dragon hunter crossbow with Masori (f), a dragonfire ward, ruby then diamond
dragon bolts (e) and a slayer's staff set to Crumble Undead. The sidebar's Gear picker adds six setups
by budget (`src/bosses/vorkath/gear.ts`, `&gear=<key>`): the wiki's three written inventory setups and
three kits built from rows of its recommended equipment tables.

| Tier | Setup (`&gear=`) | From the wiki | Weapon, armour, shield |
|---|---|---|---|
| Budget | Blowpipe (`blowpipe`) | inventory setup | toxic blowpipe, ancient d'hide, no shield |
| Budget | Rune crossbow (`rune-crossbow`) | table rows 4-5 | rune crossbow, ruby then diamond bolts (e), Saradomin d'hide, anti-dragon shield |
| Mid | Bow of Faerdhinen (`bowfa`) | table row 3 | Bowfa, crystal armour, no shield |
| Mid | Lance + Justiciar (`justiciar`) | melee table row 3 | dragon hunter lance, Justiciar, dragon defender |
| Max | Crossbow (elite void) (`void`) | inventory setup | dragon hunter crossbow, elite void, dragonfire ward |
| Max | Lance + Torva (`melee`) | inventory setup | dragon hunter lance, Torva, avernic defender |

Ascension crossbows (the top ranged table row) are newer than the rev 236 cache, and so is the heavy
bonesack (a bonesack stands in). Every setup and the own kit carry the wiki's rune pouch (law, dust and chaos
runes); each Crumble Undead, from the slayer's staff or the spellbook, takes 2 dust and 1 chaos from it. The
wiki's ranged setups cast it from the spellbook: the magic tab shows Crumble Undead in its standard-spellbook
slot, lit while the pouch holds its runes (click it, then the spawn); the rest of the book isn't drawn. Without a shield, pray Protect
from Magic (the sidebar says so). Items the sim adds for these: rune crossbow (wiki stats, enchanted
bolt effects), Bowfa and blowpipe (salve bonus, cache arrow and dart), elite void's ranged effect on
crossbows (+10% accuracy, +12.5% damage), anti-dragon shield, fire cape, dragon boots, ranging potion,
extended anti-venom+, Guthix rest, every dose of the antifire and anti-venom potions. Justiciar's set
effect also cuts scripted npc hits (FxBridge.npcHit). Specials of switch weapons (Zaryte crossbow,
Bandos godsword, Voidwaker) are not modelled. The sidebar counts each kill: hits landed in clean
acid phases (12 is The Walk), acid tiles stepped on, fireballs and firebombs dodged, spawn kill
times and damage taken by source. `&seed=` fixes the attack rolls, `&poke=1` starts him awake.

### The Leviathan

`play.html?sim=leviathan` (`&mode=awakened` for the awakened fight): its island in the Scar (region
8291) from the cache. It rises from the pool and fires volleys of orbs (ranged, magic, melee) that
speed up volley by volley; pray each one as it lands. After each volley it roars rocks down: shadows
show where they fall (up to 25) and the roar chips up to 7. Cast a shadow spell (the Ancient
spellbook has them) to stun it, then hit its weak spot behind it; that sends the volleys back and
starts Lightning Barrage (keep ahead of the turning beam and its orbs) or Smoke Blast (keep moving,
then hide behind rubble). Where the first roar's lasting boulders land tells which special comes
first. A hit that enrages it while it's stunned breaks the stun into a special. At a fifth of its hitpoints the abyssal pathfinder walks round the pool: stay in its aura or
the orbs come through prayer. Awakened: a shorter stun, an orb every tick once enraged, rocks in a
plus, a wider aura and a tornado from half hitpoints. Kits: twisted bow and Masori plus the wiki's setups by budget (`gear.ts`).
Logic: `src/bosses/leviathan/leviathan.ts` and `platform.ts` (the island's walkable tiles; engine-neutral, `test/leviathan.test.ts`).

### The Whisperer

`play.html?sim=whisperer` (`&mode=awakened`): the sunken cathedral in the Lassar Undercity (region
10595) and its Shadow Realm copy (region 9571), drawn instead while you are in the realm. Disturb the
Odd Figure to start. Every 8 ticks (10 awakened) she fires a volley of ranged and magic shots followed by shadow tentacles,
and between volleys uses her three specials in a set order: Corrupted Seeds (crush the light seeds,
avoid the dark ones, only told apart in the Shadow Realm; the wiki's four routes over two layouts), Screech (hide behind a floating column that
still has hitpoints) and Soul Siphon (kill the lost souls in the Shadow Realm in the order she chants).
The blackstone fragment in your first slot pulses when you may enter the realm; sanity drains there
and kills at 0 (the game's Sanity overlay, from interface 834). After each special she binds you and
chases you. At 0 hitpoints she enrages inside the Shadow Realm. Her model is split over her four npc
ids (spawn, fight, melee, quest), each baking only the animations it plays, so no file passes
Cloudflare's 25 MiB limit. Logic: `src/bosses/whisperer/whisperer.ts` (engine-neutral,
`test/whisperer.test.ts`).

### Duke Sucellus

`play.html?sim=duke` (`&mode=awakened`; `&awake=1` skips the brewing and starts the fight): the
Ghorrock Prison asylum (region 12132, both planes: the corridors are plane 1 bridges). He sleeps until
fed arder-musca poison (2 poisons, 3 awakened). Take the pestle and mortar (and the iron pickaxe if
you lack one) from the walls by the gate, pick arder and musca mushrooms past the extremities and the
falling ice in the corridors (8 a cluster), grind them (left-click a mushroom; 6 powder at 99
Herblore), mine salax salt among the venting floor (3 to 6 a swing by Mining level), fill a
fermentation vat with 6 of each, collect the poison and feed it to him. The extremities sweep the
corridors every 15 ticks (frozen 5, 30-70, a quarter of your prayer), ice falls every 2 ticks (3-18,
frozen 2), the floor vents in three groups every 25 ticks. He wakes 2 ticks after the last poison and attacks 5
later. Awake, he melees anyone touching him (corners too: icicles chip 11, 16 awakened, half that prayed) and slams
the row in front 2 ticks later (25-56, 42 prayed, always hits); anyone further gets magic (19-48 when it connects,
awakened 28-71, landing 4 ticks after the windup) or, a third
of the time, a melee that chips nobody but still slams the front row. Every fifth standard attack is the
Freezing Gaze (the game's `duke_sight` overlay over the view): only the two columns either side of him
behind the pillars are safe; anywhere else freezes you for 8 ticks and hits 60-101. Gas flares go to
the vent nearest you, first after 8 standard attacks, then every 5 (4 below 75%, 3 enraged), twice
below half. He enrages at 25% (attacks every 4 ticks). Awakened adds four flares below 76% (0, 3, 5 and
7 ticks apart), bile below 65% (it drips pools behind you for 15 ticks; each lasts 9 ticks and hurts on
every one of them, the drying tick too) and, below 32%, an orb rolling along his front row every 12 ticks,
its spawn tile marked 3 ticks ahead.
After a kill he lies dead, then falls asleep again for the next one. He takes 70% of demonbane bonuses.
Kits: the wiki's melee setups by budget (`gear.ts`), with its 28-slot inventory: drop a few supplies
first, as the wiki says, to make room for the ingredients. Logic: `src/bosses/duke/duke.ts`
(engine-neutral, `test/duke.test.ts`).

### Doom of Mokhaiotl

`play.html?sim=doom` (`&delve=1`..`8`, `9` for deep delves): its arena under the Tlati rainforest (region 14180,
the same map as the lobby region 5269). It digs out in the middle and fights one delve at a time; each kill leaves a
burrow hole, **Descend** from beside it for the next delve, harder and with more mechanics, up to delve 8 and then
deep delves (delve 8 on 625 hitpoints). Orbs (magic and ranged, melee from delve 2) are prayer-checked as they land;
the tongue (melee, beside a side) lets half through prayer. A rock throw splits over the midpoint, turns your overhead
off, rains debris on and around you and leaves a solid rock where you stood; the debris then shoots orbs of
alternating style (two throws from delve 8). After a rock throw it may charge its beam for 13 ticks while praying
ranged and magic: a melee hit punishes it (a fifth of your melee strength bonus as an extra hit, holy water if it
dies to the punish), else the Special Beam Cannon hits 60/80/99. Volatile earth on delves 1-4 (and after every car
phase): the first one you pop picks where the earthen shield walks to, the second where it appears; stand in it for
the shockwave's slams. Delve 3+: acid blood on every damaging hit (burns and envenoms) and a demonic shield at 75%
that only demonbane hurts and that charges a beam unless demonbane keeps hitting it, while larvae drop. Delve 5+:
the car phase after the shield (rocks fall, it zooms at you; from 6 it slams and breaks rocks that don't shadow
you). Larvae crawl to it and heal it, and every one that arrives adds a Demonic Charge for good; kill them (2 hits,
1 demonbane hit; the coloured ones pray two styles). Kits: the wiki's Max ranged and Budget setups (`gear.ts`).
Logic: `src/bosses/doom/doom.ts` (engine-neutral, `test/doom.test.ts`); projectile shapes and timings from the lab
server's port (content/bosses/doom-of-mokhaiotl), the wiki wins where they differ. No music: no sim plays music.

### Yama

`play.html?sim=yama` is Yama's Domain in the Chasm of Fire (region 6045, the cache's own arena, throne
and judge pocket), the solo fight from the wiki (Yama, Yama/Strategies, Judge of Yama, Void flare).
Five glyphs light up each phase: the two by the throne and the south one share a colour (`&glyphs=fire`
or `shadow`, random by default), the side two the other. Yama opens with one standard attack of the
style opposite the throne glyphs (red: ranged, blue: magic), then a special of their colour; after
that three standard attacks per special, switching style at each special. Specials alternate fire and
shadow; void flares take one shadow slot (the second or third if shadow came first, else the first or
second) and then he stays on his style. Standing on a lit glyph's centre gives 10 ticks of immunity to
its element (fire: magic and fire specials, shadow: ranged and shadow specials) for 2-12 hitpoints or
prayer by how close Yama is, then the glyph rests 2 ticks past the immunity. Before a fire special,
fire streaks run across rows (moving through them is safe, standing still binds you); before a shadow
special a shadow wave sweeps the arena diagonally (skip over it). Phase 2 turns the fire special into
Meteor Strike (4 tiles from the centre is safe, 3: 40, 2: 80, closer: death; run is off until it
lands) and the shadow one into Shadow Stomp. At two thirds and one third he slams his axe and sends
you to the judge: hop the lava stones (click a stone within 3 tiles), dodge its fire surges, then
hit it with magic and melee by turns (it prays against your last style and always against ranged;
every hit that gets through is a max hit). Phase 3: no glyphs, he stays in the middle, alternates
ranged and magic every 7 ticks (3 through prayer, melee 22), throws Shadow Crash lines (three lines of three
fireballs) and runs crossing waves and flares on a clock of ten actions a round. He chases you in phases 1 and 2 until you
hit him with magic or ranged. Magic defence is +60 while you use magic, -30 otherwise; defence
drains stop at 145. Demonbane is 120% on Yama, 200% on flares, and a purging staff autocasts Dark
Demonbane with Mark of Darkness assumed up (`src/site/gearItems.ts`: base 30, +80% accuracy and +50%
damage, times the demon's share), so flares die in two casts, one in phase 3, as the wiki says.
The setups are the wiki's (learner mage, budget melee from its table's cheaper rows, melee then mage,
max mage, max melee); Zorya's tome is newer than the pinned cache, so max mage carries the Eye of Ayak.
Tile packs: the wiki's Donofly, Godfly, RoboSpear and magic contract markers. A scripted max mage
killed him start to finish in 10:35 (`test/yama.test.ts` covers the pattern, glyphs, meteor, judge).
Logic: `src/bosses/yama/yama.ts`.

Textured floor tiles (lava, water) used to come out black: the terrain builder took only the overlay's
colour. `patches/osrs-sdk-textured-floor.patch` gives a textured overlay its texture's average colour,
as the client's minimap does, so every sim's lava and water now has a colour (needs `npm run assets`).

### Classic bosses (Fight Cave, Barrows)

`?sim=fightcaves` is the TzHaar Fight Cave: 63 waves made the wiki's skew-binary way (tiers 1, 3, 7, 15,
31, 63), spawned in one of the wiki's 15 rotations, with Tz-Kih prayer drain, Tz-Kek splitting and recoil,
Tok-Xil and Ket-Zek at range, Yt-MejKot healing, then TzTok-Jad: magic or ranged wind-ups to pray against,
a bite in melee range, and four Yt-HurKot below 150 hitpoints that heal him until tagged. `&wave=N` starts
at a wave (63 is Jad alone), `&rotation=1..15` picks the rotation, `&seed=N` fixes the rolls.

`?sim=barrows` is the Barrows: the hills, the six crypts and the tunnels as cache scenes swapped in place.
Dig (spade in the inventory) on a mound to break into a crypt, search the sarcophagus to wake its brother
(Ahrim casts Fire Wave and curses, Karil shoots, Dharok, Guthan, Torag and Verac melee, each with his set
effect), and in the hidden brother's crypt the search offers the tunnel instead. Doors in the tunnels
teleport you across and can bring out a skeleton, bloodworm, rat or the brother whose crypt you skipped;
the tunnels' own 34 monsters stand in their rooms as the map places them (crypt rats and giant crypt rats
west, crypt spiders and giant ones east, bloodworms south, skeletons north), wander round their spawn,
attack once you come within 5 tiles in sight, give up when you get 9 tiles from their spawn and come back
50 ticks after a kill. Every kill adds its combat level to the rewards potential;
only one doorway out of each corner and one into the middle open per run, and the last door into the
chest room asks the sequence puzzle (a wrong answer moves the ladder and reshuffles the doors). Opening
the chest wakes the hidden brother; searching it rolls the loot (one roll plus one per brother, the
wiki's piece odds). Prayer drains every 30 ticks in the crypts, and once looted rocks fall instead. The
overlay shows the brothers killed and the rewards potential; the panel can show whose crypt hides the
tunnel. `&at=dharok` (any brother) starts in his crypt with him up, `&at=tunnels` in the tunnels with the other
five already slain.

### Zulrah

`play.html?sim=zulrah` is Zulrah's shrine (the cache's own island, pillars and swamp) with the fight
from the wiki: the opening's four cloud barrages, then one of the four rotations at random (`&rotation=1`
to `4` practises one, also from the sidebar), each phase's spot, form and acts as the wiki's
Zulrah/Strategies page lists them, the Jad phase swapping styles every attack, and a new rotation from
the middle green phase. Green spits ranged, tanzanite magic 2 times in 3 and ranged otherwise, crimson stares
at your tile and whips it (20-30, a 7-tick stun) unless you've stepped off or a pillar is in the way: the
left tail (you're west of its centre) lands 6 ticks after the stare starts, the right 5. Spits land 3 ticks
later at any distance; one due while a pillar hides you waits and goes off the first tick it sees you.
Attacks are rolled when they're launched, against the prayer up then; an accurate
spit envenoms even through prayer (6, then 2 more a hit up to 20; anti-venom+ cures it). Hits over 50
become 45-50. Orbs thrown as it dives hatch when it surfaces again. Snakelings (melee or magic, 1
hitpoint) live 51 ticks, die with Zulrah and die to recoil from a ring of suffering or recoil, as the wiki advises. Its defences change with its form (`src/bosses/zulrah/sdk/ZulrahRegion.ts`).

Hints (on by default, sidebar toggle) mark the wiki's five tile markers in yellow and, in cyan, where
to stand for this phase, or for the next while Zulrah is under: the old RuneLite Zulrah plugin's stand
spots, moved to the nearest tile with line of sight to Zulrah (some of those spots are pillar safespots,
from which neither side can attack, so a crimson phase spent there dealt no damage). The panel names the rotation once
the phases seen so far leave one, the next phase, the prayer to use, and counts prayed attacks,
dodged whips and cloud damage. Its weakness to fire spells counts for staves autocasting Fire Surge.

The sidebar's Gear picker (and the homescreen's Budget/Mid/Max panel) offers the wiki's Zulrah/Strategies
setups (`src/bosses/zulrah/gear.ts`); the sim's own kit is the max hybrid:

- Budget: toxic blowpipe, blessed coif, black d'hide, glory, Ava's accumulator, ring of recoil (and a
  spare); Trident of the swamp, mystic robes, imbued god cape and mage's book for green and red.
- Mid: Bow of Faerdhinen and crystal, anguish, suffering (i); Trident of the swamp, Ahrim's, occult and
  imbued god cape as the switch. Ranged only: the same bow and crystal for every form.
- Max: twisted bow, Masori (f), rupture, quiver; Tumeken's shadow, Ancestral, occult, confliction.

Hybrid setups leave a slot free, since a staff and book going back to a two-handed bow need one. A
scripted player (prays, switches by form, eats) killed rotation 1 in 2:28 with budget, 2:33 with mid,
1:36 with max and 4:03 with ranged only.

Two items have their own classes in `sdk/ZulrahItems.ts` (wiki numbers) over the generic gear items:
Trident of the swamp (floor(magic / 3) - 2, 4 ticks, 7 tiles; its venom does nothing to Zulrah), ring
of recoil (floor(damage / 10) + 1 back, 40 damage in all, then it shatters).
The wiki's void hybrid isn't offered: the engine has no void set effect yet.

### Grotesque Guardians

`play.html?sim=grotesque-guardians` (`&phase=dawn|dusk|lightning|enraged` starts at a later phase, dawn ringing the bell for you;
`&finish=hammer` turns the Gargoyle smasher off so a rock hammer has to finish each guardian): the Slayer
Tower roof from the cache (region 6727, 16x16 floor). You start by the Cloister Bell (spawned at the wiki
map's pin, it isn't in the map); ring it and the two statues wake, jump off their plinths and land in front
of them. Four phases, as the wiki: Dawn first (ranged, magic or a halberd only; Dusk guarded but slashing),
at half her hitpoints she flies off and Dusk fights alone (melee only, -1 flat armour, wing-glow blinding
burst after each slash, Dawn's falling rocks), at half his both fly to the middle for 8 waves of lightning,
then Dawn comes back with energy spheres that heal her 90 unless you step on them; below 10 she is smashed
and Dusk absorbs her essence: 6x6, 300 attack, melee 26 or two orbs by Mod Ash's rule (the first 60% of his
max, the second rolled under a roll, halved by prayer), and the prison of blue flames that drags you into a
3x3 cell with one gap. Logic: `src/bosses/grotesque-guardians/fight.ts` (engine-neutral,
`test/grotesque-guardians.test.ts`); the region (`GuardiansRegion.ts`) turns its attacks into engine hits
through `FxBridge.npcHit`. Flames block your path while the cell holds. The Gear picker adds the wiki's four
inventories (Atlatl only, Mid-game, Max, Melee only).

### Fortis Colosseum and the Inferno

`play.html?sim=colosseum` and `play.html?sim=inferno` are full copies of the two open-source trainers the
OSRS community uses: Supalosa's Colosseum trainer and the OldSchoolSDK infernotrainer (both GPL-3, like this
directory; their code is in `src/bosses/colosseum/` and `src/bosses/inferno/` with the page wiring replaced by
the site's panel). Both already ran on this engine; the ports swap their hosted GLB models and .ogg files for
the cache (npc models and sequences, spotanim projectiles, the arenas as cache regions 7216 and 9043, cache
sound ids where the upstream file name gives one).

Colosseum: all twelve waves in a row with Minimus's offer before each (three modifiers, wave 1 always
Relentless/Blasphemy/Frailty, Red Flag and Dynamic Duo from wave 7, upgrades weighted up), the wave timer,
reinforcements at 0:40, Doom stacks, splits, then Sol Heredit. Added over upstream: the javelin colossus's
sky javelin (every fifth attack, 6 ticks to land, two Doom stacks), the minotaur's heal, and every modifier:
Bees, Blasphemy, Doom, Dynamic Duo, Frailty, Mantimayhem I-III, Myopia, Reentry, Red Flag, Relentless, Solarflare,
Quartet, Totemic and Volatility, with the cache's own modifier icons. `&wave=` and `&mods=bees2.doom1` (the
panel's "Copy link") restart a run anywhere.

Inferno: waves 1-66 from the wiki's breakdown on three pillars (toggle any off), the nine spawn tiles in a
random order (`&spawns=` repeats one, "Copy link" in the panel), JalTok-Jad with five healers, three Jads
three ticks apart, then TzKal-Zuk with the moving glyph (`&shield=west|east`), the 3:30 set timer, Jad at 480
and the four healers at 240. Each wave comes 6 ticks after the last body of the one before is gone (recorded). Pillars are the cache's
Rocky support in its four 25% damage stages; a collapsing pillar takes half the current hitpoints of anyone
within one tile, and any left standing collapse when wave 66 is cleared (wiki). Nibblers go for the player
once every pillar is down.

### Cerberus

`play.html?sim=cerberus` (`src/bosses/cerberus`): the west chamber of Cerberus' Lair (region 4883) from the cache,
from the portcullis (Exit: back to the passage, fight reset) up to the Soul Devourer skull and the soul river.
She sits for 6 ticks after you step into her chamber, then stands up (you can attack her from then on, her triple
starts 2 ticks later) and fights from where she sits; she never walks in after you (wiki: "Cerberus does not move in to attack players"). A wall of flames rises across the chamber's
mouth behind you; walking over it costs 5 hitpoints each way, and leaving her chamber that way makes her sit back
down with full hitpoints and the attack count from the start (the wiki's reset for the no-ghosts strategy).
Her attacks follow the wiki's pattern table (`scheduled()` in `cerberus.ts`, tested): attack 1 and every 10th is
the triple attack (magic, ranged 2 ticks later, then a bite 2 ticks after that which lands wherever you stand),
every 7th below 400 hitpoints the summoned souls, every 5th below 200 the lava pools (triple > souls > lava), and a
10% chance that a due soul or lava attack is a normal one instead. Normal attacks every 6 ticks: magic or ranged
from anywhere, and the bite too when you stand beside her (not diagonally); nothing while you stand under her.
Every hit has the infobox max of 23 and an accuracy roll from her stats; the right protection prayer at the
throw blocks it all. The souls (red melee, green ranged, blue magic, in a random order) rise out of the skull into
the row in front of it and throw west to east, 12, 14 and 16 ticks after the howl: prayed, 30 prayer drained (15 with a spectral
spirit shield worn); unprayed, 30 damage (22 on an elysian spirit shield's 70% proc). The lava: one pool on your
tile and two at random on her floor, spat as fire that lands 1 + (1 + distance) / 3 ticks later; 10 on landing,
then 15 every 2 ticks you stand on one (12 with an anti-dragon or dragonfire shield). When she dies the souls
vanish and the pools and the wall of flames go out. She counts as a demon (Arclight, Emberlight, burning claws).
The chamber's animated scenery (lava fires, the soul river's waves, the slime pools and the skull) is drawn by the
sim, since the scene builder draws map locs frozen (`scenery.ts`, from the cache map). Sounds: the cache's own
Cerberus soul and lava sounds where it has them, hellhound and growl stand-ins for her own animations (`sounds.ts`).
Practice starts (`&phase=`): souls next, lava next, and attacks 14 and 15 (souls then lava). The Gear picker has the
wiki's melee setups as three budgets and its ranged setup, each with the spectral spirit shield in the inventory.
No wiki tile marker pack exists for her; paste your own.

### God Wars Dungeon generals (Commander Zilyana, General Graardor)

`play.html?sim=zilyana` and `play.html?sim=graardor`: the general's chamber from the cache (regions 11602 and
11347) with the general and her or his three bodyguards where the OpenRune instance spawns them. The shared code
is `src/boss-kit/gwd/` (`chamber.ts`: bodyguards, altar, door, kill count and respawn; `sim.tsx`: the panel and
options), so Kree'arra and K'ril use the same. Each chamber starts at the door, inside. **Pray** at the altar
(once per 10 minutes, not within 17 ticks of combat) restores prayer; **Open** on the door says it only opens
from outside, as in game (wiki: no way out but the altar teleport or a teleport out).

Options: First kill (door) or Next kill (respawn: everything comes back 150 ticks, 1:30, after the general
dies, as the wiki gives for the whole room); finish on the general's death, on the whole room or keep going
(trip mode, kill count and best kill time in the panel). Hits land on the tick the projectile arrives
(`gwd/timing.ts`, server projanim maths, `test/gwd.test.ts`).

- Zilyana (255 hp, attack speed 2): melee up to 27, magic 10-20 on a hit (Mod Ash) that Protect from
  Magic blocks (wiki strategy: always pray it), both only from melee distance, so moving her off you skips
  attacks. Starlight melee 15, Growler magic 16, Bree ranged 16 (speed 5). Packs: the wiki's bow of faerdhinen
  no-stamina route.
- Graardor (255 hp, attack speed 6): melee up to 60 crush, 1 in 3 attacks a ranged slam of 15-35 that hits
  everyone in the room, both only from melee distance (Mod Ash). Strongstack melee 15, Steelwill magic 15,
  Grimspike ranged 21. Packs: the wiki's altar-door (flinch) route.

### Kree'arra and K'ril Tsutsaroth

Both run on the shared God Wars chamber (`src/boss-kit/gwd/`): the general and his three bodyguards from the
wiki's spawn tiles, all after you from the start, hits landing on their projectile's arrival, the altar's Pray
(once per 10 minutes, out of combat) and the door. Setup picks a first kill (in through the door) or a next kill
(waiting inside for the respawn), and whether the run ends with the general, the whole room or never (a trip).

- Kree'arra (`src/bosses/kreearra/`): grey (ranged, max 69) and blue (magic, max 21) tornadoes every 3 ticks,
  anywhere in the room. His magic rolls against your ranged defence (Mod Ash). The grey tornado throws you one
  tile straight away from his nearest tile when it lands, diagonally off his corners, and not at all when a
  wall is behind you (the corners). The claw (max 26) only comes while you don't have him targeted and he's
  beside you; then he walks to you. He and his flock fly: melee is refused with the game's message, except
  halberds and salamanders. Rules in `kreearra.ts` (tested), engine wiring in `chamber.ts`.
- K'ril Tsutsaroth (`src/bosses/kril/`): every 6 ticks, only while you're beside him: 2/3 melee (max 46,
  poisons from 16 even through prayer), 1/3 shock wave (10-30 on a hit). While you pray melee, 1 melee in 9 is
  the YARRRRRRR! smash: 35-49 through prayer and defence, half your prayer points gone (a quarter with a
  spectral spirit shield). Balfrug's fireball does its damage as he casts (wiki: abnormal projectile); the ball
  still flies and bursts or fizzles on arrival. All four count as demons for demonbane. Rules in `kril.ts`.
- Sounds: the cache only has wing beats, claw swipe and K'ril's own swipes; the rest come from the game's
  sound list by name (`sounds.ts`). Tstanon's claw and Balfrug's death are played by the fight, because the
  CoX ice demon shares those animations.
- No wiki tile pack exists for either chamber.

## Standing under a boss

The engine holds a monster's attack while its target stands on one of its tiles and walks it off (OSRS:
an npc can't attack from on top of you). The wiki names the bosses that hit you there anyway, and the
sims do the same: Hunllef tramples (up to 68 typeless), Ba-Ba stomps after 2 ticks, Vasa and Tekton
stomp every tick, Vespula stomps when enraged, Akkha melees anyone under him, the Whisperer melees under
her as beside her, Araxxor's cleave shrinks to 1x1. Jad, Zuk, Vorkath, Zulrah, Hydra, Muspah, the DT2
bosses, the Hueycoatl and Tormented Demons have no trample on the wiki, so they get none here (Jad,
like every Fight Cave monster, just holds his attack until he has walked off you).

Walking through a boss works the game's way too. Players path through npcs in OSRS; only a few are
solid (the server's `blockwalk=all`), and then a click on the far side walks you around them. A unit
says so with `blocksPlayers` (`patches/osrs-sdk-solid-npcs.patch`), which the player's path search reads
each tick; an npc that is already on top of you never traps you. The wiki names two solid bosses among
the sims, both only for part of the fight: Tekton once he stops in his combat stance ("it is not possible
to walk under him"; he can still be walked through on his way to you and back to the anvil), and the
Alchemical Hydra while its flame special's side fires burn. Nothing on the wiki makes any other boss or raid
monster here solid, and its step-unders and tramples (Araxxor, Akkha, Hunllef, Vasa, Ba-Ba) need them
walkable, so they stay that way.

## Guessed numbers

Where the wiki gives no number the sim uses the server's guess (see `docs/quirks.md` in the repo root):

- Kree'arra: the split between his two tornadoes isn't on the wiki; 40% blue (Kronos). Projectile timings for
  Kree'arra, his flock, K'ril's shock wave, Zakl'n and Balfrug are Kronos' (heights x4), with the hit on the
  tick the projectile is drawn arriving rather than Kronos' shorter 16 ms count. The grey tornado knocks back on
  every landing. Bodyguard sounds are matched to animations by name.
- K'ril Tsutsaroth: the melee poison chance is 1 in 8 (Kronos; the wiki only says "a chance").
- The Great Olm: the penultimate left claw's healing starts two attacks after the swap and lasts two
  attacks (wiki), shown as a chat line rather than the infinity icon. A lone raider's swap marks its
  landing tile with the portal colour every 2 ticks. Attack order, hit ticks, projectile flights, hands, hazards
  and sounds follow [Scim.GG](https://github.com/scimgg/scimgg)'s recordings (`docs/encounters/great-olm-facts-spec.md`,
  MIT). Where they differ from the wiki the recordings are used: fire wall 41-65 (wiki 50-65), leaping flames 5-10
  (wiki 8-10), bomb radius 3 (wiki 4). A lone claw is back 33 ticks after it falls, which
  [MjthYCYM89A](https://www.youtube.com/watch?v=MjthYCYM89A) (2026-08-14) 2:13.4-2:33.0 also shows. Not modelled: the
  wall alcoves, the claws' regrow bars, the exit crystal and chest.
- Olm's fire wall: you can't walk through it. **Douse** on a segment (from beside it, inside or outside the
  walls) puts that one tile out and leaves a gap; whoever is still between the walls when they burn out takes
  41-65. Water carried is poured first (water-filled gourd vial, bucket of water, watering can), else the
  lowest-level water or ice spell (or Humidify) the player has the Magic level and runes for, from the rune
  pouch, with a water staff, Kodai wand or Tome of water paying the water runes; the spellbook isn't
  checked. The sim's Olm kit carries two gourd vials of water (the raid's geysers fill them); the wiki's
  CoX setups carry no water runes, so they can't douse.
- Tekton: Protect from Melee lets half of a blow through (wiki: 50% prayer penetration). A swing picks its
  two sides (front and right) when it starts and lands one tick later on whoever is still there, so a step
  round to his left or out of melee range dodges it; the wiki only says there is "a small delay", the tick
  comes from the attack animations' impact sounds (client frames 27-42). One swing with nobody in reach
  sends him back to the anvil (wiki).
- Muttadiles: the submerged magic and the big one's ranged and magic go through prayer at 25%. The
  magic projectile is a stand-in (Zulrah's fireball). No exit tendrils.
- Vespine soldiers: fly like Vespula (no melee, 1 hp floor) until 20%, then land: ranged-immune, they
  explode 33 ticks later (wiki: "after some time").
- The Leviathan: volleys, flights, rocks, stun, both specials and the enrage are measured in [Scim.GG](https://github.com/scimgg/scimgg)'s
  recordings of both modes (`docs/encounters/leviathan-facts-spec.md`, MIT). Not measured, so guesses: how often it
  bites, the seventh volley's orb count (the sixth's is used), the awakened boulders' most damage, the melee orb's
  most, which way a player inside a landing boulder is pushed, and what an enrage does to a smoke blast under way. The
  rubble loc draws nothing in rev 236, so lasting rocks use model 49264.
- The Whisperer: seed layouts and the bind/chase from the server port; awakened rules from the wiki (the server
  has none), with one more soul at each cardinal point. The volley clock is read off the wiki's "tentacle dodging"
  clip: a volley every 8 ticks, tentacles 4 ticks after the first shot, striking 3 later. The awakened 10 is the
  infobox's attack speed, which fits two more shots and the same rest. Her enrage (pull 5 ticks after the hit that
  empties her, first shot 8 after) is read off the wiki's enrage clip. Guesses: 6 ticks to her next attack after a
  melee, and a screech hitting a tick after it starts.
- Duke Sucellus: from the server: ice falls one tile a corridor every 2 ticks (the server leaves the
  outer west column out; the sim uses the whole corridor), the gaze-safe columns (two either side of
  him, all the way down), cone timing (resolve 2 ticks in, gone after 4). Guesses: an extremity's gaze
  covers its corridor's full width (the server's 3x3 leaves the inner column safe; footage doesn't);
  a pickaxe swing gets salt 30% (iron), 55% (rune), 70% (dragon) or 75% (crystal) of the time, every
  3 ticks, like picking (the wiki only says a better pickaxe is faster); the vat ferments for 7 ticks;
  awakened poison fills 124 of 370 (3 poisons, as the wiki says); the normal fight's gas damage floor; the slam and
  gaze minimums; how a bolt's damage is spread (the lower of two rolls). Pools hit 9-12, orbs 25-27 from 560
  hitpoints. Measured in [Scim.GG](https://github.com/scimgg/scimgg)'s
  recordings (`docs/encounters/duke-facts-spec.md`, MIT): the awakened volley's 0/3/5/7 offsets, his next
  action a tick early after it, bile 27 times in 58 then a full attack before the next, pools of 9 ticks
  hurting through their drying tick, bolts landing 4 ticks after the windup, melee 18 times in 55 away from
  his row (no chip there), orbs every 12 ticks with the 3-tick warning (graphic 382), a flare smoking 3 ticks after it is called, burning
  from the 4th every other tick and gone at 18 (16 enraged), the gaze hitting 5 ticks in and only the tile rows
  right behind the pillars hiding you. Stand-ins: the bile pools draw the Olm's acid pool, the
  orb the Path of Het orb. The awakened slam (36-81, 60 prayed) and gaze (72-121) minimums scale the
  wiki's maxima. Grinding is a left-click on the mushroom instead of using the pestle on it.
- Tightrope: protection prayer makes half the deathly guardians' shots miss and halves the rest; the deathly mage's spell graphic (water blast).
- Guardians: the cache map has no npc spawns, so they stand on the floor either side of the passage mouth
  (layout 0's doorway at x 8-10, z 19-20), facing the room as in the wiki's screenshot. Combat follows the
  wiki's flinching rules (a hit out of combat holds the reply 2 ticks, 8 ticks out of reach ends combat),
  so stepping in, hitting and stepping back is never hit. The shove out of the passage hits 5-15 (the wiki
  says "moderate damage"); stomp numbers as in the server port.
- Raid layout (`?raid=`): built from the wiki's rules (regular raids hold five rooms a floor, large raids
  six; a resource and a scavenger room on every floor, the first scavenger room before the first puzzle;
  large raids hold five combat rooms and three puzzles). Jagex says regular raids are small or medium
  equally often without defining them; here a medium raid has four combat rooms and two puzzles, and a
  small one trades a combat room or a puzzle for a second scavenger room.
- Path of Scabaras: puzzle rules, rock damage and scarab top-ups (one a side every 10 ticks) come from the server port; the entry barriers, crawl holes and stepping stone are drawn by the sim in place of the map's own (map scenery can't be clicked), each crawl hole is used from its own side of the wall and the stone from the near ledge.
- Path of Het: the four mirror and barrier drafts, beam timing (first shot 10 ticks in, then every 9), orb waves (2 every 7 ticks) and seal damage come from the server port; the wiki gives the solo seal hitpoints and the 15-tick weak window (8 swings, one every 2 ticks).
- Kephri: server numbers for timings the wiki doesn't give (autos every 6 ticks, 3 autos before the
  first special and 4-5 after, dung 5 ticks after the warning, eggs land in 4 and burst after 15,
  stuns of 54 and 51 ticks, soldier heals 5-7% every 5 ticks, arcane swarm 27 ticks after charging,
  max 65). The spitting scarab reaches 8 tiles (wiki strategy page; the server says 10). The dung
  strike's 2-second stun is a 3-tick freeze. Her 40% fire weakness counts for staves autocasting Fire Surge. The rev 236 cache lacks the 30-cycle fireball shadow, so path 6 shows the
  60-cycle one.
- ToA invocations: the wiki gives no numbers for Arterial Spray's extra healing (the barrage heals 3x
  its damage instead of 2x) or Penetration's Defence drain (5 levels an obelisk strike). Lively
  Larvae lays exactly 4 dark eggs a raider (wiki; the server rolls 3-5). Medic! swarms crawl one
  tile a tick, half a shield swarm's two (wiki "50% slower"). Quiet Prayers adds 10% to whatever
  a prayer already lets through (server penetration +10). Path Level invocations raise every path
  once on entering the raid, as on the wiki (the lab server raises unfinished paths again at each
  Nexus visit).
- Path of Apmeken: wave order and pacing (first wave 16 ticks in, next when 2 or fewer non-thralls
  are left, 3 before the last), Sight timing (first issue 30 ticks in, 20 to fix it, then every 26-30),
  failure and wrong-fix damage 22, explosion 14-16, venom pools 6-8 for 30 ticks and shamans' 4-5
  thralls come from the server port. Thralls drain 2 prayer a swing (wiki: a share of the hit). Shamans
  don't switch to magic when poisoned. Venom pools hit but don't venom the player.
- Ba-Ba: server numbers for her timings (autos every 6, a special 2-5 ticks after the 1st and every
  5th auto, rockfall cooldown 50, throw 13 ticks after a rockfall landing 6 later, stomp after 2 ticks
  under her), rock 19-24, throw 24 split, shockwave 17 less 10% a ring, energy blasts 8-9, boulder hit
  14-18, baboon shots 12 (the wiki has no max). Boulder rows every 8 ticks (6 with Boulderdash), ten
  rows (fifteen). Gotta Have Faith adds (99 - prayer) / 5 (wiki: more damage the lower your prayer;
  the server adds prayer / 5).
- Path of Crondis: timings from the server port (acid every 5 ticks, 2-3 trails a base, spear walls
  on fixed 10-tick clocks, crocodile waves every 46-50 ticks crawling a tile every other tick, palm
  bites 2-5 every 7 ticks), hazard hit 4-12. A hazard hit also drains 2 prayer (wiki strategy page;
  the server drains none). Empty asks no confirmation, and the container can't be used on the palm
  or a waterfall (left-click only, so the wiki's 1-tick-per-trip saving isn't possible).
- Zebak: boulder and jug placement and wave gaps from the server port. His ranged and magic attacks hit 8 ticks
  after he throws, 6 from path level 4, and switch style with the odds Scim.GG recorded on his phantom in
  the Wardens fight (`docs/encounters/wardens-facts-spec.md`; his own room isn't recorded). Read off videos of
  his room: he screams 2 ticks after his 4th attack since the boulders, his 3rd in the second Great Roar, and
  attacks again 15 ticks after that attack (the server screams 33 ticks in, which only fits 7-tick attacks).
  Raid 500, 5-tick attacks: [84wha2sSWwU](https://www.youtube.com/watch?v=84wha2sSWwU) (2026-05-14) 19:44-20:08
  and 21:10-21:32. 6-tick attacks: [KZG4tIS31N8](https://www.youtube.com/watch?v=KZG4tIS31N8) (2023-02-16)
  3:53-4:19 and 5:14-5:37, [N2DCZ1nt4p4](https://www.youtube.com/watch?v=N2DCZ1nt4p4) (2026-04-01) 34:08-34:29.
  Not seen at 7 ticks, so assumed the same there. The first also shows the 5-tick attacks, the 10 and 15 ticks
  from a special to his next attack and the 7 between wave rows. Wiki over server:
  acid hurts 1-3, then 3-6, then 6-10 a tick the longer you stand in it (the server: 6-10 from the
  first tick) and poisons for 2; a blood barrage does 8-11 (raid-level scaled), Protect from Magic
  blocks it and otherwise he heals twice the damage (the server: 3-5, heals 5); blood clouds lose
  2 hitpoints every tick (the server: 2 per tile moved). Protect from Melee halves a water
  crocodile's bite (wiki: "partially blocked"; the server blocks it fully). Swimming shows the swim
  sequence over the normal walk (the engine has no per-player stand/walk set).
- Wardens: timings, tiles, orb lanes, pyramids, obelisk specials, siphon spots and the collapse order
  from the server port. Wiki over server: the core stays out 21, 29 or 37 ticks (server 24/32/40).
  Kept from the server where the wiki gives no rule: the charged shot always lands, shield hits roll
  normal accuracy (wiki: always hit, damage scaled by accuracy; same expected damage), the shield
  doesn't regenerate, a reversed siphon reflects 50 + (max hp - 880) x 90 / 1760 (the wiki says about
  5.3% of max hp). The enrage is Scim.GG's recording: lightning walks the floor's 38 zones three ticks on,
  three off, a bolt every hit at most each third tick, rows fall middle first, and Zebak's and Ba-Ba's phantoms
  speed up only with Insanity. Crondis path levels don't change the Zebak phantom's flight yet.
- ToA supplies: the spirit's offer shows at the start of the room instead of in the Nexus; supplies go
  into the bag with a "Store" option instead of using them on the bag; silk dressing heals up to 5
  over max hitpoints (server cap); ambrosia cures poison and venom.
- Zulrah: timings and sites are measured in [Scim.GG](https://github.com/scimgg/scimgg)'s four packet
  captures (`docs/encounters/zulrah-facts-spec.md`, MIT): spots, spits landing 3 ticks after at any distance,
  tail sides (left 6, right 5, the next stare 2 ticks after a landing), the 7-tick stun, dive on S, rise on S+3, attackable from S+7 until the tick it sinks,
  first act on S+6, the opening's first clouds 11 ticks after it rises (attackable from the 4th), it surfaces looking at the
  foot of the island and looks at each cloud or snakeling site it spits at, the dive 4 ticks after a last orb (one landing then hatches on the first act),
  snakelings dying 51 ticks after hatching, tanzanite 2/3 magic, and the nine cloud sites round the U
  (the opening's fixed 4-barrage fill, every barrage two sites at most two steps apart, snakeling orbs on
  the same sites, none twice in a phase). Guessed: later barrages pick a pair at random, keeping clear of
  this phase's and the next phase's hinted stand tiles where they can (the captures' per-phase sequences
  aren't used); a hidden player makes Zulrah drop the phase's remaining spits after 8 ticks (Scim.GG's
  policy); clouds hurt 1-5 a tick (no venom). Magic snakelings reach 8 tiles. Snakeling stats from the wiki.
- Jewelled crabs: four crabs solo, bite max 5, the orb takes 10-20% of current hitpoints.
- Thieving: chests relock 8 ticks after opening, the scavenger eats a grub every 2 ticks and, after a minute unfed, loses a grub's worth every 10 ticks.
- Ice demon: max hit 30.
- Skeletal Mystics: punch max 20, spells max 25.
- Akkha: special attack after seven regular attacks, six with Stay Vigilant (wiki, and the server); his shadows' 70 hitpoints scale with raid level like every ToA npc (the server
  leaves them at 70). The hourglasses stop charging while a memory blast plays (wiki) and a slam that
  comes due meanwhile waits for it to end. Memory lights last two ticks each, back to back (the
  server's loc lifetime); the light and orb models skip the engine's one-tick hold on new mobs.
- Vardorvis: axes, bleeds, dashes, spikes, heads and Strangles follow [Scim.GG](https://github.com/scimgg/scimgg)'s recordings
  and packet logs (`docs/encounters/vardorvis-facts-spec.md`, `vardorvis-policy.md`, MIT; most of them awakened). The
  normal fight's axes (first 14 ticks after your first hit, then every 13, 8 once enraged) are read off videos:
  [ZJOSZDUcd50](https://www.youtube.com/watch?v=ZJOSZDUcd50) (2025-02-14) 2:53-4:11 and, enraged,
  [nBGvJNpcInw](https://www.youtube.com/watch?v=nBGvJNpcInw) (2026-07-21) 2:17-2:37. Not
  measured, so the wiki's or a guess: the least a normal axe hits, normal heads doing no damage, Protect from Melee letting 25% through
  (the wiki; the awakened recordings show 10%), a failed Strangle's flat 25 (40), a Strangle taking 1 wave in 8 in
  the normal fight too, the hitpoints at which a normal dash gets its third dart, and enraging below 280 awakened
  (the wiki says a third).
- Phantom Muspah: wiki over server: the starting form is random and sets which special comes first
  (ranged: clouds; melee: homing spikes); homing spikes are existing spikes (never ones beside you or
  under it), move orthogonally and stop at idle spikes; players walk through spikes (Mod Arcane), spikes
  under the Muspah block the shockwave; the shockwave lands 3 ticks after it arrives home and the shield
  2 later (server: 11 ticks); the shield skip; its melee lands as it swings (the step-back method's tick list). From the server where the wiki gives no number: its 5 to 1
  ranged to magic mix, 2-4 extra spikes a swap, cloud hops and their 3-6 tick drift (the pattern is a
  guess; clouds never cross the wiki's optimal tile, 28,29), cloud hits up to 20, projectile launch points
  (the spit a tile up at the front of its body, the orb 400 units over its middle). Guesses: a magic orb
  you pray against after the 3rd tick does half damage; the shockwave corrupts twice as hard as the
  orb (6, 12, 18); in the shield phase a spike comes under you every 4th attack; after the shield 3-5
  spikes grow next to existing ones every 4 attacks, and 6-8 when the shield breaks. Freeze resistance
  33% (wiki) is modelled. Wiki: the teleporting form can be attacked; defence drains stop at 125 and
  the shield resets it to 200; enchanted sapphire bolts take 33 from the shield 1 time in 4 (any hit above
  0 stands in for the accuracy roll).
- Corrupted Hunllef: from the server where the wiki gives no number: the floor patterns and their
  warning/burn ticks by stage, the first pattern at tick 7, tornadoes 8-11 attacks apart and 3 ticks
  after the summon, lasting 20 ticks, the magic to prayer-disable mix (3 to 1) and its 20-tick
  cooldown, normal-mode unprayed hits (51/41/34/26; wiki "50+"). Wiki over server: tornadoes in full T1
  armour (Corrupted) do 15-25 (server 14-25) and hit every tick you share their tile (server: every
  other). Guesses: its first attack 5 ticks in; protection counts when it attacks rather than when the
  hit lands; a tornado stands still the tick it appears; a trample does its unprayed max at most and
  ignores accuracy; the staff ignores Augury's damage boost (wiki: 40 with it); it always starts on
  Protect from Melee (the wiki's speedrun notes hint it may vary); projectiles land 2 ticks after the
  attack (server: 19 cycles plus distance); tornadoes move a tile a tick.
- Gauntlet prep: monster stats are the wiki's (the rev-236 cache has none for the skill monsters);
  gathering succeeds every 3 ticks whatever your level and food never burns; monsters only aggro
  in your room; the boss barrier lets you pass from any side; cooking takes 4 ticks a fish. Gathering every
  3 ticks and the pump filling a vial every 2 are the server's; crystalline spiders are size 1 (cache) where
  the wiki says 2; the barrier and platform yes/no question text is the sim's own.
- Rune pouches: 1,000 of a rune where the wiki's {{Rune pouch}} names it without a count. The wiki's CoX setups
  don't say what their pouch holds: Death Charge runes (blood, death, soul) in the rune pouch, thralls and
  Death Charge (fire, blood, aether, death, ToA's divine pouch) in the divine ones.
- Vorkath (not on the lab server, so wiki numbers where they exist and the sim's own choices where
  they don't): standard attack odds (ranged 4, magic 3, one each for dragonfire, venom, prayer
  breath and firebomb; beside him half his ranged attacks become melee); his first special is a coin flip; firebomb
  flight 5 ticks (wiki clip: it lands as his next attack starts), half damage one tile off; the
  timings below match the wiki's acid, woox-walk and spawn clips stepped through frame by frame; acid: pools land 2 ticks after the spit, rapid fire
  starts 5 ticks in, one shot a tick landing the next tick, phase over after 30 ticks, attacks
  resume 5 ticks later; spawn: thrown 2 ticks after the ice breath, 3-tick flight, hatches a tick
  later, walks a tile a tick (diagonals first), explodes once beside you for floor(60 x hp / 38),
  and he attacks 2 ticks after it is gone. Waking and dying take 7 ticks. Enchanted bolts proc
  with the Kandarin hard diary done (ruby 6.6%, diamond 11%). Explorer's ring, the wiki's bottom
  ring, has no combat stats, so the budget ranged kits leave the ring slot empty.
- Fight Cave: Tz-Kih drain 1 prayer a hit (wiki); the next wave comes 5 ticks after the killing hit
  ([yxzL-LQ-t_c](https://www.youtube.com/watch?v=yxzL-LQ-t_c) (2020-05-02) 1:53.8-1:56.9,
  [jr_RqLeR2Cg](https://www.youtube.com/watch?v=jr_RqLeR2Cg) (2021-04-18) 1:42.2-1:45.2, 3:43.3-3:46.2 and
  4:06.1-4:09.1) and the first 5 ticks in (a guess); Jad's prayer is read 3 ticks after the wind-up, a rock lands 2 ticks after
  that and his fire after its flight, 0-4 ticks by distance (recorded by Scim.GG on the Inferno's Jad); next to the player Jad bites a third of the time;
  Yt-MejKot heals 1-10; healers go back to Jad once the player is 15 tiles away ("too far" on the wiki).
  The cave walls are teal until the loc recolour fix in the cache reader (Zulrah PR) is in.
- Barrows: the tunnel monsters use the cache's default npc ranges (wander 5, hunt 5, max range 7) and the
  server's wander odds (1 in 8 a tick), walk straight at a tile rather than pathing, and come back only while
  you are in the tunnels; the brothers' 50% air weakness counts: staves autocast Wind Surge at them.
- Barrows: Ahrim casts from 10 tiles and Karil shoots from 8 (a staff's and a crossbow's range); a curse
  drains 5% of the base level; Verac's Defiler hits through Protect from Melee at two thirds (server);
  doors move you across without the door swing; no hint arrow over the brother; clue scrolls are left out
  of the chest; the budget gear setup has an amulet of glory where the wiki has an amulet of air (not in
  the rev 236 cache). The brothers' melee attack bonuses come from the cache npc params (Dharok slash
  +103, Guthan +75, Torag and Verac crush +82); the wiki infoboxes list 0. Rockfall 0-6, crypt drain
  timing, door spawn odds, leash and the 11-enemy cap are the server's.
- Tormented Demons: wiki numbers where it has them (fire bomb 40-45, bound 2 ticks then 2 more to
  step off before the bombs burst); the server port's 20-25 bomb damage isn't used. A single fire
  bomb (no bind) lands 3 ticks after the throw (read off the wiki's triple-demon clip). Two demons share one
  bind per cycle (the wiki: "the demon(s) will briefly bind the player"); the other's 10-attack count starts over.
  Projectile heights are the server port's (magic 344, ranged 400, bomb 344). The wiki contradicts itself on 4-tick
  weapons against two or three demons (text: faster, table: stays 4); the sim follows the text. The first attack's
  reduced damage through prayer, healing when combat breaks off aren't modelled; the 30% water weakness counts for staves (Water Surge).
- Araxxor (the server has a port, so projectile heights, offsets and timings come from its capture; the rest is
  the wiki): an acid pool hurts 4, then 1 more a tick you stay on it; pools grow 1 a tick and venom procs
  1 in 3 (guesses; the server rolls 4-5). Max melee uses the Scythe because the Obligator isn't in the item data.
  Ruptura bursts scale with the araxyte's remaining hitpoints. The enraged cleave reaches 2 tiles
  (wiki; the server's capture says 5). The acid splatter covers 7x7. Eggs use the hatched araxytes'
  defences. A hatched araxyte engages 5 ticks after hatching. Start tile at the tunnel mouth.
- The Hueycoatl (not on the server; wiki, cache and the wiki's clips): she attacks every 8 ticks
  (5 in the final phase), alternating glowing symbols and rain fire, symbols first, 12 ticks after
  you land. Rain fire takes 5 ticks to land and reads your prayer as it lands. Symbols cover every
  other tile within 2 of you. Body parts stand on the open tile at each cave mouth; the tail lies
  over its cave mouth (5x5), slams 5 ticks into rising, swaps sides every 33 ticks (2 to sink, 7 to
  rise) and its shockwave is a square ring that grows a tile a tick from the tail, up to 16; the
  broken tail keeps slamming where it broke. The chain into the arena isn't in the map, so you start
  at the north end of the body pocket. The seer's pillars (damage buff for teams of three or more)
  aren't modelled: solo can't light them. A tail miss chips 1 only when crush is your best attack bonus (the wiki's
  sentence is ambiguous). Defence drains stop at 120. The launch graphic plays on her centre tile at 500 units.
  Her 60% earth weakness counts for staves (Earth Surge).
- Alchemical Hydra (not on the server; wiki, OpenOSRS hydra helper, wiki footage): the vents spray
  together every 8 ticks (player guides), the hydra has to cover the vent tile then; each wrong vent
  adds half the gap to the empowered max, two at most. It attacks from up to 10 tiles while it walks
  up to you (the wiki's lure tiles show it ends next to you); its shots take 1 + (3 + distance) / 4 ticks from its nearest
  edge (guess). Its first attack comes 4 ticks in and a
  phase change takes 4 ticks. Poison blobs fly 3 ticks and land within 3 tiles of you, pools hurt 1-12
  a tick for 16 ticks (as long as their splat). Lightning leaves the corners 4 ticks after the cast and
  lasts 20 ticks. Flame walls sweep out 4 tiles a tick, the first wall 1 tick after the stun, the second
  3 later; the tracking fire leaves 6 ticks in, moves a tile a tick (two when you run or are far) for 12
  ticks and stops at vents; fire lasts 43 ticks (its spotanim) and hits every tick you stand in it.
  The phase 2 empowered max (52) copies phase 3; the infobox reads "26x2". The on-task slayer helmet
  bonus isn't modelled.
- Grotesque Guardians (wiki where it gives a number; the rest guessed): each phase changes at 55% (the wiki's
  own pages say 55% and "around 50%"); Dawn's stone ball 1 attack in 5,
  thrown at your tile and landing 2 ticks later; her kick half the time when you stand beside her; Protect
  from Missiles blocks her orbs fully (the wiki only says to pray against them). Dusk charges his blinding
  burst for 8 ticks after a slash and bursts 3 ticks into the animation for 22-33 (wiki: "high 20s",
  infobox 33), knocking you 2 tiles back. Rocks: 9-10 a fall, one on your tile, landing after 3-6 ticks
  (the four shadow graphics' lengths), first 8 ticks into phase two then every 20. Lightning: 8 waves a
  tick apart, two bolts a wave, one on your tile, striking 2 ticks after the graphic appears (wiki: a one
  second warning) for 5-10 a tick on it and the eight around it. Spheres: 3 (one time in four 2), every
  40 ticks, each growing small, medium, large 8 ticks a stage before flying to Dawn. Prison: you are
  dragged 4 ticks into his special, the cell shuts 5 ticks later for 45-65 (wiki: up to 65), again every
  30 ticks. Where they land after waking and where they fly for the lightning are read off the wiki's
  pictures. The sounds of the few silent animations (sounds.ts) are picked by name; the blinding burst's
  white flash over the screen is a guess.
- Doom of Mokhaiotl: ticks, tiles, odds and damage measured in [Scim.GG](https://github.com/scimgg/scimgg)'s recordings and packet
  captures (`docs/encounters/doom-facts-spec.md`, MIT), then the wiki, then the lab server's port. Rates are recorded
  counts, not known rules: a rock throw 52% of the time (9% right after another), a melee charge after 57% of the rock
  throws. The rock model's facing is picked from its tile, and the shielded boss bar's exact blue is a guess (the wiki
  only says it turns from green to blue).
- Yama: phase 3 (its clock, waves, crashes, flares and what prayer lets through) is measured in
  [Scim.GG](https://github.com/scimgg/scimgg)'s packet captures (`docs/encounters/yama-facts-spec.md`, MIT). No source gives the phase 1
  specials' damage, so Infernal Rockfall and the shadow spikes hit 25-50 (spikes drain 10 prayer). Also guesses:
  phase 1 and 2's melee leak (set from the wiki's 6), poison 1 melee in 4, fire streaks (8-15, 2 tiles a tick on 3
  rows, 5 in phase 2, a 3-tick bind), a flare's blast between the captured hitpoints, the Judge's surges (15-29), fireballs
  (12-18) and first action. Which glyphs share the throne's colour was read off the wiki's clips. Burn, the
  glyphs' item buffs and the east (second player's) pocket aren't modelled.
- Fortis Colosseum: monster hit ticks, projectile flights, the sky javelin, bees, totems, Reentry, Solarflare,
  Volatility and the gaps between waves follow Scim.GG's recordings (`docs/encounters/fortis-colosseum-facts-spec.md`,
  MIT). The wiki says higher Solarflare tiers hit harder; the recordings show 10-20, used for every tier. An offer
  prefers upgrades of modifiers you hold twice over new ones. The warband's pathing is approximate.
  Sol Heredit's numbers are upstream's, except what [Scim.GG](https://github.com/scimgg/scimgg)'s packet
  captures measured (`docs/encounters/sol-heredit-facts-spec.md`, MIT; `src/bosses/colosseum/solSchedule.ts`):
  specials need 4 regular attacks since the last above 50%, 3 to 25%, 2 below (the fight's and each phase's
  opening spear doesn't count), then come 18% of the time, 5% more per further regular, at most 32%; only
  the triple from 90% to 75%, then grapple or triple evenly; spear and shield hits (and a failed grapple)
  are the higher of two 0-44 rolls; crystals are ready 22-29 ticks after firing, 5 enraged, and enraging
  readies them at once. Their chance law is their fit to the captures, not a known server rule.
- Inferno: attack cycles, hit ticks, projectile flights, the melee's dig, the mager's resurrections, Jad and Zuk
  follow Scim.GG's recordings (`docs/encounters/inferno-facts-spec.md`, `zuk-facts-spec.md`, MIT). A Jad healer
  heals 10 (recorded; the wiki says 15-24). Monsters don't regenerate hitpoints here. The wiki gives the pillar collapse
  as half the player's hitpoints; monsters next to it take the same half (the wiki only says they are hit).
- Cerberus (wiki only; no server port): her balls fly like the shared npc magic projanim (172 to 124 units, 51
  cycles in, 46 + 10 a tile), so a hit lands floor(end/30) ticks after the throw. The triple attack holds her clock: the
  next attack comes 6 ticks after its bite. Read off two videos, `v1`
  [-HMKjSXsOT0](https://www.youtube.com/watch?v=-HMKjSXsOT0) (2026-07-07) and `v2`
  [bgrt7xAEzmA](https://www.youtube.com/watch?v=bgrt7xAEzmA) (2026-03-04): she stands up 6 ticks after you enter or she
  respawns (v1 3:37.0-3:40.3, v2 4:43.5-4:47.2 and 5:49.6-5:53.2) and starts the triple 2 ticks later (first ball seen at
  v1 3:42.6, v2 4:49.6 and 5:55.5, 51 cycles after its throw). Howls at v1 4:06.7 and v2 5:13.5: the souls show 7
  ticks later (4:10.9, 5:18.0), and the prayer drains come 12, 14 and 16 ticks after the howl, before the throw is
  drawn (4:13.8, 4:15.0, 4:16.3; 5:20.8, 5:21.9, 5:23.2). Her next attack comes 8 ticks after the howl (v1 4:11.5),
  the others every 6 (v1 3:45.0-4:06.7). How long the triple's balls fly isn't settled: they may land a tick or two
  later than here. The ranged and magic souls throw
  Cerberus' own balls (only the melee soul has a projectile of its own, `spectre_melee_proj`). Lava pools last 10
  ticks ("a few seconds"); the fire she spits is `cerberus_special_attack_flame` and a landed pool shows
  `fire_liquid`. Beside her she picks the bite, ranged or magic at random. Ward of Arceuus and antifire potions
  aren't modelled (only the shields are).
- God Wars generals: Graardor's room is measured in [Scim.GG](https://github.com/scimgg/scimgg)'s captures (`docs/encounters/bandos-facts-spec.md`,
  MIT): his slam's flight, the sergeants' 10 tiles and flights, spells that fail with a puff and no hitsplat, npcs
  stacking, and the respawn. The other three rooms are assumed to share the reach, stacking and respawn.
  The wiki gives no split between Zilyana's melee and magic; the OpenRune port's 3:2 is used.
  Her magic graphic shows on you at once and the hit lands a tick later (no source). Out of combat for the altar
  means 17 ticks without being hit or hitting (guess). The respawn option waits 8 ticks before the chamber
  fills. Sounds the cache gives no sequence sound for are mapped by name (Zilyana's swipe, the lion's cast,
  Bree's shortbow, the goblins' mace and axe throw). The engine has one ranged defence, the infobox's
  light/standard value. Spotanims 1196 and 1203 (a second Zilyana graphic, a Bandos spot) are left out: nothing
  says when they play.

## Tile packs

Settings > Overlays > Tile packs lists switchable tile marker packs for the fight, all off by default. A pack is a
RuneLite Ground Markers export (`regionId`, `regionX`, `regionY`, `z`, `color` as `#AARRGGBB`, `label`) kept
verbatim in `src/bosses/<key>/tiles/*.json` and listed in that boss's `tiles.ts` with a name, a one-line hint,
its source and, for CoX/ToA, the room it belongs to. Markers land through the fight region's `tileFrame` (which map
region its grid is, and how its tiles shift: `RoomRegion` takes it from `SCENES`, the Inferno and Colosseum shift
x - 6 and y = 60 - local y), so they are drawn RuneLite-style (border in the marker's colour and alpha, a 50/255
fill, the label) and never join the player's own saved markers. Players can also paste their own export
(World Map orb > Export Ground Markers), saved per fight.

The packs come from the OSRS Wiki's tile marker modules (`Module:Tile markers/<name>.json`, linked from the
strategy pages; Olm's from the Perfect Olm (Solo) page), written by wiki contributors under CC BY-NC-SA 3.0. Each
pack's panel entry links its source page.
