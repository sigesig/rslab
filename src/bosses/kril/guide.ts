import type { GuideStep } from "../../site/guide";

/** K'ril Tsutsaroth, step by step (OSRS Wiki: K'ril Tsutsaroth, K'ril Tsutsaroth/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Fight starts",
        act: "Protect from Melee",
        pray: "melee",
        note: "His swings hit up to 46. Fight him in high magic defence.",
        shot: { query: "seed=1", tick: 12, attack: true },
    },
    {
        see: "Swords slam down",
        act: "Keep Melee on",
        pray: "melee",
        note: "The shock wave hits 10-30, only while you're beside him.",
        shot: { query: "seed=1", tick: 46, after: 300, attack: true },
    },
    {
        see: "YARRRRRRR!",
        act: "Eat and restore prayer",
        note: "35-49 through prayer, and half your prayer points gone. Only while you pray Melee.",
    },
    {
        see: "K'ril dead",
        act: "Pray per bodyguard",
        note: "Magic for Balfrug, Missiles for Zakl'n, Melee for Tstanon.",
    },
];
