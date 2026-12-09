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
bonesack (a bonesack stands in). The wiki's ranged setups cast Crumble Undead from the spellbook with a
rune pouch: the magic tab shows Crumble Undead in its standard-spellbook slot, lit when a rune pouch is
carried (click it, then the spawn); the rest of the book isn't drawn. Without a shield, pray Protect
from Magic (the sidebar says so). Items the sim adds for these: rune crossbow (wiki stats, enchanted
bolt effects), Bowfa and blowpipe (salve bonus, cache arrow and dart), elite void's ranged effect on
crossbows (+10% accuracy, +12.5% damage), anti-dragon shield, fire cape, dragon boots, ranging potion,
extended anti-venom+, Guthix rest, every dose of the antifire and anti-venom potions. Justiciar's set
effect also cuts scripted npc hits (FxBridge.npcHit). Specials of switch weapons (Zaryte crossbow,
Bandos godsword, Voidwaker) are not modelled. The sidebar counts each kill: hits landed in clean
acid phases (12 is The Walk), acid tiles stepped on, fireballs and firebombs dodged, spawn kill
times and damage taken by source. `&seed=` fixes the attack rolls, `&poke=1` starts him awake.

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
- Vorkath (not on the lab server, so wiki numbers where they exist and the sim's own choices where
  they don't): standard attack odds (ranged 4, magic 3, one each for dragonfire, venom, prayer
  breath and firebomb; beside him half his ranged attacks become melee); his first special is a coin flip; firebomb
  flight 3 ticks, half damage one tile off; acid: pools land 2 ticks after the spit, rapid fire
  starts 5 ticks in, one shot a tick landing the next tick, phase over after 30 ticks, attacks
  resume 5 ticks later; spawn: thrown 2 ticks after the ice breath, 3-tick flight, hatches a tick
  later, walks a tile a tick (diagonals first), explodes once beside you for floor(60 x hp / 38),
  and he attacks 2 ticks after it is gone. Waking and dying take 7 ticks. Enchanted bolts proc
  with the Kandarin hard diary done (ruby 6.6%, diamond 11%). Explorer's ring, the wiki's bottom
  ring, has no combat stats, so the budget ranged kits leave the ring slot empty.
