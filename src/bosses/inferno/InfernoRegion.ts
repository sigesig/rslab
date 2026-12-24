"use strict";
import { CardinalDirection, Entity, EntityNames, FollowTargetInterpolator, InvisibleMovementBlocker, Mob, Player, Region, Settings, SoundCache, TileMarker } from "osrs-sdk";
import { Viewport } from "osrs-sdk";
import type { Loadout, Location, ProjectileGraphic, RegionCamera, Unit } from "osrs-sdk";

import { shuffle } from "lodash";
import { chat } from "../../app/chat";
import { dropIncomingHits } from "../../boss-kit/win";
import type { TileFrame } from "../../core/tilePacks";
import { infernoSound } from "./audio";
import { InfernoMobDeathStore } from "./InfernoMobDeathStore";
import { InfernoPillar } from "./InfernoPillar";
import { InfernoScene } from "./InfernoScene";
import { InfernoSettings } from "./InfernoSettings";
import { InfernoWaves } from "./InfernoWaves";
import { landOnHit } from "./landOnHit";
import { JalTokJad } from "./mobs/JalTokJad";
import { TzKalZuk } from "./mobs/TzKalZuk";
import { maxTbowLoadout } from "./loadouts";
import { Wall } from "./Wall";
import { JAD_WAVE, NEXT_WAVE_TICKS, REGULAR_WAVES, TRIPLE_JAD_WAVE, ZUK_WAVE, encodeSpawns, waveName } from "./waves";
import { ZukShield, type ShieldDirection } from "./ZukShield";

export interface InfernoOptions {
  wave: number;
  pillars: { south: boolean; west: boolean; north: boolean };
  shield: ShieldDirection;
  /** A fixed spawn order for the starting wave (share links); random otherwise. */
  spawns?: Location[];
}

export interface WaveSplit {
  wave: number;
  ticks: number;
}

const DEATH_SOUNDS: Record<string, Parameters<typeof infernoSound>[0]> = {
  [EntityNames.JAL_NIB]: "blobDeath",
  [EntityNames.JAL_MEJ_RAJ]: "batDeath",
  [EntityNames.JAL_AK]: "blobDeath",
  [EntityNames.JAL_AK_REK_KET]: "blobDeath",
  [EntityNames.JAL_AK_REK_MEJ]: "blobDeath",
  [EntityNames.JAL_AK_REK_XIL]: "blobDeath",
  [EntityNames.JAL_IM_KOT]: "meleerDeath",
  [EntityNames.JAL_XIL]: "mageRangerDeath",
  [EntityNames.JAL_ZEK]: "mageRangerDeath",
  [EntityNames.JAL_TOK_JAD]: "dragonDeath",
  [EntityNames.JAL_MEJ_JAK]: "healerDeath",
};

/** Where you land when you jump in. */
const LANDING: Location = { x: 24, y: 28 };
const WAVE_START: Location = { x: 28, y: 17 };
const JAD_START: Location = { x: 28, y: 28 };
const TRIPLE_JAD_START: Location = { x: 25, y: 27 };
const ZUK_START: Location = { x: 25, y: 15 };
/** Zuk stands far taller than the north ridge: start zoomed out enough to see his head and shoulders. */
const ZUK_CAMERA: RegionCamera = { pitch: -0.85, zoomOut: 5 };

/** Zuk's safespot markers: green tiles to stand on, red ones to avoid (upstream trainer). */
const ZUK_MARKERS: [number, string][] = [
  [14, "#00FF00"], [16, "#FF0000"], [17, "#FF0000"], [18, "#FF0000"], [20, "#00FF00"],
  [30, "#00FF00"], [32, "#FF0000"], [33, "#FF0000"], [34, "#FF0000"], [36, "#00FF00"],
];

/**
 * The Inferno, waves 1-69 in a row: each wave starts NEXT_WAVE_TICKS after the last one's bodies are gone, as in
 * upstream's wave-progression mode, which is always on here. Ported from Supalosa's open-source
 * infernotrainer (GPL-3), with the page-sidebar wiring replaced by the site's panel.
 */
export class InfernoRegion extends Region {
  wave = 1;
  /** Ticks into the current wave, and the time each finished wave took. */
  waveTicks = 0;
  splits: WaveSplit[] = [];
  /** The spawn order of the current regular wave, for "copy link to this wave". */
  spawns: Location[] = [];
  /** Set when TzKal-Zuk dies. */
  won = false;

  private nextWaveIn = -1;
  private spawnIndicators: Entity[] = [];

  constructor(
    loadouts: Loadout[] = [maxTbowLoadout],
    readonly options: InfernoOptions,
  ) {
    super(loadouts);
  }

  get initialFacing() {
    return this.options.wave === ZUK_WAVE ? CardinalDirection.NORTH : CardinalDirection.SOUTH;
  }

  get initialCamera() {
    return this.options.wave === ZUK_WAVE ? ZUK_CAMERA : null;
  }

  getName() {
    return "Inferno";
  }

  /** The grid is region 9043's tiles, shifted as InfernoScene draws them (x - 6, y = 60 - local y). */
  get tileFrame(): TileFrame {
    return { region: 9043, planes: [0], dx: -6, top: 60 };
  }

  get width(): number {
    return 51;
  }

  get height(): number {
    return 57;
  }

  get player(): Player {
    return this.players[0];
  }

  get zuk(): TzKalZuk | undefined {
    return this.mobs.find((mob) => mob instanceof TzKalZuk) as TzKalZuk | undefined;
  }

  initialiseRegion() {
    this.wave = this.options.wave;
    this.waveTicks = 0;
    this.splits = [];
    this.won = false;
    this.nextWaveIn = -1;
    this.spawnIndicators = [];
    InfernoMobDeathStore.clearDeadMobs();

    const player = new Player(this, { ...WAVE_START });
    this.addPlayer(player);

    if (this.wave < JAD_WAVE) {
      const { south, west, north } = this.options.pillars;
      InfernoPillar.addPillarsToWorld(this, south, west, north);
    }

    for (let x = 10; x < 41; x++) {
      this.addEntity(new InvisibleMovementBlocker(this, { x, y: 13 }));
      this.addEntity(new InvisibleMovementBlocker(this, { x, y: 44 }));
    }
    for (let y = 14; y < 44; y++) {
      this.addEntity(new InvisibleMovementBlocker(this, { x: 10, y }));
      this.addEntity(new InvisibleMovementBlocker(this, { x: 40, y }));
    }

    this.startWave(player, this.options.spawns);

    if (Settings.use3dView) this.addEntity(new InfernoScene(this, { x: 0, y: 0 }));

    player.perceivedLocation = player.location;
    player.destinationLocation = player.location;
    return { player };
  }

  drawWorldBackground(context: OffscreenCanvasRenderingContext2D) {
    context.fillStyle = "black";
    context.fillRect(0, 0, 10000000, 10000000);
  }

  drawDefaultFloor() {
    return !Settings.use3dView;
  }

  /** Set once the player has resolved this tick's hits (midTick), until the tick ends. */
  private playerQueued = false;

  /** Npc shots at a unit arrive on the tick their hitsplat shows (see [landOnHit]); spot-like ones stay as they are. */
  override addProjectileGraphic(graphic: ProjectileGraphic) {
    const { projectile } = graphic;
    const { visuals } = projectile.options;
    const to = projectile.to as Partial<Player>;
    const aimed = !this.projectileGraphics.includes(graphic) && !projectile.from?.isPlayer && !!to.incomingProjectiles;
    if (aimed && visuals.spotAnim && !visuals.hidden && !(visuals.motionInterpolator instanceof FollowTargetInterpolator)) {
      const timing = graphic as unknown as { startCycle: number; endCycle: number };
      const flight = landOnHit({ start: timing.startCycle, end: timing.endCycle }, projectile.remainingDelay, !!to.isPlayer && !this.playerQueued);
      if (flight) {
        timing.startCycle = flight.start;
        timing.endCycle = flight.end;
      }
    }
    super.addProjectileGraphic(graphic);
  }

  override midTick() {
    super.midTick();
    this.playerQueued = true;
  }

  postTick() {
    this.playerQueued = false;
    super.postTick();
    if (this.won || !this.player || this.player.dying >= 0) return;
    this.waveTicks++;
    this.progress();
  }

  private progress() {
    if (this.wave === ZUK_WAVE) {
      const zuk = this.zuk;
      if (!this.won && (!zuk || zuk.dying >= 0 || zuk.currentStats.hitpoint <= 0)) {
        this.won = true;
        for (const mob of this.mobs) if (mob !== zuk) mob.dying = 0;
        dropIncomingHits(this.player);
        this.splits.push({ wave: this.wave, ticks: this.waveTicks });
        chat.push("You have defeated TzKal-Zuk!", "ff981f");
      }
      return;
    }
    // A wave is over once its last body is gone: a blob's children join before their parent leaves.
    const left = [...this.mobs, ...this.newMobs].some((mob) => mob.dying !== 0);
    if (!left && this.nextWaveIn === -1) {
      this.splits.push({ wave: this.wave, ticks: this.waveTicks });
      chat.push(`Wave ${this.wave} completed in ${formatTicks(this.waveTicks)}.`, "ff981f");
      this.nextWaveIn = NEXT_WAVE_TICKS;
      if (this.wave === REGULAR_WAVES) for (const pillar of this.pillars()) pillar.collapse();
      return;
    }
    if (this.nextWaveIn > 0 && --this.nextWaveIn === 0) {
      this.nextWaveIn = -1;
      this.wave++;
      this.startWave(this.player);
    }
  }


  /** The sound of a monster's death, with its animation. */
  override onUnitDeath(unit: Unit) {
    const sound = DEATH_SOUNDS[unit.mobName() ?? ""];
    if (sound) SoundCache.play(infernoSound(sound));
  }

  private pillars(): InfernoPillar[] {
    return this.entities.filter((entity): entity is InfernoPillar => entity instanceof InfernoPillar);
  }

  private randomPillar(): Entity {
    return shuffle(this.pillars())[0];
  }

  private startWave(player: Player, spawns?: Location[]) {
    InfernoMobDeathStore.clearDeadMobs();
    this.clearSpawnIndicators();
    this.waveTicks = 0;
    this.spawns = [];
    chat.push(`Wave: ${this.wave}${this.wave > REGULAR_WAVES ? ` (${waveName(this.wave)})` : ""}`, "ef1020");

    if (this.wave <= REGULAR_WAVES) {
      if (this.options.wave === this.wave) player.location = { ...(this.wave === 1 ? LANDING : WAVE_START) };
      this.spawns = spawns ?? InfernoWaves.getRandomSpawns();
      this.updateSpawnIndicators(this.spawns);
      InfernoWaves.spawn(this, player, this.randomPillar(), this.spawns, this.wave).forEach(this.addMob.bind(this));
      return;
    }

    if (this.wave === JAD_WAVE) {
      if (this.options.wave === this.wave) player.location = { ...JAD_START };
      this.addMob(new JalTokJad(this, { x: 19, y: 25 }, { aggro: player, attackSpeed: 8, stun: 4, healers: 5, isZukWave: false }));
      return;
    }

    if (this.wave === TRIPLE_JAD_WAVE) {
      if (this.options.wave === this.wave) player.location = { ...TRIPLE_JAD_START };
      const stuns = shuffle([4, 7, 10]);
      for (const [i, at] of [{ x: 28, y: 26 }, { x: 19, y: 25 }, { x: 22, y: 37 }].entries()) {
        this.addMob(new JalTokJad(this, at, { aggro: player, attackSpeed: 9, stun: stuns[i], healers: 3, isZukWave: false }));
      }
      return;
    }

    player.location = { ...ZUK_START };
    Viewport.viewport?.setCamera(ZUK_CAMERA);
    this.entities = this.entities.filter((entity) => entity.entityName() !== EntityNames.PILLAR);
    const shield = new ZukShield(this, { x: 23, y: 13 }, { aggro: player }, this.options.shield);
    this.addMob(shield);
    this.addMob(new TzKalZuk(this, { x: 22, y: 8 }, { aggro: player }));
    for (let y = 0; y <= 8; y++) {
      this.addEntity(new Wall(this, { x: 21, y }));
      this.addEntity(new Wall(this, { x: 29, y }));
    }
    for (const [x, colour] of ZUK_MARKERS) this.addEntity(new TileMarker(this, { x, y: 14 }, colour, 1, false));
  }

  /** The address of the current wave with the same spawns: &wave=<n>&spawns=<order>. */
  shareQuery(): string {
    const spawns = this.wave <= REGULAR_WAVES ? encodeSpawns(this.spawns) : "";
    return `wave=${this.wave}${spawns ? `&spawns=${spawns}` : ""}`;
  }

  setSpawnIndicators(on: boolean) {
    InfernoSettings.spawnIndicators = on;
    InfernoSettings.persistToStorage();
    if (on) this.updateSpawnIndicators(this.spawns);
    else this.clearSpawnIndicators();
  }

  private clearSpawnIndicators() {
    for (const indicator of this.spawnIndicators) this.removeEntity(indicator);
    this.spawnIndicators = [];
  }

  private updateSpawnIndicators(spawns: Location[]) {
    this.clearSpawnIndicators();
    if (!InfernoSettings.spawnIndicators) return;
    spawns.forEach((spawn, index) => {
      for (const size of [2, 3, 4]) {
        const marker = new TileMarker(this, { x: spawn.x, y: spawn.y }, index < 9 ? "#00FF0050" : "#FF000050", size, false);
        this.addEntity(marker);
        this.spawnIndicators.push(marker);
      }
    });
  }

  /** Living monsters by name, for the panel. */
  aliveMobs(): Mob[] {
    return this.mobs.filter((mob) => mob.dying === -1);
  }
}

export function formatTicks(ticks: number): string {
  const seconds = Math.round(ticks * 0.6);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
