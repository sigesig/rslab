import { Collision, DelayedAction, GraphicsObject, Manticore, Mob, Player, Projectile, Random, TileMarker, Unit, Viewport } from "osrs-sdk";
import type { Loadout, Location, Location3, ProjectileOptions } from "osrs-sdk";

import { chat } from "../../app/chat";
import { COLOSSEUM_ASSETS } from "./assets";
import { colosseumLoadout } from "./ColosseumLoadout";
import { playColosseumSound } from "./audio";
import { ColosseumPlayer, NO_DRAIN } from "./ColosseumPlayer";
import { ColosseumRegion, SOL_PLAYER_START } from "./ColosseumRegion";
import { dropIncomingHits } from "../../boss-kit/win";
import { LaserOrb } from "./entities/LaserOrb";
import { MoltenSand, SAND_TICKS } from "./entities/MoltenSand";
import { SolGroundSlam } from "./entities/SolGroundSlam";
import { WallMan } from "./entities/WallMan";
import { SolSandPool } from "./entities/SolSandPool";
import { SolarFlareOrb } from "./entities/SolarFlareOrb";
import { SolarFlareTile } from "./entities/SolarFlareTile";
import type { ColosseumHost } from "./host";
import { MODIFIERS, ModifierLevels, frailtyHitpoints, level, nextReentryTile, volatilitySide } from "./modifiers";
import { BeeAnimations, BeeSwarm, BEE_RESPAWN_TICKS, BEE_SPAWNS } from "./mobs/BeeSwarm";
import { ColosseumManticore } from "./mobs/ColosseumManticore";
import { ClientFlight } from "../../boss-kit/clientFlight";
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
/** Reinforcements walk in on one of three columns of the nearer gate, two of them on different ones. */
const REINFORCEMENT_COLUMNS = [25, 26, 27];
const NORTH_GATE = { x: 26, y: 12 };
const SOUTH_GATE = { x: 26, y: 40 };
/** Ticks from the last body leaving to the next offer. */
const OFFER_TICKS = 3;
/** Ticks between closing the modifier choice and the wave appearing. */
const COUNTDOWN_TICKS = 5;
/** Two minutes. */
const TOTEM_RESPAWN_TICKS = 200;
/** Every recorded Volatility blast hit within this at every level (Scim.GG, MIT); the wiki gives no numbers. */
export const VOLATILITY_MIN_HIT = 16;
export const VOLATILITY_MAX_HIT = 24;
/** The blast's fires go off outward from its centre, this many client cycles a tile. */
const VOLATILITY_RIPPLE_CYCLES = 2;
/** Bee jars are thrown this long after the wave starts (Sol: after he lands), and break open this much later. */
const SOL_JAR_TICK = 3;
const JAR_FLIGHT_TICKS = 5;
const JAR_FLIGHT_CYCLES = 120;
const JAR_BREAK_CYCLES = 123;
const JAR_BREAK_AFTER_CYCLES = 143;
const JAR_THROW_TILES = 5;
const JAR_HEIGHT = 400 / 128;
const JAR_ANGLE = 20;
/** Each flare's corner of its loop as a wave starts, by pillar. */
const WAVE_FLARE_CORNERS = [2, 3, 1, 0];
const DOOM_STING_HEIGHT = 60 / 128;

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
  /** Ticks until the next offer once a wave's last body is gone; -1 while it is still fought. */
  private offerIn = -1;
  private lastBurn = 0;
  private bees: { bee: BeeSwarm | null; at: Location; respawnIn: number }[] = [];
  private totems: HealingTotem[] = [];
  /** Fighters that have had their totem. */
  private totemOwners = new Set<Mob>();
  private solTotemIn = -1;
  private sol: SolHeredit | null = null;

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

  /** The tick of the wave now being played, for its monsters; the warband attack on fixed beats of it. */
  getWaveTick() {
    return (this.run?.waveTicks ?? 0) + 1;
  }

  sandBurns() {
    if (this.run.phase !== "active" || this.offerIn >= 0) return false;
    if (this.getWaveTick() - this.lastBurn < SAND_TICKS) return false;
    this.lastBurn = this.getWaveTick();
    return true;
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
    this.offerIn = -1;
    this.lastBurn = 0;
    this.bees = [];
    this.totems = [];
    this.totemOwners.clear();
    this.solTotemIn = -1;
    this.sol = null;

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

  /** The flares come with the wave and leave with it. */
  override solarFlareLevel() {
    return this.run?.phase === "active" && this.offerIn < 0 ? level(this.levels(), "solarflare") : 0;
  }

  protected override solarFlareFirstStep() {
    return this.sol ? super.solarFlareFirstStep() : 1;
  }

  override solarFlarePaths() {
    if (this.sol) return super.solarFlarePaths();
    // Each flare loops the ring of tiles round one pillar.
    return PILLARS.map((pillar, index) => ({ location: { x: pillar.x - 1, y: pillar.y - 3 }, startAtIndex: WAVE_FLARE_CORNERS[index] }));
  }

  /** The player takes offer [index]; the wave comes in five ticks. */
  pick(index: number) {
    const chosen = this.run.pick(index);
    if (!chosen) return;
    const def = MODIFIERS[chosen.key];
    chat.push(`${def.name}${def.maxLevel > 1 ? ` (${["I", "II", "III"][chosen.level - 1]})` : ""}: ${def.levels[chosen.level - 1]}`, "ff981f");
    this.countdown = COUNTDOWN_TICKS;
  }

  /** Modifiers that change the arena or the player as a wave starts. */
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
    if (damage > 0 && level(this.levels(), "doom") > 0) {
      player.addSpotAnim({ id: COLOSSEUM_ASSETS.spotAnims.doomSting.id, channel: "doom", height: DOOM_STING_HEIGHT, delay: 1 });
      playColosseumSound("doom");
    }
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
        return;
      case "countdown":
        if (--this.countdown === 1) this.spawnCheckFrom = { ...player.location };
        if (this.countdown <= 0) this.startWave_();
        return;
      case "active":
        if (this.offerIn >= 0) {
          if (--this.offerIn <= 0) this.offerNext();
          return;
        }
        this.run.tick();
        this.activeTick();
        return;
      default:
        return;
    }
  }

  private activeTick() {
    // A wave is over once the last body has left the floor; Sol's fight ends with his last hitpoint.
    const cleared = this.waveMobs.length > 0 && (this.run.isSol ? this.enemies().length === 0 : this.waveMobs.every((mob) => mob.dying === 0));
    if (!this.run.isSol && !this.reinforcementsSpawned && --this.reinforcementTicks <= 0) {
      this.reinforcementsSpawned = true;
      // Reinforcements due on the tick the wave clears are killed off at once.
      if (!cleared) this.spawnReinforcements();
    } else {
      this.sortTurns();
    }
    this.tickBees();
    this.tickTotems();
    if (cleared) this.waveCleared();
  }

  private waveCleared() {
    const wave = this.run.wave;
    const ticks = this.run.waveTicks;
    if (this.run.isSol) this.run.cleared();
    else this.offerIn = OFFER_TICKS;
    for (const bee of this.bees) if (bee.bee) this.removeMob(bee.bee);
    this.bees = [];
    for (const totem of this.totems) this.removeMob(totem);
    this.totems = [];
    this.totemOwners.clear();
    this.waveMobs = [];
    this.updateSolarFlares();
    this.updateSolarFlareTiles();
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
    else chat.push(`Wave ${wave} complete in ${seconds}s. Pick a modifier for wave ${wave + 1}.`, "00ff00");
  }

  private offerNext() {
    this.offerIn = -1;
    this.run.cleared();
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
    this.lastBurn = 0;
    this.applyModifiers();
    const jarIn = this.run.isSol ? SOL_JAR_TICK : 0;
    this.bees = shuffle(BEE_SPAWNS)
      .slice(0, level(this.levels(), "bees"))
      .map((at) => ({ bee: null, at: { ...at }, respawnIn: jarIn + JAR_FLIGHT_TICKS }));
    if (jarIn === 0) this.throwBeeJars();
    this.spawnCheckFrom = null;
  }

  private enterSolArena(player: Player) {
    const inside = (l: Location) => l.x >= 20 && l.x <= 33 && l.y >= 19 && l.y <= 32;
    if (!inside(player.location)) player.setLocation({ ...SOL_PLAYER_START });
    this.sol = this.spawnSolArena(player);
    this.waveMobs = [this.sol];
    // The gladiators stand where these pools were.
    for (const entity of [...this.entities]) {
      if (!(entity instanceof MoltenSand) || !this.entities.some((e) => e instanceof WallMan && e.location.x === entity.location.x && e.location.y === entity.location.y)) continue;
      entity.dying = 0;
      this.removeEntity(entity);
    }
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
    const { y } = chebyshev(player.location, SOUTH_GATE) < chebyshev(player.location, NORTH_GATE) ? SOUTH_GATE : NORTH_GATE;
    const columns = shuffle(REINFORCEMENT_COLUMNS);
    mobs.forEach((mob, index) => mob.setLocation({ x: columns[index], y }));
    // The shaman takes its turn after the jaguar or minotaur it came with.
    mobs.sort((a, b) => Number(a instanceof SerpentShaman) - Number(b instanceof SerpentShaman));
    for (const mob of mobs) {
      mob.setAggro(player);
      this.addMob(mob);
      if (mob instanceof Minotaur) mob.playAnimation(MinotaurAnimations.Spawn);
    }
    this.waveMobs.push(...mobs);
  }

  /** The engine puts newcomers first; in the game they act after everyone already there. */
  private sortTurns() {
    const turn = (mob: Mob) => {
      const at = this.waveMobs.indexOf(mob);
      return at < 0 ? this.waveMobs.length : at;
    };
    this.mobs.sort((a, b) => turn(a) - turn(b));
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

  /** Each swarm's jar flies in from the north and shows where it will break. */
  private throwBeeJars() {
    if (this.bees.length === 0) return;
    const { beeJarTravel, beeJarImpact } = COLOSSEUM_ASSETS.spotAnims;
    for (const { at } of this.bees) {
      const jar = new Projectile(null, 0, this.player, { ...at, z: 0 }, "typeless", {
        setDelay: JAR_FLIGHT_TICKS,
        visuals: { spotAnim: { id: beeJarTravel.id }, startCycleOffset: 0, endCycleOffset: JAR_FLIGHT_CYCLES, motionInterpolator: new BeeJarFlight() },
      });
      this.addProjectileGraphic(jar.graphic);
      this.addEntity(new GraphicsObject(this, { ...at }, beeJarImpact.id, { delay: JAR_FLIGHT_CYCLES }));
    }
    playColosseumSound("jarFall");
    playColosseumSound("jarBreak", JAR_BREAK_CYCLES);
    playColosseumSound("jarBreakAfter", JAR_BREAK_AFTER_CYCLES);
  }

  private tickBees() {
    if (this.run.isSol && this.run.waveTicks === SOL_JAR_TICK) this.throwBeeJars();
    for (const slot of this.bees) {
      if (slot.bee) {
        if (slot.bee.dying !== 0) continue;
        slot.bee = null;
        slot.at = { ...BEE_SPAWNS[Math.floor(Random.get() * BEE_SPAWNS.length)] };
        slot.respawnIn = BEE_RESPAWN_TICKS;
      }
      if (--slot.respawnIn > 0) continue;
      const bee = new BeeSwarm(this, { ...slot.at }, { aggro: this.player });
      bee.setAggro(this.player);
      this.addMob(bee);
      bee.playAnimation(BeeAnimations.Spawn);
      slot.bee = bee;
    }
  }

  /** Every fighter raises one totem as it drops to half health; Sol another two minutes after his last was destroyed. */
  private tickTotems() {
    if (level(this.levels(), "totemic") <= 0) return;
    for (const totem of [...this.totems]) {
      const target = totem.target;
      const targetGone = !target || target.dying >= 0 || target.currentStats.hitpoint <= 0;
      if (totem.dying < 0 && !targetGone) continue;
      this.totems.splice(this.totems.indexOf(totem), 1);
      if (totem.dying < 0) this.removeMob(totem);
      if (target === this.sol) this.solTotemIn = TOTEM_RESPAWN_TICKS;
    }
    if (this.solTotemIn > 0 && --this.solTotemIn === 0 && this.sol && this.sol.dying < 0) this.raiseTotem(this.sol);
    for (const mob of this.enemies()) {
      if (!this.totemOwners.has(mob) && mob.currentStats.hitpoint <= mob.stats.hitpoint / 2) this.raiseTotem(mob);
    }
  }

  /** A totem diagonally south-west of [target], north-east if that is built up, else on a free tile by it. */
  private raiseTotem(target: Mob) {
    const { x, y } = target.location;
    const open = (l: Location) => !this.isMapBlocked(l.x, l.y, 1) && !Collision.collidesWithAnyEntities(this, l.x, l.y, 1);
    const at = [{ x: x - 1, y: y + 1 }, { x: x + target.size, y: y - target.size }].find(open) ?? this.freeTileNear(target.location, target.size + 1, [target], 1);
    if (!at) return;
    const totem = new HealingTotem(this, at, {});
    totem.target = target;
    this.addMob(totem);
    this.addEntity(new GraphicsObject(this, { ...at }, COLOSSEUM_ASSETS.spotAnims.totemArrival.id, {}));
    this.totems.push(totem);
    this.totemOwners.add(target);
  }

  /** Sand where a sky javelin landed, then one more tile a tick at the higher Reentry levels. */
  javelinLanded(tile: Location) {
    const reentry = level(this.levels(), "reentry");
    if (reentry <= 0) return;
    if (!this.sandBlocked(tile.x, tile.y)) this.dropSand(tile);
    if (reentry >= 2) this.spreadSand(2, tile, reentry);
  }

  /** Always called from a delayed action, whose own delayed actions run a tick later than asked: 0 is the next tick. */
  private spreadSand(pool: 2 | 3, last: Location, reentry: number) {
    DelayedAction.registerDelayedNpcAction(
      new DelayedAction(() => {
        const at = nextReentryTile(pool, last, (x, y) => this.sandBlocked(x, y), () => Random.get());
        if (!at) return;
        this.dropSand(at);
        if (pool < reentry) this.spreadSand(3, at, reentry);
      }, 0),
    );
  }

  private sandBlocked(x: number, y: number) {
    return this.isMapBlocked(x, y, 1) || Collision.collidesWithAnyEntities(this, x, y, 1) || this.entities.some((e) => e instanceof MoltenSand && e.location.x === x && e.location.y === y);
  }

  private dropSand(at: Location) {
    this.addEntity(new MoltenSand(this, { ...at }, this.run.sandPermanent));
  }

  override onUnitDeath(unit: Unit) {
    super.onUnitDeath(unit);
    const volatility = level(this.levels(), "volatility");
    if (volatility <= 0 || !(unit instanceof Mob) || unit instanceof BeeSwarm || unit instanceof HealingTotem) return;
    if (!this.waveMobs.includes(unit)) return;
    const side = volatilitySide(unit.size, volatility);
    const reach = (side - unit.size) / 2;
    const area = { x: unit.location.x - reach, y: unit.location.y + reach };
    const half = Math.floor(unit.size / 2);
    const centre = { x: unit.location.x + half, y: unit.location.y - half };
    // It blows up on the tick its body goes, on whoever stood there as that tick began.
    DelayedAction.registerDelayedNpcAction(
      new DelayedAction(() => {
        this.explosionGraphics(unit, centre, area, side);
        playColosseumSound(volatility >= 2 ? "bigExplosion" : "explosion");
        const player = this.player;
        if (player.dying < 0 && Collision.collisionMath(area.x, area.y, side, player.location.x, player.location.y, 1)) {
          const damage = VOLATILITY_MIN_HIT + Math.floor(Random.get() * (VOLATILITY_MAX_HIT - VOLATILITY_MIN_HIT + 1));
          const blast = new Projectile(null, damage, unit, player, "typeless", { setDelay: 0, source: "Volatility blast" } as ProjectileOptions);
          NO_DRAIN.add(blast);
          player.addProjectile(blast);
        }
        if (volatility >= 3 && !this.sandBlocked(centre.x, centre.y)) this.dropSand(centre);
      }, unit.deathAnimationLength),
    );
  }

  private explosionGraphics(unit: Mob, centre: Location, area: Location, side: number) {
    const { volatilityExplosion, volatilityManticore, volatilityColossus, volatilityMinotaur, volatilityRing } = COLOSSEUM_ASSETS.spotAnims;
    const blast =
      unit instanceof Manticore ? volatilityManticore
      : unit instanceof Minotaur ? volatilityMinotaur
      : unit instanceof JavelinColossus || unit instanceof ShockwaveColossus ? volatilityColossus
      : volatilityExplosion;
    this.addEntity(new GraphicsObject(this, { ...centre }, blast.id, {}));
    for (let dx = 0; dx < side; dx++)
      for (let dy = 0; dy < side; dy++) {
        const at = { x: area.x + dx, y: area.y - dy };
        if (this.isMapBlocked(at.x, at.y, 1) || Collision.collidesWithAnyEntities(this, at.x, at.y, 1)) continue;
        this.addEntity(new GraphicsObject(this, at, volatilityRing.id, { delay: VOLATILITY_RIPPLE_CYCLES * chebyshev(at, centre) }));
      }
  }
}

/** The jar's fall onto its tile from five tiles north of it. */
class BeeJarFlight extends ClientFlight {
  constructor() {
    super(JAR_ANGLE, 1);
  }

  private fromNorth(to: Location3): Location3 {
    return { x: to.x, y: to.y - JAR_THROW_TILES, z: (to.z ?? 0) + JAR_HEIGHT };
  }

  override interpolate(_from: Location3, to: Location3, percent: number) {
    return super.interpolate(this.fromNorth(to), to, percent);
  }

  override interpolatePitch(_from: Location3, to: Location3, percent: number) {
    return super.interpolatePitch(this.fromNorth(to), to, percent);
  }
}
