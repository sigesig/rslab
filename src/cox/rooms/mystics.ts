import { SimNpc } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";

export const MYSTIC_SIZE = 2;
export const MYSTIC_BASE_HP = 160;
const MIN_MYSTICS = 3;
const MAX_MYSTICS = 12;
const PER_EXTRA = 3;
const TYPES = ["npc.raids_skeletonmystic_a", "npc.raids_skeletonmystic_b", "npc.raids_skeletonmystic_c"];

export type MysticAttack = "punch" | "fire" | "vulnerability";

/** Three Skeletal Mystics for a small party, one more per three raiders, up to twelve. */
export function mysticCount(partySize: number): number {
    return Math.min(MAX_MYSTICS, MIN_MYSTICS + Math.floor(Math.max(1, partySize) / PER_EXTRA));
}

/**
 * Skeletal Mystics read their target's overhead: one beside them praying against magic gets punched;
 * anyone else gets Fire Blast twice as often as Vulnerability, or a punch one time in four when
 * beside them. Port of SkeletalMystics and MysticsRoom in content/raids/cox.
 */
export class MysticsFight {
    readonly mystics: SimNpc[];

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        spots: readonly Tile[],
    ) {
        const count = mysticCount(scaling.partySize);
        this.mystics = Array.from({ length: count }, (_, i) => new SimNpc(TYPES[i % TYPES.length], spots[i % spots.length], scaling.hitpoints(MYSTIC_BASE_HP)));
    }

    get cleared(): boolean {
        return this.mystics.every((m) => !m.alive);
    }

    chooseAttack(inMelee: boolean, prayingMagic: boolean): MysticAttack {
        if (inMelee && prayingMagic) return "punch";
        const roll = this.fx.random.nextInt(inMelee ? 4 : 3);
        if (inMelee && roll === 3) return "punch";
        return roll < 2 ? "fire" : "vulnerability";
    }
}
