import { gwdSim } from "../../boss-kit/gwd/sim";
import { KREE_CHAMBER } from "./chamber";

export default gwdSim({
    chamber: KREE_CHAMBER,
    pray: () => "ranged",
    tip: "Protect from Missiles: his grey tornado hits up to 69 and throws you back a tile. Stand in a corner so he can't push you.",
});
