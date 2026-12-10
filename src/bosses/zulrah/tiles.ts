import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import zulrah from "./tiles/zulrah.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-zulrah",
        name: "Phase stands",
        hint: "The five tiles the wiki's rotation chart runs you between (camera facing south lines up with the chart)",
        source: wikiSource("Zulrah"),
        markers: zulrah as GroundMarker[],
    },
];
