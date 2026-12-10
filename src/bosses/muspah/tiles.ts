import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import muspah from "./tiles/phantom-muspah.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-muspah",
        name: "Muspah tiles",
        hint: "Muspah's 5x5 square outlined, plus the tile that's safe from ranged during the smoke and a secondary one",
        source: wikiSource("Phantom Muspah"),
        markers: muspah as GroundMarker[],
    },
];
