import type { GroundMarker, TilePack } from "../../core/tilePacks";
import { wikiSource } from "../../core/tilePacks";
import donofly from "./tiles/yama-donofly.json";
import godfly from "./tiles/yama-godfly.json";
import robospear from "./tiles/yama-robospear.json";
import mageContract from "./tiles/yama-mage-contract.json";

export const TILE_PACKS: TilePack[] = [
    {
        id: "wiki-yama-donofly",
        name: "Donofly (melee P3)",
        hint: "Phase 3 melee cycle: run tiles 1 to 5, attacking from each; the pattern dodges every shadow wave and crash",
        source: wikiSource("Yama Donofly"),
        markers: donofly as GroundMarker[],
    },
    {
        id: "wiki-yama-godfly",
        name: "Godfly (melee P3)",
        hint: "Phase 3 melee: stand in front of Yama, step out of reach as he attacks, dodge crashes by the fireball pattern",
        source: wikiSource("Yama Godfly"),
        markers: godfly as GroundMarker[],
    },
    {
        id: "wiki-yama-robospear",
        name: "RoboSpear (advanced)",
        hint: "Blue moon spear cycle: numbered tiles as he chases you round, P is where to stand",
        source: wikiSource("Yama RoboSpear"),
        markers: robospear as GroundMarker[],
    },
    {
        id: "wiki-yama-mage",
        name: "Magic contract tiles",
        hint: "Where to stand with magic in phase 3",
        source: wikiSource("Yama mage contract"),
        markers: mageContract as GroundMarker[],
    },
];
