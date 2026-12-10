import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import airplane from "./tiles/airplane.json";
import jad from "./tiles/jad.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-jad",
        name: "Safespots and lures",
        hint: "Three labelled safespots and the lure tiles that pull waves into them",
        source: wikiSource("Jad"),
        markers: jad as GroundMarker[],
    },
    {
        id: "wiki-airplane",
        name: "Airplane method",
        hint: "The airplane tile with five numbered tiles beside it, four numbered lure tiles and the Jad tile (JT)",
        source: wikiSource("Airplanefightcave"),
        markers: airplane as GroundMarker[],
    },
];
