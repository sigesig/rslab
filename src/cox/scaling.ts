/**
 * How hard one raid's monsters are: the highest combat level in the party sets offence (scaled for
 * a maxed player at 126) and party size sets hitpoints and defence. Port of CoxScaling.kt.
 */
export class CoxScaling {
    constructor(
        readonly partySize: number,
        readonly highestCombat: number,
    ) {}

    get combatFactor(): number {
        return Math.min(MAX_COMBAT, Math.max(MIN_COMBAT, this.highestCombat)) / MAX_COMBAT;
    }

    hitpoints(base: number): number {
        const extra = Math.max(0, this.partySize - 1);
        return Math.max(1, Math.floor(base * this.combatFactor * (1 + HP_PER_PLAYER * extra)));
    }

    offence(base: number): number {
        return Math.max(1, Math.floor(base * this.combatFactor));
    }

    defence(base: number): number {
        const extra = Math.max(0, this.partySize - 1);
        return Math.max(1, Math.floor(base * this.combatFactor * (1 + DEFENCE_PER_PLAYER * extra)));
    }

    static readonly SOLO_MAXED = new CoxScaling(1, 126);
}

const MIN_COMBAT = 3;
const MAX_COMBAT = 126;
const HP_PER_PLAYER = 0.5;
const DEFENCE_PER_PLAYER = 0.01;
