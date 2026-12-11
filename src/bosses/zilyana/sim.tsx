import { gwdSim } from "../../boss-kit/gwd/sim";
import { CHAMBER } from "./zilyana";

/** Wiki: ranging, keep Protect from Magic up and keep moving; she only attacks from beside you. */
export default gwdSim({
    chamber: CHAMBER,
    pray: () => "magic",
    tip: "Attack, then step away before her next swing: she only hits from beside you, every 2 ticks.",
});
