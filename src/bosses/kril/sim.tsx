import { gwdSim } from "../../boss-kit/gwd/sim";
import { KRIL_CHAMBER } from "./chamber";

export default gwdSim({
    chamber: KRIL_CHAMBER,
    pray: () => "melee",
    tip: "Protect from Melee with high magic defence (wiki). Keep hitpoints up: YARRRRRRR! is a 35-49 smash through prayer that halves your prayer points.",
});
