/**
 * What the homescreen knows about one sim. Each `src/bosses/<key>/card.ts` exports one as `card`.
 * Plain data only: the homescreen loads every card, so a card must not import the engine.
 */
export interface BossCard {
    /** Folder name under src/bosses, and the page address: play.html?sim=<key>. */
    key: string;
    name: string;
    kind: "boss" | "raid";
    /** Where it lives in Gielinor, shown under the name. */
    area: string;
    /** One line, under 90 characters. */
    blurb: string;
    /** Attack styles it uses: drawn as the protection prayers that block them. */
    styles: Style[];
    /** Combat Achievements tier of its hardest tasks: 1 easy, 2 medium, 3 hard, 4 elite, 5 master, 6 grandmaster. */
    tier?: Tier;
    /** The fight at a glance, drawn as a loop: what it does, in order, until it repeats. */
    loop: Step[];
    /** The boss icon from the hiscores (SpriteID.IconBoss50x50), e.g. "VORKATH". */
    icon: BossIcon;
    /** "building" lists it as in the works and its page says so. */
    status: "ready" | "building";
    /** Pages inside the sim worth linking from the homescreen (raid rooms), as extra address parameters. */
    rooms?: { name: string; query: string }[];
    /** Address parameters for the homescreen's Fight button; `{seed}` becomes a random seed. */
    query?: string;
    /**
     * How scripts/shoot-site-art.mjs takes the homescreen banner: address parameters (default [query]),
     * seconds to let the fight run first (default 25), and optionally a fixed camera (yaw and pitch in
     * radians, distance in tiles, as Viewport3d uses them).
     */
    art?: { query?: string; wait?: number; yaw?: number; pitch?: number; distance?: number };
    /**
     * An in-game screenshot from the OSRS Wiki used as the banner instead of a shot from the sim: the wiki
     * file name (without "File:"), and optionally where to centre the crop as CSS object-position.
     * scripts/fetch-cover-art.mjs downloads it at build time; the banner links back to the file page.
     */
    cover?: { file: string; focus?: string };
    /** Lower comes first within its kind. */
    order?: number;
}

export type Style = "melee" | "ranged" | "magic";

export type Tier = 1 | 2 | 3 | 4 | 5 | 6;

export interface Step {
    label: string;
    /** Colours the step: an attack style, a special attack, or a phase change. */
    kind?: Style | "special" | "phase";
}

/**
 * Hiscores boss icons (SpriteID.IconBoss25x25 names) that the rev 236 cache has; scripts/gen-site-sprites.mjs extracts them all.
 * TORMENTED_DEMON isn't on the hiscores: that script draws the tormented synapse's item icon for it.
 */
export type BossIcon =
    | "TORMENTED_DEMON"
    | "ABYSSAL_SIRE"
    | "ALCHEMICAL_HYDRA"
    | "AMOXLIATL"
    | "ARAXXOR"
    | "ARTIO_CALLISTO"
    | "BARROWS_CHESTS"
    | "BRUTUS"
    | "BRYOPHYTA"
    | "CALVARION_VETION"
    | "CERBERUS"
    | "CHAMBERS_OF_XERIC"
    | "CHAMBERS_OF_XERIC_CHALLENGE_MODE"
    | "CHAOS_ELEMENTAL"
    | "CHAOS_FANATIC"
    | "COMMANDER_ZILYANA"
    | "CORPOREAL_BEAST"
    | "CRAZY_ARCHAEOLOGIST"
    | "DAGANNOTH_PRIME"
    | "DAGANNOTH_REX"
    | "DAGANNOTH_SUPREME"
    | "DERANGED_ARCHAEOLOGIST"
    | "DOOM_OF_MOKHAIOTL"
    | "DUKE_SUCELLUS"
    | "GENERAL_GRAARDOR"
    | "GIANT_MOLE"
    | "GROTESQUE_GUARDIANS"
    | "HESPORI"
    | "KALPHITE_QUEEN"
    | "KING_BLACK_DRAGON"
    | "KRAKEN"
    | "KREEARRA"
    | "KRIL_TSUTSAROTH"
    | "LUNAR_CHESTS"
    | "MIMIC"
    | "NEX"
    | "NIGHTMARE"
    | "OBOR"
    | "PHANTOM_MUSPAH"
    | "ROYAL_TITANS"
    | "SARACHNIS"
    | "SCORPIA"
    | "SCURRIUS"
    | "SHELLBANE_GRYPHON"
    | "SKOTIZO"
    | "SOL_HEREDIT"
    | "SPINDEL_VENENATIS"
    | "TEMPOROSS"
    | "THEATRE_OF_BLOOD"
    | "THERMONUCLEAR_SMOKE_DEVIL"
    | "THE_CORRUPTED_GAUNTLET"
    | "THE_GAUNTLET"
    | "THE_HUEYCOATL"
    | "THE_LEVIATHAN"
    | "THE_WHISPERER"
    | "TOMBS_OF_AMASCUT"
    | "TOMBS_OF_AMASCUT_EXPERT"
    | "TZKAL_ZUK"
    | "TZTOK_JAD"
    | "VARDORVIS"
    | "VORKATH"
    | "WINTERTODT"
    | "YAMA"
    | "ZALCANO"
    | "ZULRAH";
