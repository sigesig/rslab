import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import rockblock from "./tiles/doom-rockblock.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-doom-rockblock",
        name: "Rockblock",
        hint: "Wait on a green tile for a rock throw, then step to the white/pink tile as the rock dips: the rock lands where the Doom's centre will be for its car slam (delve 5+)",
        source: wikiSource("Doom Rockblock"),
        markers: rockblock as GroundMarker[],
    },
];
