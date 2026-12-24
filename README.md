# RS Lab boss practice

Practice OSRS boss fights in your browser, tick for tick, with real game models and wiki-checked mechanics.

**Play:** https://rs-lab-bosses.sigesig1.workers.dev

[![The Boss Log homescreen](docs/homescreen.jpg)](https://rs-lab-bosses.sigesig1.workers.dev)

## What's in it

- Raids: solo Chambers of Xeric and solo Tombs of Amascut (with invocations)
- Bosses: Vorkath, Zulrah, Alchemical Hydra, Corrupted Hunllef (with Gauntlet prep), Vardorvis, Phantom Muspah,
  the Leviathan, the Whisperer, Duke Sucellus, Araxxor, the Hueycoatl, Tormented Demons, Yama
- Classics: Fight Caves, Barrows, the Inferno and Fortis Colosseum
- Gear setups by budget and a loadout builder with DPS, practice modes (slow motion, invincible, start at a phase),
  drills that repeat one mechanic with a score, share links, replays and personal bests, tick and prayer overlays, community tile packs, game sounds

## Run it yourself

```sh
npm run setup     # fetch and build the pinned engine and cache reader (once)
npm run assets    # download the OSRS cache from OpenRS2 and extract models, sprites and sounds (once)
npm start         # http://127.0.0.1:8000
```

`npm run build` makes a production build in `dist/`. See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for how it
works and how to add a boss, and [docs/CHECKS.md](docs/CHECKS.md) for `npm run check`, which plays every sim in a
headless browser and reports what is broken.

## Credits

- [OldSchoolSDK](https://github.com/OldSchoolSDK/osrs-sdk) (GPL-3): the engine, patched by `patches/`.
- The OldSchoolSDK Inferno trainer and Supalosa's Fortis Colosseum trainer (both GPL-3), in
  `src/bosses/inferno/` and `src/bosses/colosseum/`.
- [osrscachereader](https://github.com/Supalosa/osrscachereader) (BSD-2) reads the game cache at build time.
- [Scim.GG](https://github.com/scimgg/scimgg) (MIT): the idea and timing of the xp drops and the DPS panel (no code
  copied).
- The [OSRS Wiki](https://oldschool.runescape.wiki) for mechanics, numbers and the tile marker packs.
- [Scim.GG](https://github.com/scimgg/scimgg) (MIT, Copyright (c) 2026 Scim.GG contributors): Zulrah, Sol Heredit,
  Duke Sucellus, Vardorvis, Great Olm, Inferno, TzKal-Zuk, Fortis Colosseum and Wardens timings measured in its packet captures (its `docs/encounters/*-facts-spec.md`).

All game assets are property of Jagex. They are read from the game cache at build time and none are committed here.

## License

GPL-3, see [LICENSE](LICENSE).
