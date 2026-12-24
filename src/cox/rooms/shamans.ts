import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";
import { SHAMAN_ACID } from "../projectiles.js";

export const SHAMAN_SIZE = 3;
export const SHAMAN_BASE_HP = 190;
const MIN_SHAMANS = 2;
const MAX_SHAMANS = 5;
const PER_EXTRA = 5;
const TYPES = ["npc.raids_lizardshaman_a", "npc.raids_lizardshaman_b"];

export type ShamanAttack = "spit" | "tail" | "blob" | "jump" | "spawn";

const WEIGHTS: [ShamanAttack, number][] = [
    ["spit", 4],
    ["tail", 2],
    ["blob", 1],
    ["jump", 1],
    ["spawn", 1],
];

export const SHAMAN_SEQ = {
    spit: "seq.shayzien_lizard_boss_hands_to_head",
    tail: "seq.shayzien_lizard_boss_tail_swipe",
    jump: "seq.shayzien_lizard_boss_jump",
    land: "seq.shayzien_lizard_boss_land",
    summon: "seq.shayzien_lizard_boss_minion_summon",
} as const;
const ACID = "spotanim.lizardshaman_spit_acid";
const ACID_SPLASH = "spotanim.lizardshaman_acid_splash";
const SPAWN_EXPLODE = "spotanim.lizardshaman_spawn_explode";

const SPLASH_RADIUS = 1;
export const BLOB_FLIGHT = 3;
export const JUMP_FLIGHT = 3;
const BLOB_DAMAGE = range(25, 39);
const JUMP_DAMAGE = range(20, 25);
const POISON = 12;
const SPAWN_COUNT = 3;
const SPAWN_RADIUS = 1;
export const SPAWN_FUSE = 7;
const SPAWN_DAMAGE = [10, 7, 5];

/** Lizardman Shamans: two for up to four raiders, one more per five, up to five. */
export function shamanCount(partySize: number): number {
    return Math.min(MAX_SHAMANS, MIN_SHAMANS + Math.floor(Math.max(1, partySize) / PER_EXTRA));
}

export interface ShamanHooks {
    /** Whether a [size] npc could stand with its south-west corner on [corner]. */
    free: (corner: Tile, size: number) => boolean;
    /** A free tile within [radius] of [near], not one of [taken] (for a spawn). */
    freeNear: (near: Tile, radius: number, taken: readonly Tile[]) => Tile;
}

const chebyshev = (a: Tile, b: Tile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

/**
 * Lizardman Shamans spit (poisonous ranged) and tail-swipe in melee, and now and then lob an acid
 * blob onto their target's tile, leap so they land centred on it, or summon three spawn that run at
 * the target and explode. Blob, leap and spawn are telegraphed: moving off the tile dodges them.
 * Port of LizardmanShamans and ShamansRoom in content/raids/cox.
 */
export class ShamanFight {
    readonly shamans: SimNpc[];
    readonly spawns: SimNpc[] = [];

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        spots: readonly Tile[],
        private readonly hooks: ShamanHooks,
    ) {
        const count = shamanCount(scaling.partySize);
        this.shamans = Array.from({ length: count }, (_, i) => new SimNpc(TYPES[i % TYPES.length], spots[i % spots.length], scaling.hitpoints(SHAMAN_BASE_HP)));
    }

    get cleared(): boolean {
        return this.shamans.every((s) => !s.alive);
    }

    chooseAttack(inMelee: boolean): ShamanAttack {
        const options = WEIGHTS.filter(([attack]) => attack !== "tail" || inMelee);
        let roll = this.fx.random.nextInt(options.reduce((sum, [, w]) => sum + w, 0));
        for (const [attack, weight] of options) {
            if (roll < weight) return attack;
            roll -= weight;
        }
        return "spit";
    }

    private splash(at: Tile, player: SimPlayer, damage: number, poison: boolean, source: string) {
        if (!player.alive || chebyshev(player.tile, at) > SPLASH_RADIUS) return;
        this.fx.hazard(player, damage, 0, source);
        if (poison) player.poison = Math.max(player.poison, POISON);
    }

    /** An acid blob onto [at]: the 3x3 round it splashes three ticks later and poisons. */
    blob(shaman: SimNpc, at: Tile, player: SimPlayer) {
        this.fx.anim(shaman, SHAMAN_SEQ.spit);
        this.fx.projectile(shaman, at, ACID, BLOB_FLIGHT, SHAMAN_ACID);
        this.fx.later(BLOB_FLIGHT, () => {
            this.fx.spot(ACID_SPLASH, at);
            this.splash(at, player, this.fx.roll(BLOB_DAMAGE), true, "Acid blob");
        });
    }

    /** Leaps to land centred on [at]; a blocked landing spot gets a blob instead. True if it leapt. */
    jump(shaman: SimNpc, at: Tile, player: SimPlayer): boolean {
        const half = Math.floor(SHAMAN_SIZE / 2);
        const corner = { x: at.x - half, z: at.z - half };
        if (!this.hooks.free(corner, SHAMAN_SIZE)) {
            this.blob(shaman, at, player);
            return false;
        }
        this.fx.anim(shaman, SHAMAN_SEQ.jump);
        this.fx.later(JUMP_FLIGHT, () => {
            if (!shaman.alive) return;
            shaman.tile = corner;
            this.fx.anim(shaman, SHAMAN_SEQ.land);
            this.splash(at, player, this.fx.roll(JUMP_DAMAGE), false, "Shaman's leap");
        });
        return true;
    }

    /** Three spawn appear beside the target and run at it; seven ticks later each blows up. */
    summon(shaman: SimNpc, player: SimPlayer) {
        this.fx.anim(shaman, SHAMAN_SEQ.summon);
        for (let i = 0; i < SPAWN_COUNT; i++) {
            const taken = this.spawns.map((s) => s.tile);
            const spawn = new SimNpc("npc.zeah_lizardshaman_spawn", this.hooks.freeNear(player.tile, SPAWN_RADIUS, taken), 1);
            this.spawns.push(spawn);
            this.fx.later(SPAWN_FUSE, () => {
                if (!spawn.alive) return;
                spawn.hp = 0;
                this.fx.spot(SPAWN_EXPLODE, spawn.tile);
                const distance = chebyshev(player.tile, spawn.tile);
                if (player.alive && distance < SPAWN_DAMAGE.length) this.fx.hazard(player, SPAWN_DAMAGE[distance], 0, "Exploding spawn");
                this.spawns.splice(this.spawns.indexOf(spawn), 1);
            });
        }
    }
}
