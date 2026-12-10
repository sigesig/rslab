import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import colosseum from "./tiles/colosseum.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-colosseum",
        name: "Colosseum tiles",
        hint: "Wave start tiles (NW and SW pillar), A/B offtick tiles, deadzones, Sol's solar flare paths, destack, jaguar trap, shaman stall and drag tiles",
        source: wikiSource("Colosseum"),
        markers: colosseum as GroundMarker[],
    },
];
