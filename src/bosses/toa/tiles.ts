import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import butterfly3t from "./tiles/akkha-butterfly-3t.json";
import butterfly4t from "./tiles/akkha-butterfly-4t.json";
import butterfly5t from "./tiles/akkha-butterfly-5t.json";

const AKKHA = "Butterfly method: run circles in each quadrant while Akkha is in melee form so he never gets a hit in (he can't attack diagonally)";

export const TILE_PACKS: TilePack[] = [
    { id: "wiki-akkha-3t", name: "Akkha butterfly (3t weapon)", hint: AKKHA, room: "akkha", source: wikiSource("Akkha Butterfly 3t"), markers: butterfly3t as GroundMarker[] },
    { id: "wiki-akkha-4t", name: "Akkha butterfly (4t weapon)", hint: `${AKKHA}; attack, clockwise and counterclockwise tiles labelled`, room: "akkha", source: wikiSource("Akkha Butterfly 4t"), markers: butterfly4t as GroundMarker[] },
    { id: "wiki-akkha-5t", name: "Akkha butterfly (5t weapon)", hint: AKKHA, room: "akkha", source: wikiSource("Akkha Butterfly 5t"), markers: butterfly5t as GroundMarker[] },
];
