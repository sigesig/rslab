import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import bowfa from "./tiles/bowfa-no-stamina.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-zilyana-bowfa",
        name: "Bow of Faerdhinen, no stamina",
        hint: "Attack on red tiles, walk the yellow ones; green tiles start the first kill, black is her spawn",
        source: wikiSource("Commander Zilyana Bowfa No Stamina"),
        markers: bowfa as GroundMarker[],
    },
];
