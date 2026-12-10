import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import huey from "./tiles/hueycoatl.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-hueycoatl",
        name: "Hueycoatl tiles",
        hint: "Twelve tiles from the wiki's fight overview, with the two safespots labelled",
        source: wikiSource("The Hueycoatl"),
        markers: huey as GroundMarker[],
    },
];
