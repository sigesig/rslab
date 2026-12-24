import { Player, PrayerGroups } from "osrs-sdk";

/** What each prayer adds to Defence, and to Magic when it resists a magic attack (wiki, percent). */
const DEFENCE_PRAYERS: Record<string, { defence: number; magic?: number }> = {
    "Thick Skin": { defence: 5 },
    "Rock Skin": { defence: 10 },
    "Steel Skin": { defence: 15 },
    Chivalry: { defence: 20 },
    Piety: { defence: 25 },
    Rigour: { defence: 25 },
    Augury: { defence: 25, magic: 25 },
};

/**
 * The chance a monster's magic or ranged attack gets through the player's defence (wiki, Damage per second): against
 * magic the player's Magic level counts for 70% and Defence for 30%.
 */
export function npcHitChance(level: number, bonus: number, style: "magic" | "ranged", player: Player): number {
    const boost = DEFENCE_PRAYERS[player.prayerController?.matchGroup(PrayerGroups.DEFENCE)?.name ?? ""];
    const raised = (base: number, percent = 0) => Math.floor((base * (100 + percent)) / 100);
    const defence = raised(player.currentStats.defence, boost?.defence) + 8;
    const resisting = style === "ranged" ? defence : Math.floor((raised(player.currentStats.magic, boost?.magic) * 7) / 10) + Math.floor((defence * 3) / 10);
    return hitChance((level + 9) * (bonus + 64), resisting * (player.bonuses.defence[style === "ranged" ? "range" : "magic"] + 64));
}

const hitChance = (attack: number, defence: number): number =>
    attack > defence ? 1 - (defence + 2) / (2 * (attack + 1)) : attack / (2 * (Math.max(0, defence) + 1));
