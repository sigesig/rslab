# RS Lab boss practice

A training site of browser boss sims (solo Chambers of Xeric, solo Tombs of Amascut and single
bosses), in the style of the Inferno/Colosseum trainers. `index.html` is the homescreen, `play.html?sim=<key>`
plays one. Local, educational use only. All game assets are property of
Jagex and are extracted from an OSRS cache at build time; none are committed.

## How it is built

- Engine: [OldSchoolSDK](https://github.com/OldSchoolSDK/osrs-sdk) (GPL-3), pinned in
  `scripts/setup-deps.sh` and patched by `patches/osrs-sdk-cox.patch`: animated locs (Olm is
  made of them), single-room scenes cut from a cache region (`rooms` assets: one plane and tile
  rectangle or several planes seen from above, optionally showing some locs as others, e.g. planted roots), floor
  heights for rooms that aren't flat (units, outlines, projectiles and the camera follow the floor), static map collision
  with walls in pathing, NPC steps and line of sight, and left-click options on NPCs that can't
  be attacked (feeding a grub, picking a blossom).
  This directory is GPL-3 for that reason (`LICENSE`).
  `patches/osrs-sdk-lighting.patch` lights locs with negative contrast (the Gauntlet's glass
  floor tiles) the way the client does.
- The asset build reads the cache through `scripts/reader` (the pinned osrscachereader plus
  loc recolours and regions stitched across map squares).
- Encounter logic is engine-neutral TypeScript ported from the lab's OpenRune content
  (`src/cox/olm`, `src/cox/rooms`, `src/toa/rooms`), checked against the OSRS wiki and unit tested with `node --test`.
- Room floors (`src/cox/data/rooms.ts`) and their collision (`scripts/gen-collision.mjs`, from
  tile settings and loc footprints/walls in the cache) come straight from the cache.
- `src/cox/sdk` and `src/toa/sdk` run that logic inside the engine: units, projectiles, graphics, hits, prayers.
- Item icons (`scripts/gen-item-icons.mjs`, run by `npm run assets`) are rendered from each
  item's inventory model the way the game client draws its 36x32 sprites.
- Gameval names (`npc.olm_head`, `seq.olm_head_idle_front`, ...) are the same names the server
  uses; `scripts/gen-gamevals.mjs` resolves them to cache ids.

## Run

```sh
cd sim
npm run setup     # fetches + builds the pinned engine and cache reader (once)
npm run assets    # downloads the OSRS cache from OpenRS2 and extracts models/scenes, item icons and site sprites (once)
npm run gen       # gameval ids, room collision, gear-setup items (after changing names, rooms or gear.ts)
npm run build && npm run art   # optional: banner shots of every ready sim for the homescreen (needs Playwright)
npm start         # http://127.0.0.1:8000 (homescreen), play.html?sim=<key> for one sim
```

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
```

- `card.ts` (`src/site/card.ts` documents every field): name, kind (`boss`/`raid`), area, a one-line blurb,
  attack styles, Combat Achievements tier, the boss's hiscores icon name, `status` (`building` shows it as in
  the works) and `loop`: the fight at a glance as 3-6 short steps (`{ label: "Acid walk", kind: "special" }`),
  which the homescreen draws as a cycle.
- `sim.tsx`: `bossSim({ create: (loadouts, params) => new MyRegion(loadouts ?? [myLoadout]), loadouts: [myLoadout], Panel?, Overlay? })`
  gives the shared page (back to the site, restart, new seed if the region has a `seed`, settings, loadout).
  Export `{ App }` instead for full control, as the raids do (`raidSim` in `src/app/CoxApp.tsx`).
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
is what the homescreen's Fight button adds, and `art` tells `npm run art` which page to photograph for the banner
(and, if the player's camera doesn't face the boss, a fixed yaw/pitch/distance).

## The homescreen

`index.html` is a Boss Log in the style of the in-game Collection Log: a steel-bordered window, the bosses as
a list with their hiscores icons (dimmed while in the works, like an unobtained item), and per boss a banner
shot, the prayers that block its attacks, the Combat Achievements tier of its hardest tasks, its fight loop
as a diagram and, for raids, a link to every room. Everything visual comes from the cache at build time
(`scripts/gen-site-sprites.mjs`: boss icons, overhead prayers, tier swords, steel border, stone button,
interface backing) or from the sims themselves (`scripts/shoot-site-art.mjs`); nothing from Jagex is committed.
Bosses another thread is building show from `src/site/upcoming.ts` until their own card exists.

## Gear setups

The homescreen shows a boss's `gear.ts` setups as Budget / Mid / Max tabs with the game's equipment and
inventory layout and the worn bonuses; Fight adds `&gear=<key>`, and the sim's sidebar has the same choice
("Sim kit" is the boss's own loadout). Setups are lists of item names; `src/site/gearItems.ts` turns every item
the engine has no class for into one from its cache stats:

- armour, jewellery, capes and ammo carry their cache bonuses (blessings count without a ranged weapon);
- melee weapons hit with their best bonus (sword styles tab), crossbows and bows need matching ammo, enchanted
  ruby and diamond bolts proc as on the wiki, powered staves use their own max hit formula, and other staves
  and wands autocast Fire Surge (max 24);
- dragonbane weapons (lance, crossbow, wand) get their wiki bonus against a mob with `isDragon` (the Great Olm
  has it); Osmumten's fang re-rolls missed stabs and keeps its damage between 15% of max and max less 15%;
- potions act as the engine's nearest one (sanfew serum as super restore plus a poison cure, divine potions as
  the plain ones), ranging/magic/super/prayer potions boost as on the wiki, anglerfish overheal;
- rune pouches, lockpicks and the like just sit in the inventory.

Not modelled: special attacks, set effects other than the engine's own, salve/slayer bonuses, keris and
inquisitor passives, the swamp trident's venom. Items newer than the rev 236 cache play as the nearest older
one (`STAND_INS` in `scripts/gen-gear.mjs`: necklace of rupture as anguish, seeking dragon arrows as dragon
arrows, dragon shortsword as dragon sword). A boss that registers its own class for an item id (as the
engine's items, `RaidItems` and a boss's items do) wins over the generic one. In CoX, a gear setup gets the
tools a room needs (pickaxe, axe, tinderbox) in free slots, or over its last slots when full.

## Raid pages

`npm test` runs the encounter logic tests. `?room=tekton`, `vanguards`, `vasa`, `vespula`, `muttadiles`, `guardians`, `mystics`, `shamans`, `iceDemon`, `tightrope`, `crabs`, `thieving` or `olm` picks the room (the
sidebar lists them).

`?raid=<seed>` (or **Solo raid** in the sidebar) plays a whole solo raid: the seed lays out the floors the
way the server does (combat rooms in their cycle order, puzzles, a resource room per floor), and the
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

`?toa=<seed>` (or "Solo raid" under Tombs of Amascut) runs a whole solo raid: the four paths in a
seeded order, each puzzle then its boss, then the Wardens. Every path you finish raises the path
level of the ones left (`src/toa/raid.ts`, the server's Nexus rule, including Walk the Path), and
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
what he deals, and his strength rises and defence falls as he loses hitpoints. Swinging axes come every
13 ticks (8 when he's enraged, and always in awakened), 1 to 4 of them by hitpoints, and leave a bleed
that ticks faster while you run. He dashes into a free corner and leaves spike lines (in place when you
stand against the barrier). Below 570 of 700 his heads gaze: pray the right style or lose 10 prayer
and protection for 3 ticks (awakened sends two, one of each). He then also strangles: click the spores
inside the window (5 ticks, 3 awakened) or take 25 (40). At a third of his hitpoints he enrages. The
strangle screen is the game's own `vardorvis_qte` interface, drawn from its cache models and animations.
Logic: `src/bosses/vardorvis/vardorvis.ts` (engine-neutral, `test/vardorvis.test.ts`).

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

## Guessed numbers

Where the wiki gives no number the sim uses the server's guess (see `docs/quirks.md` in the repo root):

- Tightrope: protection prayer makes half the deathly guardians' shots miss and halves the rest; the deathly mage's spell graphic (water blast).
- Path of Scabaras: puzzle rules, rock damage and scarab top-ups (one a side every 10 ticks) come from the server port; the stepping stone between the second rooms is not in the rev 236 map, so the sim places it where the server expects it.
- Path of Het: the four mirror and barrier drafts, beam timing (first shot 10 ticks in, then every 9), orb waves (2 every 7 ticks) and seal damage come from the server port; the wiki only gives the solo seal hitpoints.
- Kephri: server numbers for timings the wiki doesn't give (autos every 6 ticks, 3 autos before the
  first special and 4-5 after, dung 5 ticks after the warning, eggs land in 4 and burst after 15,
  stuns of 54 and 51 ticks, soldier heals 5-7% every 5 ticks, arcane swarm 27 ticks after charging,
  max 65). The spitting scarab reaches 8 tiles (wiki strategy page; the server says 10). The dung
  strike's 2-second stun is a 3-tick freeze. Her 35% fire weakness isn't modelled (the engine has
  no elemental weakness). The rev 236 cache lacks the 30-cycle fireball shadow, so path 6 shows the
  60-cycle one.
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
- Zebak: timings, boulder and jug placement and wave gaps from the server port. Wiki over server:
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
  5.3% of max hp). Enraged lightning picks random free tiles (the server takes the first ones).
- ToA supplies: the spirit's offer shows at the start of the room instead of in the Nexus; supplies go
  into the bag with a "Store" option instead of using them on the bag; silk dressing heals up to 5
  over max hitpoints (server cap); ambrosia cures poison (venom isn't modelled in the sim).
- Jewelled crabs: four crabs solo, bite max 5, the orb takes 10-20% of current hitpoints.
- Thieving: chests relock 8 ticks after opening, the scavenger eats a grub every 2 ticks and, after a minute unfed, loses a grub's worth every 10 ticks.
- Ice demon: max hit 30.
- Skeletal Mystics: punch max 20, spells max 25.
- Akkha: special attack after six autos (wiki: "every 7 attacks"; the server waits seven), five with
  Stay Vigilant; his shadows' 70 hitpoints scale with raid level like every ToA npc (the server
  leaves them at 70).
- Vardorvis: the wiki over the server where they differ: head gazes do no damage, only drain 10 prayer
  and stop protection for 3 ticks (server: up to 24); the strangle does a flat 25 (awakened 40) if a
  spore survives (server: 25 + 8 a spore, at most 40); he keeps attacking during the strangle; a dash
  puts off his next slash by 5 ticks plus the dash count; standing against the barrier makes him dash in
  place; the bleed hits every tick you run. From the server where the wiki gives no number: one more axe
  1 time in 4, axes 15 ticks after the first hit then every 13 (8), the head and strangle gap
  (7-12 ticks, strangle 25 ticks apart at a 1 in 3 roll). Guesses: enraged heads every 5-8 ticks; the
  awakened fight scales the 570 head threshold and the dash-count thresholds with his hitpoints.
- Phantom Muspah: wiki over server: the starting form is random and sets which special comes first
  (ranged: clouds; melee: homing spikes); homing spikes are existing spikes (never ones beside you or
  under it), move orthogonally and stop at idle spikes; players walk through spikes (Mod Arcane), spikes
  under the Muspah block the shockwave; the shockwave lands 3 ticks after it arrives home and the shield
  2 later (server: 11 ticks); the shield skip. From the server where the wiki gives no number: its 5 to 1
  ranged to magic mix, 2-4 extra spikes a swap, cloud hops and their 3-6 tick drift (the real cloud
  pattern isn't documented, so there's no fixed safe tile), cloud hits up to 20. Guesses: a magic orb
  you pray against after the 3rd tick does half damage; the shockwave corrupts twice as hard as the
  orb (6, 12, 18); in the shield phase a spike comes under you every 4th attack; after the shield 3-5
  spikes grow next to existing ones every 4 attacks, and 6-8 when the shield breaks. Freeze resistance
  33% (wiki) is modelled.
- Corrupted Hunllef: from the server where the wiki gives no number: the floor patterns and their
  warning/burn ticks by stage, the first pattern at tick 7, tornadoes 8-11 attacks apart and 3 ticks
  after the summon, lasting 20 ticks, the magic to prayer-disable mix (3 to 1) and its 20-tick
  cooldown, normal-mode unprayed hits (51/41/34/26; wiki "50+"). Wiki over server: tornadoes in full T1
  armour (Corrupted) do 15-25 (server 14-25) and hit every tick you share their tile (server: every
  other). Guesses: its first attack 5 ticks in; protection counts when it attacks rather than when the
  hit lands; a tornado stands still the tick it appears; a trample does its unprayed max at most and
  ignores accuracy; the staff ignores Augury's damage boost (wiki: 40 with it).
