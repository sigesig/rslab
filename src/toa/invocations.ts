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

    constructor(keys: Iterable<string> = []) {
        for (const key of keys) this.toggle(key);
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

    private deactivate(picked: Invocation) {
        for (const dependent of INVOCATIONS) if (dependent.prerequisite === picked.key && this.active.has(dependent.key)) this.deactivate(dependent);
        this.active.delete(picked.key);
    }
}
