import { Collision, DelayedAction, GraphicsObject, Manticore, Mob, Player, Projectile, Random, TileMarker, Unit, Viewport } from "osrs-sdk";
import type { Loadout, Location } from "osrs-sdk";

import { chat } from "../../app/chat";
import { COLOSSEUM_ASSETS } from "./assets";
import { colosseumLoadout } from "./ColosseumLoadout";
import { ColosseumPlayer } from "./ColosseumPlayer";
import { ColosseumRegion, SOL_PLAYER_START } from "./ColosseumRegion";
import { dropIncomingHits } from "../../boss-kit/win";
import { LaserOrb } from "./entities/LaserOrb";
import { MoltenSand } from "./entities/MoltenSand";
import { SolGroundSlam } from "./entities/SolGroundSlam";
import { SolSandPool } from "./entities/SolSandPool";
import { SolarFlareOrb } from "./entities/SolarFlareOrb";
import { SolarFlareTile } from "./entities/SolarFlareTile";
import type { ColosseumHost } from "./host";
import { MODIFIERS, ModifierLevels, frailtyHitpoints, level, reentryTiles, volatilitySide } from "./modifiers";
import { BeeSwarm, BEE_RESPAWN_TICKS } from "./mobs/BeeSwarm";
import { ColosseumManticore } from "./mobs/ColosseumManticore";
import {
  FremennikWarbandArcher,
  FremennikWarbandBerserker,
  FremennikWarbandSeer,
  JavelinColossus,
  JaguarWarrior,
  LineOfSightPillar1x1,
  LineOfSightPillar3x3,
  Minotaur,
  MinotaurAnimations,
  SerpentShaman,
  ShockwaveColossus,
  SolHeredit,
} from "./mobs";
import { HealingTotem } from "./mobs/HealingTotem";
import { withWaveSpawnPathing } from "./mobs/WaveSpawnPathing";
import { ColosseumRun, FINAL_WAVE, REINFORCEMENT_TICKS, WAVES, reinforcementsOf } from "./run";

const WaveSerpentShaman = withWaveSpawnPathing(SerpentShaman);
const WaveJavelinColossus = withWaveSpawnPathing(JavelinColossus);
const WaveJaguarWarrior = withWaveSpawnPathing(JaguarWarrior);
const WaveManticore = withWaveSpawnPathing(ColosseumManticore);
const WaveMinotaur = withWaveSpawnPathing(Minotaur);
const WaveShockwaveColossus = withWaveSpawnPathing(ShockwaveColossus);

/** Perimeter blockers from osrs-colosseum's blockedTileRanges, moved into this region by (+10, +9) (upstream trainer). */
const EDGE_BLOCKER_X_BY_Y: ReadonlyArray<readonly [number, readonly number[]]> = [
  [9, [19, 20, 21, 22, 25, 26, 27, 28, 31, 32, 33, 34]],
  [10, [17, 18, 35, 36]],
  [11, [16, 37, 38]],
  [12, [15, 39]],
  [13, [13, 14, 39, 40]],
  [14, [12, 41]],
  [15, [12, 41]],
  [16, [11, 42]],
  [17, [11, 42]],
  [18, [10, 43]],
  [19, [10, 43]],
  [20, [10, 42]],
  [21, [10, 41]],
  [22, [41]],
  [23, [41]],
  [24, [10, 41]],
  [25, [10, 41]],
  [26, [10, 41]],
  [27, [10, 41]],
  [28, [41]],
  [29, [41]],
  [30, [10, 41]],
  [31, [10, 42]],
  [32, [10, 43]],
  [33, [10, 43]],
  [34, [11, 42]],
  [35, [11, 42]],
  [36, [12, 41]],
  [37, [12, 41]],
  [38, [13, 14, 39, 40]],
  [39, [14, 39]],
  [40, [15, 16, 37, 38]],
  [41, [17, 18, 35, 36]],
  [42, [19, 20, 21, 22, 25, 26, 27, 28, 31, 32, 33, 34]],
];

const OUTER_GATE_BLOCKERS = [
  { x: 23, y: 8 }, { x: 24, y: 8 },
  { x: 29, y: 8 }, { x: 30, y: 8 },
  { x: 23, y: 43 }, { x: 24, y: 43 },
  { x: 29, y: 43 }, { x: 30, y: 43 },
  { x: 9, y: 22 }, { x: 9, y: 23 },
  { x: 9, y: 28 }, { x: 9, y: 29 },
] as const;

/** South-west tiles of the four pillars (3x3). */
export const PILLARS = [
  { x: 18, y: 19 },
  { x: 33, y: 19 },
  { x: 18, y: 34 },
  { x: 33, y: 34 },
] as const;

/** The twelve wave spawns (upstream trainer, from the LOS tool). */
export const SPAWN_POINTS = [
  { x: 13, y: 28 },
  { x: 19, y: 26 },
  { x: 13, y: 23 },
  { x: 23, y: 23 },
  { x: 29, y: 23 },
  { x: 27, y: 18 },
  { x: 23, y: 29 },
  { x: 29, y: 29 },
  { x: 26, y: 33 },
  { x: 34, y: 25 },
  { x: 38, y: 23 },
  { x: 38, y: 28 },
] as const;

/** The usual wave-start tile ("B5" in the LOS tool). */
export const RUN_START = { x: 17, y: 24 };

const SOUTH_SPAWNS = [{ x: 26, y: 33 }, { x: 23, y: 29 }];
const FREM_TOP_LEFT = { x: 22, y: 21 };
const FREM_SPREAD = 7;
const REINFORCEMENT_X = 25;
const NORTH_REINFORCEMENT_Y = 12;
const SOUTH_REINFORCEMENT_Y = 41;
/** Ticks between closing the modifier choice and the wave appearing. */
const COUNTDOWN_TICKS = 5;
/** Two minutes. */
const TOTEM_RESPAWN_TICKS = 200;
/** Our guesses: the wiki gives no damage for a Volatility blast. */
export const VOLATILITY_MAX_HIT = 15;

function shuffle<T>(values: readonly T[]): T[] {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Random.get() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const chebyshev = (a: Location, b: Location) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Server processing order of the wave NPCs (upstream trainer). */
function npcOrder(mob: Mob) {
  if (mob instanceof Manticore) return 0;
  if (mob instanceof SerpentShaman) return 1;
  if (mob instanceof JavelinColossus) return 2;
  if (mob instanceof ShockwaveColossus) return 3;
  if (mob instanceof JaguarWarrior) return 4;
  if (mob instanceof Minotaur) return 5;
  return Number.MAX_SAFE_INTEGER;
}

/**
 * A whole Colosseum run: pick one of three modifiers, clear the wave, pick again, up to Sol Heredit on
 * wave 12. Every modifier works the way the wiki describes; the rules live in modifiers.ts and run.ts.
 */
export class ColosseumRunRegion extends ColosseumRegion implements ColosseumHost {
  run!: ColosseumRun;
  private countdown = 0;
  private reinforcementTicks = 0;
  private reinforcementsSpawned = false;
  private spawnCheckFrom: Location | null = null;
  private waveMobs: Mob[] = [];
  private bees: { bee: BeeSwarm | null; respawnIn: number }[] = [];
  private totems: HealingTotem[] = [];
  private totemCooldown = 0;
  private solTotemIn = -1;
  private sol: SolHeredit | null = null;
  private permanentSand: Location[] = [];

  constructor(
    loadouts: Loadout[] = [colosseumLoadout],
    readonly startWave = 1,
    readonly startLevels: ModifierLevels = {},
  ) {
    super(loadouts);
  }

  override getName() {
    return "Fortis Colosseum";
  }

  get player(): ColosseumPlayer {
    return this.players[0] as ColosseumPlayer;
  }

  /** Ticks into the current wave; the warband attack on fixed beats of it. */
  getWaveTick() {
    return this.run?.waveTicks ?? 0;
  }

  levels(): ModifierLevels {
    return this.run?.levels ?? {};
  }

  enemies(): Mob[] {
    return this.waveMobs.filter((mob) => mob.dying < 0 && mob.currentStats.hitpoint > 0);
  }

  override initialiseRegion() {
    this.run = new ColosseumRun(this.startWave, this.startLevels, () => Random.get());
    this.countdown = this.run.phase === "countdown" ? COUNTDOWN_TICKS : 0;
    this.reinforcementsSpawned = false;
    this.waveMobs = [];
    this.bees = [];
    this.totems = [];
    this.totemCooldown = 0;
    this.solTotemIn = -1;
    this.sol = null;
    this.permanentSand = [];

    const player = this.createPlayer(this.startWave === FINAL_WAVE ? { ...SOL_PLAYER_START } : { ...RUN_START });
    player.hooks = {
      levels: () => this.run.levels,
      hurt: (damage, stacks, fromEnemy) => this.hurt(damage, stacks, fromEnemy),
    };

    for (const pillar of PILLARS) this.addEntity(new LineOfSightPillar3x3(this, { ...pillar }));
    for (const [y, xs] of EDGE_BLOCKER_X_BY_Y) for (const x of xs) this.addEntity(new LineOfSightPillar1x1(this, { x, y }));
    for (const location of OUTER_GATE_BLOCKERS) this.addEntity(new LineOfSightPillar1x1(this, { ...location }));
    this.addEntity(new TileMarker(this, { ...RUN_START }, "#00FF00", 1, false));
    this.addScene();
    this.applyModifiers();
    return { player };
  }

  override reset(startWorld = true) {
    const reset = super.reset(false);
    this.world.getReadyTimer = 0;
    Viewport.viewport.rotateEast();
    if (startWorld) this.world.startTicking();
    return reset;
  }

  override solarFlareLevel() {
    return level(this.levels(), "solarflare");
  }

  override solarFlarePaths() {
    if (this.sol) return super.solarFlarePaths();
    // Each flare loops the ring of tiles round one pillar.
    return PILLARS.map((pillar, index) => ({ location: { x: pillar.x - 1, y: pillar.y - 3 }, startAtIndex: index }));
  }

  /** The player takes offer [index]; the wave comes in five ticks. */
  pick(index: number) {
    const chosen = this.run.pick(index);
    if (!chosen) return;
    const def = MODIFIERS[chosen.key];
    chat.push(`${def.name}${def.maxLevel > 1 ? ` (${["I", "II", "III"][chosen.level - 1]})` : ""}: ${def.levels[chosen.level - 1]}`, "ff981f");
    this.applyModifiers();
    this.countdown = COUNTDOWN_TICKS;
  }

  /** Modifiers that change the arena or the player at once. */
  private applyModifiers() {
    const player = this.player;
    if (!player) return;
    const frailty = level(this.levels(), "frailty");
    player.stats.hitpoint = frailtyHitpoints(99, frailty);
    player.currentStats.hitpoint = Math.min(player.currentStats.hitpoint, player.stats.hitpoint);
    this.despawnSolarFlares();
    this.updateSolarFlares();
    this.updateSolarFlareTiles();
  }

  private hurt(damage: number, stacks: number, fromEnemy: boolean) {
    const { prayerDrain, doomed } = this.run.hurt(damage, stacks);
    const player = this.player;
    if (fromEnemy && prayerDrain > 0) player.currentStats.prayer = Math.max(0, (player.currentStats.prayer ?? 0) - prayerDrain);
    if (doomed && player.dying < 0 && player.currentStats.hitpoint > 0) {
      chat.push(`Doom takes you at ${this.run.doom} stacks.`, "ff0000");
      player.currentStats.hitpoint = 0;
    }
  }

  override postTick() {
    const player = this.player;
    if (!player) return;
    if (level(this.levels(), "frailty") > 0 && player.currentStats.hitpoint > player.stats.hitpoint) {
      player.currentStats.hitpoint = player.stats.hitpoint;
    }
    if (player.dying >= 0 && this.run.phase !== "lost" && this.run.phase !== "won") this.run.lose();

    switch (this.run.phase) {
      case "choosing":
        if (this.run.wave > this.startWave) player.freeze(2);
        return;
      case "countdown":
        if (--this.countdown === 1) this.spawnCheckFrom = { ...player.location };
        if (this.countdown <= 0) this.startWave_();
        return;
      case "active":
        this.run.tick();
        this.activeTick();
        return;
      default:
        return;
    }
  }

  private activeTick() {
    const cleared = this.waveMobs.length > 0 && this.enemies().length === 0;
    if (!this.run.isSol && !this.reinforcementsSpawned && --this.reinforcementTicks <= 0) {
      this.reinforcementsSpawned = true;
      // Reinforcements due on the tick the wave clears are killed off at once.
      if (!cleared) this.spawnReinforcements();
    }
    this.tickBees();
    this.tickTotems();
    if (cleared) this.waveCleared();
  }

  private waveCleared() {
    const wave = this.run.wave;
    const ticks = this.run.waveTicks;
    this.run.cleared();
    for (const bee of this.bees) if (bee.bee) this.removeMob(bee.bee);
    this.bees = [];
    for (const totem of this.totems) this.removeMob(totem);
    this.totems = [];
    this.totemCooldown = 0;
    this.waveMobs = [];
    for (const entity of [...this.entities]) {
      if (entity instanceof MoltenSand && !entity.permanent) {
        entity.dying = 0;
        this.removeEntity(entity);
      }
    }
    if (this.player.poison.venom) this.player.poison.cure();
    if (this.run.phase === "won") this.clearSolHazards();
    const seconds = (ticks * 0.6).toFixed(1);
    if (this.run.phase === "won") chat.push(`Sol Heredit is defeated! Wave ${wave} took ${seconds}s. Run complete.`, "00ff00");
    else chat.push(`Wave ${wave} complete in ${seconds}s. Pick a modifier for wave ${this.run.wave}.`, "00ff00");
  }

  /** Sol is dead: his pools, slams, laser orbs and the flares go with him, and nothing still flying lands. */
  private clearSolHazards() {
    for (const entity of [...this.entities]) {
      if (entity instanceof SolSandPool || entity instanceof SolGroundSlam || entity instanceof LaserOrb || entity instanceof SolarFlareOrb || entity instanceof SolarFlareTile) {
        entity.dying = 0;
        this.removeEntity(entity);
      }
    }
    dropIncomingHits(this.player);
  }

  private startWave_() {
    this.run.start();
    const player = this.player;
    if (this.run.isSol) {
      this.enterSolArena(player);
    } else {
      this.spawnWave(player);
    }
    for (let i = 0; i < level(this.levels(), "bees"); i++) this.bees.push({ bee: null, respawnIn: 0 });
    this.spawnCheckFrom = null;
  }

  private enterSolArena(player: Player) {
    const inside = (l: Location) => l.x >= 20 && l.x <= 33 && l.y >= 19 && l.y <= 32;
    if (!inside(player.location)) player.setLocation({ ...SOL_PLAYER_START });
    this.sol = this.spawnSolArena(player);
    this.waveMobs = [this.sol];
    this.despawnSolarFlares();
    this.updateSolarFlares();
    this.updateSolarFlareTiles();
  }

  private spawnWave(player: Player) {
    const composition = WAVES[this.run.wave];
    const options = { cooldown: 3 };
    const mobs: Mob[] = [
      ...Array.from({ length: composition.shaman }, () => new WaveSerpentShaman(this, { x: 0, y: 0 }, options)),
      ...Array.from({ length: composition.javelin }, () => new WaveJavelinColossus(this, { x: 0, y: 0 }, options)),
      ...Array.from({ length: composition.manticore }, () => new WaveManticore(this, { x: 0, y: 0 }, options)),
      ...Array.from({ length: composition.shockwave }, () => new WaveShockwaveColossus(this, { x: 0, y: 0 }, options)),
    ];
    const from = this.spawnCheckFrom ?? player.location;
    const spawns = shuffle(SPAWN_POINTS.filter((spawn) => chebyshev(spawn, from) > 4));
    const placed = shuffle(mobs);
    if (spawns.length < placed.length) throw new Error("Not enough Colosseum spawn points for this wave");
    placed.forEach((mob, index) => mob.setLocation({ ...spawns[index] }));

    if (level(this.levels(), "dynamicDuo") > 0) {
      for (const shocker of placed.filter((mob) => mob instanceof ShockwaveColossus)) {
        const partner = new WaveShockwaveColossus(this, { x: 0, y: 0 }, options);
        partner.setLocation(this.freeTileNear(shocker.location, 3, [...placed]) ?? { ...shocker.location });
        placed.push(partner);
      }
    }

    placed.sort((a, b) => npcOrder(a) - npcOrder(b));
    const warband = this.spawnWarband(player);
    for (const mob of placed) {
      mob.setAggro(player);
      this.addMob(mob);
    }
    this.waveMobs = [...warband, ...placed];
    this.reinforcementTicks = REINFORCEMENT_TICKS;
    this.reinforcementsSpawned = false;
  }

  /** The warband: archer anywhere in a 7x7 square, seer two east, berserker one north-east; Quartet adds one south. */
  private spawnWarband(player: Player): Mob[] {
    const archerAt = {
      x: FREM_TOP_LEFT.x + Math.floor(Random.get() * FREM_SPREAD),
      y: FREM_TOP_LEFT.y + Math.floor(Random.get() * FREM_SPREAD),
    };
    const berserker = new FremennikWarbandBerserker(this, { x: archerAt.x + 1, y: archerAt.y - 1 }, { cooldown: 3 });
    const archer = new FremennikWarbandArcher(this, { ...archerAt }, { cooldown: 5 });
    const seer = new FremennikWarbandSeer(this, { x: archerAt.x + 2, y: archerAt.y }, { cooldown: 4 });
    const warband: Mob[] = [berserker, archer, seer];
    if (level(this.levels(), "quartet") > 0) {
      const south = { x: archerAt.x + 1, y: archerAt.y + 1 };
      const kinds = [
        () => new FremennikWarbandBerserker(this, south, { cooldown: 3 }),
        () => new FremennikWarbandArcher(this, south, { cooldown: 5 }),
        () => new FremennikWarbandSeer(this, south, { cooldown: 4 }),
      ];
      warband.push(kinds[Math.floor(Random.get() * kinds.length)]());
    }
    for (const mob of warband) {
      mob.setAggro(player);
      this.addMob(mob);
    }
    return warband;
  }

  private spawnReinforcements() {
    const player = this.player;
    const kinds = shuffle(reinforcementsOf(this.run.wave));
    const options = { cooldown: 3 };
    const mobs = kinds.map((kind) => {
      if (kind === "jaguar") return new WaveJaguarWarrior(this, { x: 0, y: 0 }, options);
      if (kind === "minotaur") return new WaveMinotaur(this, { x: 0, y: 0 }, options);
      return new WaveSerpentShaman(this, { x: 0, y: 0 }, options);
    });
    const y = player.location.y <= 27 ? NORTH_REINFORCEMENT_Y : SOUTH_REINFORCEMENT_Y;
    let x = REINFORCEMENT_X;
    for (const mob of mobs) {
      mob.setLocation({ x, y });
      x += mob.size;
    }
    mobs.sort((a, b) => npcOrder(a) - npcOrder(b));
    for (const mob of mobs) {
      mob.setAggro(player);
      this.addMob(mob);
      if (mob instanceof Minotaur) mob.playAnimation(MinotaurAnimations.Spawn);
    }
    this.waveMobs.push(...mobs);
  }

  /** A free tile for a [size] mob within [reach] of [near], clear of [others]. */
  private freeTileNear(near: Location, reach: number, others: Mob[], size = 3): Location | null {
    const candidates: Location[] = [];
    for (let dx = -reach; dx <= reach; dx++)
      for (let dy = -reach; dy <= reach; dy++) {
        const at = { x: near.x + dx, y: near.y + dy };
        if (dx === 0 && dy === 0) continue;
        if (this.isMapBlocked(at.x, at.y, size) || Collision.collidesWithAnyEntities(this, at.x, at.y, size)) continue;
        if (others.some((mob) => Collision.collisionMath(at.x, at.y, size, mob.location.x, mob.location.y, mob.size))) continue;
        candidates.push(at);
      }
    return candidates.length ? candidates[Math.floor(Random.get() * candidates.length)] : null;
  }

  /** A random open tile of the arena floor, away from the player. */
  private randomArenaTile(size: number): Location | null {
    const inner = this.sol ? { x0: 20, x1: 33, y0: 19, y1: 32 } : { x0: 12, x1: 40, y0: 12, y1: 40 };
    for (let tries = 0; tries < 200; tries++) {
      const at = { x: inner.x0 + Math.floor(Random.get() * (inner.x1 - inner.x0 + 1)), y: inner.y0 + Math.floor(Random.get() * (inner.y1 - inner.y0 + 1)) };
      if (this.isMapBlocked(at.x, at.y, size) || Collision.collidesWithAnyEntities(this, at.x, at.y, size)) continue;
      if (chebyshev(at, this.player.location) < 4) continue;
      return at;
    }
    return null;
  }

  private tickBees() {
    for (const slot of this.bees) {
      if (slot.bee && slot.bee.dying >= 0) {
        this.removeMob(slot.bee);
        slot.bee = null;
        slot.respawnIn = BEE_RESPAWN_TICKS;
      }
      if (slot.bee || --slot.respawnIn > 0) continue;
      const at = this.randomArenaTile(2);
      if (!at) continue;
      const bee = new BeeSwarm(this, at, { aggro: this.player });
      bee.setAggro(this.player);
      this.addMob(bee);
      slot.bee = bee;
      this.addEntity(new GraphicsObject(this, { ...at }, COLOSSEUM_ASSETS.spotAnims.beeJarImpact.id, {}));
    }
  }

  private tickTotems() {
    if (level(this.levels(), "totemic") <= 0) return;
    for (const totem of [...this.totems]) {
      const target = totem.target;
      if (totem.dying >= 0 || !target || target.dying >= 0 || target.currentStats.hitpoint <= 0) {
        this.totems.splice(this.totems.indexOf(totem), 1);
        if (totem.dying < 0) this.removeMob(totem);
        this.totemCooldown = TOTEM_RESPAWN_TICKS;
      }
    }
    this.totemCooldown--;
    if (this.solTotemIn > 0 && --this.solTotemIn === 0 && this.sol && this.sol.dying < 0) {
      this.raiseTotem(this.sol);
      this.solTotemIn = TOTEM_RESPAWN_TICKS;
    }
    if (this.totems.length > 0 || this.totemCooldown > 0) return;
    const wounded = this.enemies().find((mob) => mob.currentStats.hitpoint <= mob.stats.hitpoint / 2);
    if (!wounded) return;
    this.raiseTotem(wounded);
    if (wounded === this.sol && this.solTotemIn < 0) this.solTotemIn = TOTEM_RESPAWN_TICKS;
  }

  /** A totem to [target]'s south-west if there is room, else somewhere near it. */
  private raiseTotem(target: Mob) {
    const southWest = { x: target.location.x - 1, y: target.location.y + 1 };
    const open = (l: Location) => !this.isMapBlocked(l.x, l.y, 1) && !Collision.collidesWithAnyEntities(this, l.x, l.y, 1) && !Collision.collidesWithAnyMobs(this, l.x, l.y, 1);
    const at = open(southWest) ? southWest : this.freeTileNear(target.location, target.size + 1, this.enemies(), 1);
    if (!at) return;
    const totem = new HealingTotem(this, at, {});
    totem.target = target;
    this.addMob(totem);
    this.totems.push(totem);
  }

  javelinLanded(tile: Location) {
    const reentry = level(this.levels(), "reentry");
    if (reentry <= 0) return;
    const sandAt = (x: number, y: number) => this.entities.some((e) => e instanceof MoltenSand && e.location.x === x && e.location.y === y);
    const blocked = (x: number, y: number) => this.isMapBlocked(x, y, 1) || Collision.collidesWithAnyEntities(this, x, y, 1) || sandAt(x, y);
    const fallback = () => this.freeTileNear(tile, 2, [], 1);
    for (const at of reentryTiles(reentry, tile, blocked, fallback)) this.dropSand(at);
  }

  private dropSand(at: Location) {
    const permanent = this.run.sandPermanent;
    this.addEntity(new MoltenSand(this, { ...at }, permanent));
    if (permanent) this.permanentSand.push({ ...at });
  }

  override onUnitDeath(unit: Unit) {
    super.onUnitDeath(unit);
    const volatility = level(this.levels(), "volatility");
    if (volatility <= 0 || !(unit instanceof Mob) || unit instanceof BeeSwarm || unit instanceof HealingTotem) return;
    if (!this.waveMobs.includes(unit)) return;
    const side = volatilitySide(unit.size, volatility);
    const offset = Math.floor((side - unit.size) / 2);
    const area = { x: unit.location.x - offset, y: unit.location.y + offset, side };
    const centre = { x: unit.location.x + Math.floor(unit.size / 2), y: unit.location.y - Math.floor(unit.size / 2) };
    DelayedAction.registerDelayedAction(
      new DelayedAction(() => {
        this.addEntity(new GraphicsObject(this, { ...centre }, COLOSSEUM_ASSETS.spotAnims.volatilityExplosion.id, {}));
        const player = this.player;
        if (player.dying < 0 && Collision.collisionMath(area.x, area.y, area.side, player.location.x, player.location.y, 1)) {
          const damage = Math.floor(Random.get() * (VOLATILITY_MAX_HIT + 1));
          player.addProjectile(new Projectile(null, damage, unit, player, "typeless", { setDelay: 0 }));
        }
        if (volatility >= 3 && !this.isMapBlocked(centre.x, centre.y, 1)) this.dropSand(centre);
      }, Math.max(1, unit.deathAnimationLength)),
    );
  }
}
