import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";
import { MUTTADILE } from "../projectiles.js";

export const SMALL_SIZE = 3;
export const LARGE_SIZE = 5;
export const TREE_SIZE = 2;
export const MUTTADILE_BASE_HP = 250;

export type SmallAttack = "bite" | "spit";
export type LargeAttack = "bite" | "stomp" | "spit" | "bolt";

const MIN_TREE_HP = 100;
const TREE_HP_PER_LEVEL = 5;
const EAT_PERCENT = 50;
const MAX_MEALS = 3;
const GIVE_UP_TICKS = 25;
const SUBMERGED_ATTACK_TICKS = 8;
const SUBMERGED_ONE_IN = 3;
const SUBMERGED_MAX = 23;
const SUBMERGED_HIT_DELAY = 2;
/** Prayer only reduces the Muttadiles' ranged and magic (wiki strategies), as in the region's own missiles. */
const PRAYED_MISSILE_FACTOR = 0.25;
const CHOP_MIN = 20;
const CHOP_MAX = 78;
const MAX_LEVEL = 99;
const MIN_STREAK = 3;
const SWITCH_ONE_IN = 2;
const BITE_WEIGHT = 2;
const STOMP_WEIGHT = 1;

export const MUTTADILE_SEQ = {
    emerge: "seq.dohgadyle_emerge",
    eat: "seq.dohgadyle_bite",
} as const;
const SUBMERGED_SPOT = "spotanim.snakeboss_fireball";

class Hunger {
    eating = false;
    meals = 0;
    gaveUp = false;
    waited = 0;
}

/** Gap in tiles between two square footprints given by their south-west tiles (0 = touching). */
export function footprintGap(a: Tile, aSize: number, b: Tile, bSize: number): number {
    const dx = Math.max(0, a.x - (b.x + bSize - 1), b.x - (a.x + aSize - 1));
    const dz = Math.max(0, a.z - (b.z + bSize - 1), b.z - (a.z + aSize - 1));
    return Math.max(dx, dz);
}

export interface MuttadileHooks {
    /** Whether the submerged Muttadile can see [player] from the pool's edge. */
    canSee: (player: SimPlayer) => boolean;
}

/**
 * The small Muttadile fights first while the large one waits underwater, every 8 ticks hitting each
 * raider it can see with magic one time in three, and surfaces when the small one dies. Below half
 * health either swims to the meat tree and eats half its health back, at most three times; one that
 * can't reach the tree within 25 ticks, or finds it felled, gives up on it for good. Raiders fell the
 * tree with an axe. Port of MuttadilesRoom in content/raids/cox.
 */
export class MuttadileFight {
    readonly small: SimNpc;
    readonly large: SimNpc;
    readonly tree: SimNpc;
    largeUp = false;
    private ticks = 0;
    private readonly hunger = new Map<SimNpc, Hunger>();
    private largeStyle: "spit" | "bolt" = "spit";
    private streak = 0;

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        spots: { small: Tile; large: Tile; tree: Tile },
        woodcuttingLevels: readonly number[],
        private readonly hooks: MuttadileHooks,
    ) {
        this.small = new SimNpc("npc.raids_dogodile_junior", spots.small, scaling.hitpoints(MUTTADILE_BASE_HP));
        this.large = new SimNpc("npc.raids_dogodile", spots.large, scaling.hitpoints(MUTTADILE_BASE_HP));
        const treeHp = Math.max(MIN_TREE_HP, woodcuttingLevels.reduce((a, b) => a + b, 0) * TREE_HP_PER_LEVEL);
        this.tree = new SimNpc("npc.raids_dogodile_meat_tree", spots.tree, treeHp);
        this.hunger.set(this.small, new Hunger());
        this.hunger.set(this.large, new Hunger());
    }

    get cleared(): boolean {
        return !this.small.alive && !this.large.alive;
    }

    eating(npc: SimNpc): boolean {
        return this.hunger.get(npc)!.eating;
    }

    meals(npc: SimNpc): number {
        return this.hunger.get(npc)!.meals;
    }

    /** Where [npc] is headed: the meat tree while it goes to eat, else nowhere in particular. */
    moveGoal(npc: SimNpc): Tile | null {
        return this.eating(npc) ? this.tree.tile : null;
    }

    attackable(npc: SimNpc): boolean {
        if (!npc.alive) return false;
        return npc !== this.large || this.largeUp;
    }

    tick(players: readonly SimPlayer[]): boolean {
        if (this.cleared) return true;
        const living = players.filter((p) => p.alive);
        this.ticks++;
        if (!this.largeUp && !this.small.alive) {
            this.largeUp = true;
            this.fx.anim(this.large, MUTTADILE_SEQ.emerge);
        }
        if (!this.largeUp && this.ticks % SUBMERGED_ATTACK_TICKS === 0) this.submergedMagic(living);
        for (const [npc, hunger] of this.hunger) {
            if (!npc.alive || (npc === this.large && !this.largeUp)) continue;
            this.tickHunger(npc, hunger);
        }
        return false;
    }

    hit(npc: SimNpc, rolled: number): number {
        if (!npc.alive || (npc === this.large && !this.largeUp)) return 0;
        const damage = Math.min(npc.hp, Math.max(0, rolled));
        npc.hp -= damage;
        return damage;
    }

    /** One swing of an axe at the tree; false once the tree is down. */
    chop(woodcutting: number): boolean {
        if (!this.tree.alive) return false;
        const chance = CHOP_MIN + Math.floor(((CHOP_MAX - CHOP_MIN) * (woodcutting - 1)) / (MAX_LEVEL - 1));
        if (this.fx.random.nextInt(100) >= chance) return true;
        const low = Math.max(1, Math.floor(woodcutting / 2) - 7);
        const high = Math.max(1, Math.floor(woodcutting / 2) + 3);
        this.tree.hp = Math.max(0, this.tree.hp - this.fx.roll(range(low, high)));
        if (!this.tree.alive) this.fx.message("The meat tree comes crashing down.");
        return true;
    }

    smallAttack(inMelee: boolean): SmallAttack {
        return inMelee ? "bite" : "spit";
    }

    /**
     * In melee range: bite twice as often as stomp. From a distance: keep to spit or bolt for at
     * least three attacks, then switch one time in two.
     */
    largeAttack(inMelee: boolean): LargeAttack {
        if (inMelee) return this.fx.random.nextInt(BITE_WEIGHT + STOMP_WEIGHT) < BITE_WEIGHT ? "bite" : "stomp";
        const style = this.largeStyle;
        this.streak = Math.min(MIN_STREAK, this.streak + 1);
        if (this.streak >= MIN_STREAK && this.fx.random.nextInt(SWITCH_ONE_IN) === 0) {
            this.largeStyle = style === "spit" ? "bolt" : "spit";
            this.streak = 0;
        }
        return style;
    }

    private submergedMagic(players: SimPlayer[]) {
        for (const p of players) {
            if (this.fx.random.nextInt(SUBMERGED_ONE_IN) !== 0 || !this.hooks.canSee(p)) continue;
            this.fx.projectile(this.large, p, SUBMERGED_SPOT, SUBMERGED_HIT_DELAY, MUTTADILE);
            const rolled = this.fx.roll(range(0, SUBMERGED_MAX));
            const damage = p.protects("magic") ? Math.floor(rolled * PRAYED_MISSILE_FACTOR) : rolled;
            this.fx.hazard(p, damage, SUBMERGED_HIT_DELAY, "Submerged magic", "magic");
        }
    }

    private tickHunger(npc: SimNpc, hunger: Hunger) {
        const size = npc === this.large ? LARGE_SIZE : SMALL_SIZE;
        if (!hunger.eating) {
            if (!this.tree.alive || hunger.gaveUp || hunger.meals >= MAX_MEALS || npc.hp * 2 >= npc.maxHp) return;
            hunger.eating = true;
            hunger.waited = 0;
            return;
        }
        hunger.waited++;
        const reached = footprintGap(npc.tile, size, this.tree.tile, TREE_SIZE) <= 1;
        if (this.tree.alive && reached) {
            this.fx.anim(npc, MUTTADILE_SEQ.eat);
            npc.heal(Math.floor((npc.maxHp * EAT_PERCENT) / 100));
            hunger.meals++;
        }
        if (!this.tree.alive || reached || hunger.waited > GIVE_UP_TICKS) {
            if (!reached) hunger.gaveUp = true;
            hunger.eating = false;
        }
    }
}
