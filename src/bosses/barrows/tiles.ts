import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import barrows from "./tiles/barrows.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-barrows",
        name: "Mounds and dig spots",
        where: "on the hills",
        hint: "Dig spots numbered for the fastest rotation in red (Dharok, Ahrim, Verac, Torag, Karil, Guthan) and a Dharok-first one in yellow, plus brown path tiles",
        source: wikiSource("Barrows"),
        markers: barrows as GroundMarker[],
    },
];
