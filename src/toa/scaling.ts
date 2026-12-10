/**
 * How hard one ToA room is: raid level (the sum of the invocations), the room's path level and the
 * party size set npc hitpoints, max hits and accuracy. Port of ToaCombatant.kt / ToaRaid.kt.
 */
export class ToaScaling {
    constructor(
        readonly raidLevel: number,
        readonly pathLevel = 0,
        readonly partySize = 1,
        /** Share of a prayed hit that still lands (Quiet Prayers: 10%). */
        readonly prayerLeak = 0,
    ) {}

    /** [damage] after a protection prayer that lets [factor] of it through, plus the raid's prayer leak. */
    prayed(damage: number, factor = 0): number {
        return Math.floor(damage * Math.min(1, factor + this.prayerLeak) + 1e-9);
    }

    private get path(): number {
        return Math.min(MAX_PATH_LEVEL, Math.max(0, this.pathLevel));
    }

    /** Scaled hitpoints for an npc of [base] hitpoints; [pathScaled] false for npcs the path level skips. */
    hitpoints(base: number, pathScaled = true, raidHpFactor = 1): number {
        const raidPercent = Math.trunc(((this.raidLevel * RAID_HP_PERCENT_PER_10_LEVELS) / 10) * raidHpFactor);
        let hp = base + Math.trunc((base * raidPercent) / 100);
        const path = pathScaled ? this.path : 0;
        if (path > 0) hp = Math.trunc((hp * (100 + PATH_HP_PERCENT_BASE + PATH_HP_PERCENT_EACH * path)) / 100);
        const size = Math.min(MAX_PARTY_SIZE, Math.max(1, this.partySize));
        if (size > 1) {
            let tenths = size === 2 ? TEAM_HP_TENTHS_SECOND : TEAM_HP_TENTHS_SECOND * 2;
            if (size > 3) tenths += TEAM_HP_TENTHS_REST * (size - 3);
            hp = Math.trunc((hp * (10 + tenths)) / 10);
        }
        if (hp <= HP_ROUND_FIVE_ABOVE) return hp;
        const step = hp > HP_ROUND_TEN_ABOVE ? 10 : 5;
        return Math.trunc((hp + Math.trunc(step / 2)) / step) * step;
    }

    /** Multiplier on npc max hits: raid level, then path level on top. */
    damageFactor(pathScaled = true): number {
        const path = pathScaled ? this.path : 0;
        const pathFactor = path > 0 ? PATH_LEVEL_FIRST + (path - 1) * PATH_LEVEL_EACH : 0;
        return Math.min(MAX_DAMAGE_FACTOR, 1 + this.raidLevel * RAID_LEVEL_FACTOR + pathFactor);
    }

    maxHit(base: number, pathScaled = true): number {
        return Math.floor(base * this.damageFactor(pathScaled));
    }

    /** Raid-wide multiplier on room hazards (blasts, orbs), which the path level doesn't touch. */
    get hazardFactor(): number {
        return Math.min(MAX_DAMAGE_FACTOR, 1 + this.raidLevel * RAID_LEVEL_FACTOR);
    }

    /** A hazard's damage range: [base] scaled by the raid level, up to [spread] more. */
    hazard(base: number, spread: number): { min: number; max: number } {
        const min = Math.floor(base * this.hazardFactor);
        return { min, max: min + spread };
    }

    /** The npc attack roll multiplier: x(250 + raid level) / 250. */
    get accuracyFactor(): number {
        return (RAID_ROLL_DIVISOR + this.raidLevel) / RAID_ROLL_DIVISOR;
    }

    /**
     * An attack level that gives the engine's roll ((level + 9) x (bonus + 64)) the raid's extra
     * accuracy, so the engine's own accuracy maths applies it.
     */
    attackLevel(level: number): number {
        return Math.round((level + 9) * this.accuracyFactor - 9);
    }

    withPath(pathLevel: number): ToaScaling {
        return new ToaScaling(this.raidLevel, pathLevel, this.partySize, this.prayerLeak);
    }

    get mode(): "Entry" | "Normal" | "Expert" {
        return this.raidLevel >= 300 ? "Expert" : this.raidLevel >= 150 ? "Normal" : "Entry";
    }
}

const RAID_LEVEL_FACTOR = 0.004;
export const QUIET_PRAYERS_LEAK = 0.1;
const RAID_ROLL_DIVISOR = 250;
const PATH_LEVEL_FIRST = 0.08;
const PATH_LEVEL_EACH = 0.05;
export const MAX_PATH_LEVEL = 6;
const MAX_DAMAGE_FACTOR = 2.5;
const RAID_HP_PERCENT_PER_10_LEVELS = 4;
const PATH_HP_PERCENT_BASE = 3;
const PATH_HP_PERCENT_EACH = 5;
const MAX_PARTY_SIZE = 8;
const TEAM_HP_TENTHS_SECOND = 9;
const TEAM_HP_TENTHS_REST = 6;
const HP_ROUND_TEN_ABOVE = 300;
const HP_ROUND_FIVE_ABOVE = 100;
