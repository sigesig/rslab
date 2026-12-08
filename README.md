# RS Lab raid practice sims

Browser practice trainers for solo Chambers of Xeric and solo Tombs of Amascut, in the style of
the Inferno/Colosseum trainers. Local, educational use only. All game assets are property of
Jagex and are extracted from an OSRS cache at build time; none are committed.

## How it is built

- Engine: [OldSchoolSDK](https://github.com/OldSchoolSDK/osrs-sdk) (GPL-3), pinned in
  `scripts/setup-deps.sh` and patched by `patches/osrs-sdk-cox.patch`: animated locs (Olm is
  made of them), single-room scenes cut from a cache region (`rooms` assets: one plane and tile
  rectangle, optionally showing some locs as others, e.g. planted roots), static map collision
  with walls in pathing, NPC steps and line of sight, and left-click options on NPCs that can't
  be attacked (feeding a grub, picking a blossom).
  This directory is GPL-3 for that reason (`LICENSE`).
- Encounter logic is engine-neutral TypeScript ported from the lab's OpenRune content
  (`src/cox/olm`, `src/cox/rooms`), checked against the OSRS wiki and unit tested with `node --test`.
- Room floors (`src/cox/data/rooms.ts`) and their collision (`scripts/gen-collision.mjs`, from
  tile settings and loc footprints/walls in the cache) come straight from the cache.
- `src/cox/sdk` runs that logic inside the engine: units, projectiles, graphics, hits, prayers.
- Item icons (`scripts/gen-item-icons.mjs`, run by `npm run assets`) are rendered from each
  item's inventory model the way the game client draws its 36x32 sprites.
- Gameval names (`npc.olm_head`, `seq.olm_head_idle_front`, ...) are the same names the server
  uses; `scripts/gen-gamevals.mjs` resolves them to cache ids.

## Run

```sh
cd sim
npm run setup     # fetches + builds the pinned engine and cache reader (once)
npm run assets    # downloads the OSRS cache from OpenRS2 and extracts models/scenes (once)
npm run gen       # gameval ids + room collision (after changing names or rooms)
npm start         # http://127.0.0.1:8000
```

`npm test` runs the encounter logic tests. `?room=tekton`, `vanguards`, `vasa`, `vespula`, `muttadiles`, `guardians`, `mystics`, `shamans`, `iceDemon`, `tightrope`, `crabs`, `thieving` or `olm` picks the room (the
sidebar lists them).

`?raid=<seed>` (or **Solo raid** in the sidebar) plays a whole solo raid: the seed lays out the floors the
way the server does (combat rooms in their cycle order, puzzles, a resource room per floor), and the
rooms follow one another with the raider's hitpoints, stats, doses and items carried over and one
clock running. Resource and scavenger rooms are listed but skipped: the raid loadout stands in for prep. `?debug` marks the Olm arena corners.

## Guessed numbers

Where the wiki gives no number the sim uses the server's guess (see `docs/quirks.md` in the repo root):

- Tightrope: protection prayer makes half the deathly guardians' shots miss and halves the rest; the deathly mage's spell graphic (water blast).
- Jewelled crabs: four crabs solo, bite max 5, the orb takes 10-20% of current hitpoints.
- Thieving: chests relock 8 ticks after opening, the scavenger eats a grub every 2 ticks and, after a minute unfed, loses a grub's worth every 10 ticks.
- Ice demon: max hit 30.
- Skeletal Mystics: punch max 20, spells max 25.
