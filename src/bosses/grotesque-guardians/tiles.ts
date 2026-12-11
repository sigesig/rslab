import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import wiki from "./tiles/grotesque-guardians.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-guardians",
        name: "Wiki markers",
        hint: "Nine grey tiles from the wiki, two apart, along the north and west edges of the roof",
        source: wikiSource("Grotesque Guardians"),
        markers: wiki as GroundMarker[],
    },
];
