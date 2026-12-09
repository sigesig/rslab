import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "toa",
    name: "Tombs of Amascut",
    kind: "raid",
    area: "Kharidian Desert",
    blurb: "Solo raid with invocations: four paths of puzzle and boss, then the Wardens.",
    styles: ["melee", "ranged", "magic"],
    tier: 5,
    icon: "TOMBS_OF_AMASCUT",
    status: "ready",
    order: 2,
    query: "room=wardens",
    loop: [
        { label: "Puzzle" },
        { label: "Path boss", kind: "melee" },
        { label: "×4 paths", kind: "phase" },
        { label: "Wardens", kind: "magic" },
    ],
    rooms: [
        { name: "Solo raid", query: "toa={seed}" },
        { name: "Path of Scabaras", query: "room=scabaras" },
        { name: "Kephri", query: "room=kephri" },
        { name: "Path of Apmeken", query: "room=apmeken" },
        { name: "Ba-Ba", query: "room=baba" },
        { name: "Path of Crondis", query: "room=crondis" },
        { name: "Zebak", query: "room=zebak" },
        { name: "Path of Het", query: "room=het" },
        { name: "Akkha", query: "room=akkha" },
        { name: "The Wardens", query: "room=wardens" },
        { name: "Wardens phase 3", query: "room=wardensFinal" },
    ],
};
