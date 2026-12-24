"use strict";

import { CardinalDirection, Player, Region, Settings, Unit } from "osrs-sdk";
import type { Loadout, Location } from "osrs-sdk";

import { colosseumLoadout, configureColosseumPlayer } from "./ColosseumLoadout";
import { ColosseumPlayer, installRelentless } from "./ColosseumPlayer";
import { ColosseumScene } from "./ColosseumScene";
import type { TileFrame } from "../../core/tilePacks";
import { SolHeredit } from "./mobs/SolHeredit";
import { WallMan } from "./entities/WallMan";
import { colosseumSettings } from "./ColosseumSettings";
import { SolarFlareOrb } from "./entities/SolarFlareOrb";
import { SolarFlareTile } from "./entities/SolarFlareTile";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** They appear three ticks after Sol lands and set off on the next. */
const SOL_FLARE_FIRST_STEP = 4;

/** Sol's arena: four flares, each looping a 5x5 square (upstream trainer). */
export const SOL_FLARE_PATHS = [
  { location: { x: 21, y: 20 }, startAtIndex: 2 },
  { location: { x: 28, y: 20 }, startAtIndex: 3 },
  { location: { x: 21, y: 27 }, startAtIndex: 1 },
  { location: { x: 28, y: 27 }, startAtIndex: 0 },
];

/** Where Sol's fight starts the player (upstream trainer). */
export const SOL_PLAYER_START = { x: 27, y: 29 };

/**
 * The Fortis Colosseum arena (region 7216). On its own it is Sol Heredit's fight (the upstream trainer's
 * colosseum.html); the run region adds the waves before it.
 */
export class ColosseumRegion extends Region {
  constructor(loadouts: Loadout[] = [colosseumLoadout]) {
    super(loadouts);
    installRelentless();
  }


  get initialFacing() {
    return CardinalDirection.NORTH;
  }

  getName() {
    return "Fortis Colosseum";
  }

  /** The grid is region 7216's tiles, shifted as ColosseumScene draws them (x - 6, y = 60 - local y). */
  get tileFrame(): TileFrame {
    return { region: 7216, planes: [0], dx: -6, top: 60 };
  }

  get width(): number {
    return 51;
  }

  get height(): number {
    return 57;
  }

  rightClickActions(): any[] {
    return [];
  }

  drawWorldBackground(context: OffscreenCanvasRenderingContext2D) {
    context.fillStyle = "black";
    context.fillRect(0, 0, 10000000, 10000000);
  }

  drawDefaultFloor() {
    return !Settings.use3dView;
  }

  protected createPlayer(location: Location): ColosseumPlayer {
    const player = new ColosseumPlayer(this, location);
    this.addPlayer(player);
    return player;
  }

  protected addScene() {
    if (Settings.use3dView) this.addEntity(new ColosseumScene(this, { x: 0, y: 0 }));
  }

  initialiseRegion() {
    const player = this.createPlayer({ ...SOL_PLAYER_START });
    player.freeze(this.world.getReadyTimer + 1);
    this.spawnSolArena(player);
    this.addScene();
    this.updateSolarFlares();
    this.updateSolarFlareTiles();
    return { player };
  }

  /** The gladiators close the centre to 16x16 and Sol lands in it. */
  protected spawnSolArena(player: Player) {
    const wallModelAt = (x: number, y: number) => {
      // The cache scene already draws the corner pillars; blockers there stay invisible.
      const inCornerPillar = (x <= 20 || x >= 33) && (y <= 19 || y >= 32);
      return inCornerPillar ? null : (x + y) % 2 === 0 ? 50963 : 50964;
    };
    for (let xx = 19; xx <= 34; ++xx) {
      this.addEntity(new WallMan(this, { x: xx, y: 18 }, wallModelAt(xx, 18)));
      this.addEntity(new WallMan(this, { x: xx, y: 33 }, wallModelAt(xx, 33)));
    }
    for (let yy = 18; yy <= 33; ++yy) {
      this.addEntity(new WallMan(this, { x: 19, y: yy }, wallModelAt(19, yy)));
      this.addEntity(new WallMan(this, { x: 34, y: yy }, wallModelAt(34, yy)));
    }
    this.addEntity(new WallMan(this, { x: 33, y: 19 }, null));
    this.addEntity(new WallMan(this, { x: 20, y: 19 }, null));
    this.addEntity(new WallMan(this, { x: 33, y: 32 }, null));
    this.addEntity(new WallMan(this, { x: 20, y: 32 }, null));

    const sol = new SolHeredit(this, { x: 25, y: 24 }, { aggro: player });
    this.addMob(sol);
    this.setBoss(sol);
    return sol;
  }

  override reset(startWorld = true) {
    const reset = super.reset(startWorld);
    configureColosseumPlayer(reset.player);
    return reset;
  }

  /** Solarflare's level: the sidebar's choice here, the run's modifier in a run. */
  solarFlareLevel(): number {
    return colosseumSettings.getSnapshot().solarFlareLevel;
  }

  /** Where the flares loop: Sol's arena here, round the pillars during the waves. */
  solarFlarePaths(): { location: Location; startAtIndex: number }[] {
    return SOL_FLARE_PATHS;
  }

  /** Ticks from the flares' arrival to their first step. */
  protected solarFlareFirstStep() {
    return SOL_FLARE_FIRST_STEP;
  }

  setSolarFlareLevel(level: number) {
    colosseumSettings.set({ solarFlareLevel: level });
    this.updateSolarFlares();
  }

  setShowSolarFlareTiles(show: boolean) {
    colosseumSettings.set({ showSolarFlareTiles: show });
    this.updateSolarFlareTiles();
  }

  protected updateSolarFlares() {
    const level = this.solarFlareLevel();
    if (level === 0) {
      this.despawnSolarFlares();
      return;
    }
    const orbs = this.entities.filter((entity) => entity instanceof SolarFlareOrb) as SolarFlareOrb[];
    if (orbs.length === 0) {
      this.solarFlarePaths().forEach(({ location, startAtIndex }) => {
        this.addEntity(new SolarFlareOrb(this, { ...location }, level, startAtIndex, this.solarFlareFirstStep()));
      });
    } else {
      orbs.forEach((orb) => orb.setLevel(level));
    }
  }

  protected despawnSolarFlares() {
    this.entities
      .filter((entity) => entity instanceof SolarFlareOrb)
      .forEach((entity) => {
        entity.dying = 0;
        this.removeEntity(entity);
      });
  }

  protected updateSolarFlareTiles() {
    this.despawnSolarFlareTiles();
    if (!colosseumSettings.getSnapshot().showSolarFlareTiles || this.solarFlareLevel() === 0) return;
    this.solarFlarePaths().forEach(({ location }) => {
      this.addEntity(new SolarFlareTile(this, { ...location }));
    });
  }

  private despawnSolarFlareTiles() {
    this.entities
      .filter((entity) => entity instanceof SolarFlareTile)
      .forEach((entity) => {
        entity.dying = 0;
        this.removeEntity(entity);
      });
  }

  override onUnitDeath(unit: Unit) {
    if (unit instanceof Player) {
      this.mobs.forEach((mob) => {
        if (mob instanceof SolHeredit) mob.tauntPlayerDeath();
      });
    }
  }
}
