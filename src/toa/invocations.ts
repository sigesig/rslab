/** Invocation categories, in the cache table's order (ToaInvocation.kt). */
export type InvocationCategory =
    | "attempts"
    | "timeLimit"
    | "helpfulSpirit"
    | "pathLevel"
    | "prayer"
    | "restoration"
    | "paths"
    | "akkha"
    | "kephri"
    | "zebak"
    | "baba"
    | "wardens";

export interface Invocation {
    readonly key: string;
    readonly name: string;
    readonly category: InvocationCategory;
    readonly level: number;
    readonly prerequisite?: string;
}

const inv = (key: string, name: string, category: InvocationCategory, level: number, prerequisite?: string): Invocation => ({
    key,
    name,
    category,
    level,
    prerequisite,
});

/** The lobby's category titles, in its order. */
export const CATEGORY_NAMES: Record<InvocationCategory, string> = {
    attempts: "Attempts",
    timeLimit: "Time Limit",
    helpfulSpirit: "Helpful Spirit",
    paths: "Walk the Path",
    pathLevel: "Path Level",
    prayer: "Prayer",
    restoration: "Restoration",
    kephri: "Kephri",
    zebak: "Zebak",
    akkha: "Akkha",
    baba: "Ba-Ba",
    wardens: "The Wardens",
};

/** Every invocation the lobby offers (ToaInvocationsTable.kt; the event-only Blazing Tombs left out). */
export const INVOCATIONS: readonly Invocation[] = [
    inv("try_again", "Try Again", "attempts", 5),
    inv("persistence", "Persistence", "attempts", 10),
    inv("softcore_run", "Softcore Run", "attempts", 15),
    inv("hardcore_run", "Hardcore Run", "attempts", 25),
    inv("walk_for_it", "Walk for It", "timeLimit", 10),
    inv("jog_for_it", "Jog for It", "timeLimit", 15),
    inv("run_for_it", "Run for It", "timeLimit", 20),
    inv("sprint_for_it", "Sprint for It", "timeLimit", 25),
    inv("need_some_help", "Need Some Help?", "helpfulSpirit", 15),
    inv("need_less_help", "Need Less Help?", "helpfulSpirit", 25),
    inv("no_help_needed", "No Help Needed", "helpfulSpirit", 40),
    inv("walk_the_path", "Walk the Path", "paths", 50),
    inv("pathseeker", "Pathseeker", "pathLevel", 15),
    inv("pathfinder", "Pathfinder", "pathLevel", 40),
    inv("pathmaster", "Pathmaster", "pathLevel", 50),
    inv("quiet_prayers", "Quiet Prayers", "prayer", 20),
    inv("deadly_prayers", "Deadly Prayers", "prayer", 20),
    inv("on_a_diet", "On a Diet", "restoration", 15),
    inv("dehydration", "Dehydration", "restoration", 30),
    inv("overly_draining", "Overly Draining", "restoration", 15),
    inv("lively_larvae", "Lively Larvae", "kephri", 5),
    inv("more_overlords", "More Overlords", "kephri", 15),
    inv("blowing_mud", "Blowing Mud", "kephri", 10),
    inv("medic", "Medic!", "kephri", 15),
    inv("aerial_assault", "Aerial Assault", "kephri", 10),
    inv("not_just_a_head", "Not Just a Head", "zebak", 15),
    inv("arterial_spray", "Arterial Spray", "zebak", 10, "not_just_a_head"),
    inv("blood_thinners", "Blood Thinners", "zebak", 5, "not_just_a_head"),
    inv("upset_stomach", "Upset Stomach", "zebak", 15),
    inv("double_trouble", "Double Trouble", "akkha", 20),
    inv("keep_back", "Keep Back", "akkha", 10),
    inv("stay_vigilant", "Stay Vigilant", "akkha", 15),
    inv("feeling_special", "Feeling Special?", "akkha", 20),
    inv("mind_the_gap", "Mind the Gap!", "baba", 10),
    inv("gotta_have_faith", "Gotta Have Faith", "baba", 10),
    inv("jungle_japes", "Jungle Japes", "baba", 5),
    inv("shaking_things_up", "Shaking Things Up", "baba", 10),
    inv("boulderdash", "Boulderdash", "baba", 10),
    inv("ancient_haste", "Ancient Haste", "wardens", 10),
    inv("acceleration", "Acceleration", "wardens", 10),
    inv("penetration", "Penetration", "wardens", 10),
    inv("overclocked", "Overclocked", "wardens", 10),
    inv("overclocked_2", "Overclocked 2", "wardens", 10, "overclocked"),
    inv("insanity", "Insanity", "wardens", 50, "overclocked_2"),
];

/** What each invocation does, from the wiki's invocation table (Tombs of Amascut, Invocations and Raid Level). */
export const INVOCATION_EFFECTS: Record<string, string> = {
    try_again: "Ten attempts: a death in a room uses one, out of attempts ends the raid.",
    persistence: "Five attempts to complete the raid.",
    softcore_run: "Three attempts to complete the raid.",
    hardcore_run: "One attempt: die once and the raid is over.",
    walk_for_it: "40 minutes from the first path to the Wardens' death, or the raid level drops by 20.",
    jog_for_it: "35 minutes, or the raid level drops by 30.",
    run_for_it: "30 minutes, or the raid level drops by 40.",
    sprint_for_it: "25 minutes, or the raid level drops by 50.",
    need_some_help: "The Helpful Spirit offers 66% of its supplies (at least one of each kind).",
    need_less_help: "The Helpful Spirit offers 33% of its supplies.",
    no_help_needed: "The Helpful Spirit offers 10% of its supplies.",
    walk_the_path: "Finishing a path levels up other paths: two after the first, one after the second and third.",
    pathseeker: "Every path levels up once each time you enter the Nexus.",
    pathfinder: "Every path levels up twice each time you enter the Nexus.",
    pathmaster: "Every path levels up three times each time you enter the Nexus.",
    quiet_prayers: "Protection prayers are 10% less effective.",
    deadly_prayers: "Damage taken drains prayer by 20% of the damage.",
    on_a_diet: "No food in the raid; the spirit offers no silk dressings.",
    dehydration: "No potions that restore hitpoints (brews, nectar, ambrosia).",
    overly_draining: "Every special attack costs 100% energy (50% on liquid adrenaline).",
    lively_larvae: "Kephri's Mass Incubation launches 4 dark eggs instead of 2.",
    more_overlords: "One more scarab in each shield phase: a soldier, then a spitter.",
    blowing_mud: "Dung Strike hits two raiders. No effect solo.",
    medic: "Kephri summons healing swarms outside her shield phases, moving 50% slower.",
    aerial_assault: "Kephri's fireballs hit harder and cover 3x3; also her phantom in Wardens phase 3.",
    not_just_a_head: "Zebak casts blood magic: a blood barrage that heals him, or a chasing blood cloud.",
    arterial_spray: "Zebak's blood magic gets more range and heals more.",
    blood_thinners: "Three blood clouds instead of one.",
    upset_stomach: "Acid pools spread 5x5 instead of 3x3; jugs clear 3x3 instead of 5x5.",
    double_trouble: "Akkha uses two special attacks at once.",
    keep_back: "Akkha adds a melee hit to his ranged and magic attacks when you stand beside him.",
    stay_vigilant: "Akkha specials every 6 attacks instead of 7 and keeps his style if he hasn't attacked.",
    feeling_special: "Memory Blast gives 2 ticks to move; Trailing Orbs adds an orb in front of you.",
    mind_the_gap: "Ba-Ba's knockback at 66% and 33% throws you into the pit unless you stand north or south.",
    gotta_have_faith: "Sarcophagus blasts deal more damage the more prayer points you have left.",
    jungle_japes: "Baboons drop banana peels on death that damage and stun you.",
    shaking_things_up: "Ba-Ba's slam shockwave hits 5x5 instead of 3x3.",
    boulderdash: "Ba-Ba's rolling boulders spawn twice as fast.",
    ancient_haste: "Wardens phase 1: the obelisk charges faster.",
    acceleration: "Wardens phase 2: the Warden attacks faster and the obelisk charges faster.",
    penetration: "Wardens phase 2: obelisk specials hit harder, turn off overheads and lower Defence.",
    overclocked: "Wardens phase 3: slams every 5 ticks instead of 6.",
    overclocked_2: "Wardens phase 3: slams every 4 ticks.",
    insanity: "Wardens phase 3: slams every 3 ticks, less time on siphons, faster tile rips.",
};

/** Invocations that change nothing in a solo raid (the sims are solo). */
export const SOLO_NO_EFFECT: ReadonlySet<string> = new Set(["blowing_mud"]);

/** Categories where turning one on turns the others off (ToaPartyListScript SINGLE_SELECT_CATEGORIES). */
const SINGLE_SELECT: ReadonlySet<InvocationCategory> = new Set(["attempts", "timeLimit", "helpfulSpirit", "pathLevel"]);

const BY_KEY = new Map(INVOCATIONS.map((i) => [i.key, i]));

export const invocation = (key: string): Invocation => {
    const found = BY_KEY.get(key);
    if (!found) throw new Error(`Unknown invocation ${key}`);
    return found;
};

/** The party's invocation picks: the lobby's toggle rules and the raid level they add up to. */
export class Invocations {
    private readonly active = new Set<string>();

    /** Unknown keys (an old or hand-typed link) are skipped; keys apply in the lobby's order so prerequisites come first. */
    constructor(keys: Iterable<string> = []) {
        const wanted = new Set(keys);
        for (const i of INVOCATIONS) if (wanted.has(i.key)) this.toggle(i.key);
    }

    has(key: string): boolean {
        return this.active.has(key);
    }

    get keys(): string[] {
        return INVOCATIONS.filter((i) => this.active.has(i.key)).map((i) => i.key);
    }

    get raidLevel(): number {
        let level = 0;
        for (const key of this.active) level += invocation(key).level;
        return level;
    }

    /** Turns [key] on or off; false when its prerequisite isn't on. Off also drops what depends on it. */
    toggle(key: string): boolean {
        const picked = invocation(key);
        if (this.active.has(key)) {
            this.deactivate(picked);
            return true;
        }
        if (picked.prerequisite && !this.active.has(picked.prerequisite)) return false;
        if (SINGLE_SELECT.has(picked.category)) {
            for (const other of INVOCATIONS) if (other.category === picked.category) this.active.delete(other.key);
        }
        this.active.add(key);
        return true;
    }

    /** The path level every path starts at and gains per completed path (Pathseeker/finder/master). */
    get pathLevelStep(): number {
        if (this.has("pathmaster")) return 3;
        if (this.has("pathfinder")) return 2;
        if (this.has("pathseeker")) return 1;
        return 0;
    }

    /** Raid deaths allowed (attempts invocations, ToaRaid.permittedTeamDeaths); null for no limit. */
    get attempts(): number | null {
        return this.has("try_again") ? 10 : this.has("persistence") ? 5 : this.has("softcore_run") ? 3 : this.has("hardcore_run") ? 1 : null;
    }

    /** Minutes the raid must finish in (time limit invocations); null for no limit. */
    get timeLimitMinutes(): number | null {
        return this.has("walk_for_it") ? 40 : this.has("jog_for_it") ? 35 : this.has("run_for_it") ? 30 : this.has("sprint_for_it") ? 25 : null;
    }

    /** Raid levels lost when the time limit runs out (wiki). */
    get timeLimitPenalty(): number {
        return this.has("walk_for_it") ? 20 : this.has("jog_for_it") ? 30 : this.has("run_for_it") ? 40 : this.has("sprint_for_it") ? 50 : 0;
    }

    private deactivate(picked: Invocation) {
        for (const dependent of INVOCATIONS) if (dependent.prerequisite === picked.key && this.active.has(dependent.key)) this.deactivate(dependent);
        this.active.delete(picked.key);
    }
}

export interface InvocationPreset {
    readonly name: string;
    readonly keys: readonly string[];
}

const NORMAL_150 = [
    "persistence", "jog_for_it", "need_less_help",
    "lively_larvae", "more_overlords", "blowing_mud",
    "keep_back", "stay_vigilant",
    "mind_the_gap", "jungle_japes", "boulderdash",
    "ancient_haste", "overclocked",
];
const EXPERT_300 = [
    ...NORMAL_150,
    "pathfinder", "aerial_assault", "medic",
    "not_just_a_head", "blood_thinners", "upset_stomach",
    "double_trouble", "shaking_things_up", "acceleration", "penetration",
];
const ALL_IN_500 = [
    "try_again", "sprint_for_it", "no_help_needed", "walk_the_path", "pathmaster",
    "quiet_prayers", "deadly_prayers", "on_a_diet", "overly_draining",
    "lively_larvae", "more_overlords", "blowing_mud", "medic", "aerial_assault",
    "not_just_a_head", "arterial_spray", "blood_thinners", "upset_stomach",
    "double_trouble", "keep_back", "stay_vigilant", "feeling_special",
    "mind_the_gap", "gotta_have_faith", "jungle_japes", "shaking_things_up", "boulderdash",
    "ancient_haste", "acceleration", "penetration", "overclocked", "overclocked_2",
];

/** The picker's one-click setups: a clean entry raid, a 150, an expert 300 and a 500. */
export const PRESETS: readonly InvocationPreset[] = [
    { name: "Entry", keys: [] },
    { name: "150", keys: NORMAL_150 },
    { name: "Expert 300", keys: EXPERT_300 },
    { name: "500", keys: ALL_IN_500 },
];

/** The raid's mode at [raidLevel]: Entry under 150, Normal under 300, then Expert (wiki). */
export function raidMode(raidLevel: number): "Entry" | "Normal" | "Expert" {
    return raidLevel >= 300 ? "Expert" : raidLevel >= 150 ? "Normal" : "Entry";
}

/** The `inv=` value for [keys]: known keys in the lobby's order, joined by commas. */
export function invocationParam(keys: Iterable<string>): string {
    return new Invocations(keys).keys.join(",");
}

/** Deadly Prayers: prayer drained by a hit of [damage] (server DEADLY_PRAYERS_PERCENT 20). */
export function deadlyPrayersDrain(damage: number): number {
    return Math.floor((damage * 20) / 100);
}

/** Overly Draining: what a special attack costs, the whole bar or half on liquid adrenaline ([costDivisor] 2). */
export function overlyDrainingCost(costDivisor: number): number {
    return 100 / costDivisor;
}
