import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile } from "../../core/tile.js";

export const GUARDIAN_SIZE = 2;
/** Dragon pickaxe's level: stronger pickaxes are capped to dragon's damage. */
export const MAX_PICKAXE_LEVEL = 61;

export type GuardianAttack = "cleave" | "stomp";

const CLEAVE_WEIGHT = 3;
const STOMP_WEIGHT = 1;
const STOMP_MIN = 10;
const STOMP_MAX = 30;
const ROCK_DELAY = 2;
const ROCK_SPOT = "spotanim.rockfall";
const HP_BASE = 151;
/** Wiki (Mod Ash): Guardians regenerate 1 every 8 ticks, not the usual 100. */
export const GUARDIAN_REGEN_TICKS = 8;
export const GUARDIAN_ATTACK_SPEED = 4;
/** Wiki (Flinching): a hitsplat on an npc out of combat holds its retaliation for half its attack speed. */
export const RETALIATION_DELAY = Math.floor(GUARDIAN_ATTACK_SPEED / 2);
/** Wiki (Flinching): ticks an npc stays in combat once its target is out of reach. */
export const IN_COMBAT_TICKS = 8;
/** Guess: the wiki only says "moderate damage" for the shove out of the passage. */
const SHOVE_MIN = 5;
const SHOVE_MAX = 15;

/** The wiki's (Mod Ash) damage modifier for a pickaxe hit on a Guardian. */
export function guardianDamage(rolled: number, mining: number, pickaxeLevel: number): number {
    return Math.floor((rolled * (50 + mining + Math.min(pickaxeLevel, MAX_PICKAXE_LEVEL))) / 150);
}

/** The wiki's Guardian hitpoints: 151 x (1 + team / 2) + average mining x team. */
export function guardianHitpoints(teamSize: number, miningLevels: readonly number[]): number {
    const team = Math.max(1, teamSize);
    const average = miningLevels.length ? Math.floor(miningLevels.reduce((a, b) => a + b, 0) / miningLevels.length) : 1;
    return HP_BASE * (1 + Math.floor(team / 2)) + average * team;
}

/**
 * One Guardian's attack clock and in-combat timer, the rules flinching works against (wiki Flinching):
 * it swings at whoever is beside it when its clock is ready; a hit while it is out of combat holds its
 * reply for [RETALIATION_DELAY] ticks; once its target is out of reach for [IN_COMBAT_TICKS] ticks it
 * is out of combat again. So hit it, step back before the reply, and come back when it calms down.
 */
export class GuardianClock {
    /** Ticks until it can swing again. */
    delay = 0;
    private idle = IN_COMBAT_TICKS;

    get inCombat(): boolean {
        return this.idle < IN_COMBAT_TICKS;
    }

    /** A hitsplat landed on it. */
    hit() {
        if (!this.inCombat) this.delay = Math.max(this.delay, RETALIATION_DELAY);
        this.idle = 0;
    }

    /** One tick; true when it swings at its target, which is in reach when [inReach]. */
    tick(inReach: boolean): boolean {
        let swing = false;
        if (this.delay === 0) {
            if (inReach) {
                this.delay = GUARDIAN_ATTACK_SPEED;
                this.idle = 0;
                swing = true;
            } else if (this.idle < IN_COMBAT_TICKS) this.idle++;
        }
        if (this.delay > 0) this.delay--;
        return swing;
    }
}

/**
 * Two statues either side of the passage they guard; only pickaxes hurt them. They cleave whoever
 * stands beside them and now and then stomp: a rock falls on the 3x3 round the tile their target
 * stood on two ticks later, so stepping off dodges it. They heal 1 every [GUARDIAN_REGEN_TICKS] ticks
 * and shove anyone walking into the passage back out. Port of GuardiansRoom and StoneGuardians in
 * content/raids/cox.
 */
export class GuardianFight {
    readonly guardians: SimNpc[];

    constructor(
        private readonly fx: Fx,
        spots: readonly Tile[],
        teamSize: number,
        miningLevels: readonly number[],
    ) {
        const hp = guardianHitpoints(teamSize, miningLevels);
        const types = ["npc.raids_stoneguardians_left", "npc.raids_stoneguardians_right"];
        this.guardians = spots.map((spot, i) => new SimNpc(types[i % types.length], spot, hp));
    }

    private ticks = 0;

    get cleared(): boolean {
        return this.guardians.every((g) => !g.alive);
    }

    /** A landing hit: [pickaxeLevel] is null for anything that isn't a pickaxe, which does nothing. */
    hit(npc: SimNpc, rolled: number, mining: number, pickaxeLevel: number | null): number {
        if (!npc.alive || pickaxeLevel === null) return 0;
        const damage = Math.min(npc.hp, guardianDamage(Math.max(0, rolled), mining, pickaxeLevel));
        npc.hp -= damage;
        return damage;
    }

    /** Regeneration: every living Guardian below full heals 1 each [GUARDIAN_REGEN_TICKS] ticks. */
    tick() {
        if (++this.ticks % GUARDIAN_REGEN_TICKS !== 0) return;
        for (const g of this.guardians) if (g.alive && g.hp < g.maxHp) g.hp++;
    }

    /** A Guardian knocks [player] out of the passage to [to] while either still stands; true when it did. */
    shove(player: SimPlayer, to: Tile): boolean {
        if (this.cleared || !player.alive) return false;
        this.fx.teleport(player, { ...to });
        this.fx.hazard(player, this.fx.roll(range(SHOVE_MIN, SHOVE_MAX)), 0, "Shoved back");
        return true;
    }

    chooseAttack(): GuardianAttack {
        return this.fx.random.nextInt(CLEAVE_WEIGHT + STOMP_WEIGHT) < CLEAVE_WEIGHT ? "cleave" : "stomp";
    }

    /** Drops a rock on [at]; whoever is within one tile of it when it lands is hit. */
    stomp(at: Tile, player: SimPlayer) {
        this.fx.spot(ROCK_SPOT, at);
        this.fx.later(ROCK_DELAY, () => {
            if (!player.alive) return;
            if (Math.max(Math.abs(player.tile.x - at.x), Math.abs(player.tile.z - at.z)) > 1) return;
            this.fx.hazard(player, this.fx.roll(range(STOMP_MIN, STOMP_MAX)), 0, "Falling rock");
        });
    }
}
