import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import alchemical from "./tiles/alchemical-hydra.json";
import route from "./tiles/hydra.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-hydra-vents",
        name: "Vent route",
        hint: "Five numbered tiles from the wiki's fight overview, in green, blue and red, plus two marked tiles in the west",
        source: wikiSource("Alchemical Hydra"),
        markers: alchemical as GroundMarker[],
    },
    {
        id: "wiki-hydra-route",
        name: "Start to end route",
        hint: "A second community route through the room, from the Start tile to the End tile",
        source: wikiSource("Hydra"),
        markers: route as GroundMarker[],
    },
];
