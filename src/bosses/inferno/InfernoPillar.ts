import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "./assets";
import { infernoSound } from "./audio";

const PILLAR_LOCS = [
  INFERNO_ASSETS.locs.pillar100.id,
  INFERNO_ASSETS.locs.pillar75.id,
  INFERNO_ASSETS.locs.pillar50.id,
  INFERNO_ASSETS.locs.pillar25.id,
];
"use strict";
import type { ProjectileOptions, UILayerProjector } from "osrs-sdk";
import { Entity, Projectile, Unit, UnitBonuses, Region, Settings, DelayedAction, Model, SoundCache, ImageLoader, Location, EntityNames, UnitStats, BasicModel, Assets } from "osrs-sdk";

import { filter, remove } from "lodash";


export class InfernoPillar extends Entity {
  incomingProjectiles: Projectile[] = [];
  stats: UnitStats;
  currentStats: UnitStats;
  bonuses: UnitBonuses;

  constructor(region: Region, point: Location) {
    super(region, point);


    // non boosted numbers
    this.stats = {
      attack: 0,
      strength: 0,
      defence: 0,
      range: 0,
      magic: 0,
      hitpoint: 255,
    };

    // with boosts
    this.currentStats = {
      attack: 0,
      strength: 0,
      defence: 0,
      range: 0,
      magic: 0,
      hitpoint: 255,
    };

    this.bonuses = {
      attack: {
        stab: 0,
        slash: 0,
        crush: 0,
        magic: 0,
        range: 0,
      },
      defence: {
        stab: 0,
        slash: 0,
        crush: 0,
        magic: 0,
        range: 0,
      },
      other: {
        meleeStrength: 0,
        rangedStrength: 0,
        magicDamage: 0,
        prayer: 0,
      },
      targetSpecific: {
        undead: 0,
        slayer: 0,
      },
    };
  }

  tick() {
    this.incomingProjectiles = filter(
      this.incomingProjectiles,
      (projectile: Projectile) => projectile.remainingDelay > -1,
    );

    this.incomingProjectiles.forEach((projectile) => {
      projectile.remainingDelay--;
      if (projectile.remainingDelay <= 0) {
        this.currentStats.hitpoint -= projectile.damage;
      }
    });
    this.currentStats.hitpoint = Math.max(0, this.currentStats.hitpoint);
    if (this.stage !== this.shownStage) {
      this.shownStage = this.stage;
      this.invalidateModel();
    }

    if (this.currentStats.hitpoint <= 0) {
      return this.collapse();
    }
  }

  draw() {
    this.region.context.fillStyle = "#000073";

    this.region.context.fillRect(
      this.location.x * Settings.tileSize,
      (this.location.y - this.size + 1) * Settings.tileSize,
      this.size * Settings.tileSize,
      this.size * Settings.tileSize,
    );
  }

  drawUILayer(
    tickPercent: number,
    projector: UILayerProjector,
    context: OffscreenCanvasRenderingContext2D,
    scale: number,
  ) {
    if (!projector.visible) return;
    const screenPosition = projector.atHeight(projector.logicalHeight * 0.5);
    const hitsplatAbove = false;
    context.save();

    context.translate(screenPosition.x, screenPosition.y);

    if (Settings.rotated === "south") {
      context.rotate(Math.PI);
    }

    context.fillStyle = "red";
    context.fillRect(
      (-this.size / 2) * Settings.tileSize,
      hitsplatAbove ? (-this.size / 2) * Settings.tileSize : 0,
      Settings.tileSize * this.size,
      5,
    );

    context.fillStyle = "lime";
    const w = (this.currentStats.hitpoint / this.stats.hitpoint) * (Settings.tileSize * this.size);
    context.fillRect((-this.size / 2) * Settings.tileSize, hitsplatAbove ? (-this.size / 2) * Settings.tileSize : 0, w, 5);

    let projectileOffsets: number[][] = [
      [0, 0],
      [0, -16],
      [-12, -8],
      [12, -8],
    ];

    let projectileCounter = 0;
    this.incomingProjectiles.forEach((projectile) => {
      if (projectile.remainingDelay > 0) {
        return;
      }
      if (projectileCounter > 3) {
        return;
      }
      projectileCounter++;
      const splats = this.region.players[0];
      if (!splats) return;
      const image = projectile.damage === 0 ? splats.missedHitsplatImage : splats.damageHitsplatImage;
      if (!projectile.offsetX && !projectile.offsetY) {
        projectile.offsetX = projectileOffsets[0][0];
        projectile.offsetY = projectileOffsets[0][1];
      }

      projectileOffsets = remove(projectileOffsets, (offset: number[]) => {
        return offset[0] !== projectile.offsetX || offset[1] !== projectile.offsetY;
      });

      const posMult = hitsplatAbove ? -1 : 1;

      context.drawImage(
        image,
        projectile.offsetX - 12,
        posMult * ((this.size + 1) * Settings.tileSize) / 2 - projectile.offsetY,
        24,
        23,
      );
      context.fillStyle = "#FFFFFF";
      context.font = "16px Stats_11";
      context.textAlign = "center";
      context.fillText(
        String(projectile.damage),
        projectile.offsetX,
        posMult * ((this.size + 1) * Settings.tileSize) / 2 - projectile.offsetY + 15,
      );
      context.textAlign = "left";
    });
    context.restore();
  }

  entityName() {
    return EntityNames.PILLAR;
  }

  get size() {
    return 3;
  }

  get height() {
    return 6;
  }

  get color() {
    return "#333333";
  }

  /** Wiki: a collapsing support takes half the current hitpoints of every unit within one tile. */
  collapse() {
    if (this.dying > 0) return;
    const near = (unit: Unit) =>
      unit.dying === -1 &&
      unit.location.x + unit.size > this.location.x - 1 &&
      unit.location.x < this.location.x + this.size + 1 &&
      unit.location.y - unit.size < this.location.y + 1 &&
      unit.location.y > this.location.y - this.size - 1;
    const units: Unit[] = [...this.region.players, ...this.region.mobs];
    for (const unit of units.filter(near)) {
      const damage = Math.floor((unit.currentStats.hitpoint ?? 0) / 2);
      if (damage > 0) unit.addProjectile(new Projectile(null, damage, unit, unit, "typeless", { setDelay: 0, source: "Collapsing pillar" } as ProjectileOptions));
    }
    SoundCache.play(infernoSound("pillarCollapse"));
    this.dead();
  }

  dead() {
    this.dying = 2;
    DelayedAction.registerDelayedAction(
      new DelayedAction(() => {
        this.region.removeEntity(this);
      }, 2),
    );
  }

  addProjectile(projectile: Projectile) {
    this.incomingProjectiles.push(projectile);
  }

  static addPillarsToWorld(region: Region, southPillar: boolean, westPillar: boolean, northPillar: boolean) {
    if (southPillar) {
      region.addEntity(new InfernoPillar(region, { x: 21, y: 37 }));
    }
    if (westPillar) {
      region.addEntity(new InfernoPillar(region, { x: 11, y: 23 }));
    }
    if (northPillar) {
      region.addEntity(new InfernoPillar(region, { x: 28, y: 21 }));
    }
  }

  private shownStage = 0;

  private get stage() {
    const left = this.currentStats.hitpoint / this.stats.hitpoint;
    return left > 0.75 ? 0 : left > 0.5 ? 1 : left > 0.25 ? 2 : 3;
  }

  override get drawOutline() {
    return false;
  }

  create3dModel(): Model {
    const loc = PILLAR_LOCS[this.shownStage];
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.asset(`loc-${loc}`));
  }
}
