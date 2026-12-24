import { DrillRun, Round, refill } from "../../core/drills.js";
import { LeviathanFight } from "./leviathan.js";

/** The seven volleys in order, without it ever enraging. */
export class Volleys implements DrillRun {
    private volley = 0;
    private blocked = 0;
    private landed = 0;

    constructor(private readonly fight: LeviathanFight) {}

    tick(): Round[] {
        const { fight } = this;
        refill(fight.boss);
        if (fight.volleys === this.volley) return [];
        this.volley = fight.volleys;
        const blocked = fight.orbsBlocked - this.blocked;
        const landed = fight.orbsLanded - this.landed;
        this.blocked = fight.orbsBlocked;
        this.landed = fight.orbsLanded;
        if (blocked + landed === 0) return [];
        return [{ ok: landed === 0, note: `${blocked} of ${blocked + landed} orbs blocked`, points: blocked }];
    }
}
