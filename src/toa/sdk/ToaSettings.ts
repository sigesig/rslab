import { Invocations } from "../invocations.js";
import { QUIET_PRAYERS_LEAK, ToaScaling } from "../scaling.js";

/**
 * The raid's invocations and the room's path level, from the page address: `inv=` a comma list of
 * invocation keys (see src/toa/invocations.ts), `path=` the path level of a single room.
 */
export function toaSettings(search = typeof location === "undefined" ? "" : location.search) {
    const params = new URLSearchParams(search);
    const invocations = new Invocations((params.get("inv") ?? "").split(",").filter(Boolean));
    const path = Math.max(0, Math.min(6, Number(params.get("path") ?? 0) || 0));
    return { invocations, scaling: new ToaScaling(invocations.raidLevel, path, 1, invocations.has("quiet_prayers") ? QUIET_PRAYERS_LEAK : 0) };
}
