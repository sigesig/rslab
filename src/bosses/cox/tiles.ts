import type { GroundMarker, TilePack } from "../../core/tilePacks";
import olm from "./tiles/olm-safespots.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-olm-safespots",
        name: "Olm head-turn spots",
        hint: "Spots 1 to 8 from the wiki's Perfect Olm guide: 1 and 8 turn the head right, 4 and 5 turn it left",
        room: "olm",
        source: { label: "OSRS Wiki, Perfect Olm (Solo)", url: "https://oldschool.runescape.wiki/w/Perfect_Olm_(Solo)" },
        markers: olm as GroundMarker[],
    },
];
