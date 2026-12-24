import type { Protection } from "../../core/actors.js";
import { DrillRun, DrillTick, Round, missedStyles, refill } from "../../core/drills.js";
import { CerberusFight, SOULS_BELOW, SOULS_EVERY } from "./cerberus.js";

const TRIPLE_HITS = 3;
const SOULS = 3;

/** Her opening triple attack, over and over. */
export class TripleAttack implements DrillRun {
    private checks: { protection: Protection; prayed: boolean }[] = [];

    constructor(private readonly fight: CerberusFight) {}

    tick(seen: DrillTick): Round[] {
        const { fight } = this;
        if (fight.state !== "fighting") {
            this.checks = [];
            return [];
        }
        refill(fight.boss);
        fight.attacks = 0;
        this.checks.push(...seen.checks);
        if (this.checks.length < TRIPLE_HITS) return [];
        const missed = this.checks.splice(0, TRIPLE_HITS).filter((check) => !check.prayed);
        return [{ ok: missed.length === 0, note: missed.length === 0 ? "All three blocked" : missedStyles(missed.map((check) => check.protection)) }];
    }
}

/** A howl every other attack, with her own attack in between as in the fight. */
export class Souls implements DrillRun {
    private total = 0;
    private prayed = 0;

    constructor(private readonly fight: CerberusFight) {}

    tick(): Round[] {
        const { fight } = this;
        if (fight.state !== "fighting") return [];
        fight.boss.hp = SOULS_BELOW - 1;
        const out: Round[] = [];
        if (fight.soulsTotal - this.total >= SOULS) {
            const prayed = fight.soulsPrayed - this.prayed;
            this.total = fight.soulsTotal;
            this.prayed = fight.soulsPrayed;
            fight.lastSpecial = null;
            out.push({ ok: prayed === SOULS, note: `${prayed} of ${SOULS} souls blocked` });
        }
        if (fight.lastSpecial !== "souls") fight.attacks = SOULS_EVERY - 1;
        return out;
    }
}
