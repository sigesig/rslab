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
 * Two statues that only pickaxes hurt. They cleave whoever stands beside them and now and then stomp:
 * a rock falls on the 3x3 round the tile their target stood on two ticks later, so stepping off
 * dodges it. Port of GuardiansRoom and StoneGuardians in content/raids/cox.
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

    chooseAttack(): GuardianAttack {
        return this.fx.random.nextInt(CLEAVE_WEIGHT + STOMP_WEIGHT) < CLEAVE_WEIGHT ? "cleave" : "stomp";
    }

    /** Drops a rock on [at]; whoever is within one tile of it when it lands is hit. */
    stomp(at: Tile, player: SimPlayer) {
        this.fx.spot(ROCK_SPOT, at);
        this.fx.later(ROCK_DELAY, () => {
            if (!player.alive) return;
            if (Math.max(Math.abs(player.tile.x - at.x), Math.abs(player.tile.z - at.z)) > 1) return;
            this.fx.hazard(player, this.fx.roll(range(STOMP_MIN, STOMP_MAX)));
        });
    }
}
