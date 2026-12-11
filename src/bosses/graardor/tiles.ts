import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import altarDoor from "./tiles/altar-door.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-graardor-altar-door",
        name: "Altar-door",
        hint: "Shoot on A (red) going north, D (green) going south; west row for the first kill, middle row after",
        source: wikiSource("General Graardor altar-door"),
        markers: altarDoor as GroundMarker[],
    },
];
