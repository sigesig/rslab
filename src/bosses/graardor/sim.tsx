import { beside } from "../../cox/sdk/MonsterMob";
import { gwdSim } from "../../boss-kit/gwd/sim";
import { CHAMBER } from "./graardor";

/** Wiki: tanking beside him, Protect from Melee; kiting at range (altar-door), Protect from Missiles. */
export default gwdSim({
    chamber: CHAMBER,
    pray: (c) => {
        const mob = c.general.mob;
        return mob && beside(mob, c.player) ? "melee" : "ranged";
    },
    tip: "He swings every 6 ticks, only from beside you. With a 4-tick weapon: two hits, then step under or away.",
});
