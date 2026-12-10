import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import zuk from "./tiles/zuk-safespots.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-zuk-safespots",
        name: "Zuk safespots",
        hint: "Pre-enrage safespots along the north edge in green; red tiles have no line of sight and drag you off the shield",
        source: wikiSource("Inferno Zuk Safespots"),
        markers: zuk as GroundMarker[],
    },
];
