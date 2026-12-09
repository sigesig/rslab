import { Karambwan, Shark, loadLoadoutRegistry } from "osrs-sdk";
import { gv } from "../../../assets";
import "../../../cox/sdk/RaidItems";

/** The SDK's shark, under its cache id so a loadout can carry it. */
export class CachedShark extends Shark {
    override get cacheItemId() {
        return gv("obj.shark");
    }
}

/** The SDK's karambwan (combo food), under its cache id. */
export class CachedKarambwan extends Karambwan {
    override get cacheItemId() {
        return gv("obj.tbwt_cooked_karambwan");
    }
}

void loadLoadoutRegistry().then((registry) => {
    for (const item of [new CachedShark(), new CachedKarambwan()]) registry.set(item.cacheItemId, item);
});
