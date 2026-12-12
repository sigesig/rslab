import { Tile, tile } from "../../../core/tile.js";

/** Green (ranged), crimson (tail whip) and tanzanite (magic and ranged). */
export type Form = "serpentine" | "magma" | "tanzanite";

/** Where Zulrah surfaces; the wiki's middle is the old RuneLite plugin's north. */
export type Spot = "middle" | "south" | "east" | "west";

/**
 * One thing Zulrah does: a ranged or magic attack, a tanzanite attack (magic or ranged at random),
 * a tail whip, a venom cloud barrage (two clouds) or a snakeling orb.
 */
export type Act = "ranged" | "magic" | "mixed" | "melee" | "cloud" | "snakeling";

export type StandName =
    | "WEST"
    | "EAST"
    | "SOUTH"
    | "SOUTH_WEST"
    | "SOUTH_EAST"
    | "TOP_EAST"
    | "TOP_WEST"
    | "TIP_EAST"
    | "PILLAR_WEST_INSIDE"
    | "PILLAR_WEST_OUTSIDE"
    | "PILLAR_EAST_INSIDE"
    | "PILLAR_EAST_OUTSIDE";

export interface Phase {
    readonly spot: Spot;
    readonly form: Form;
    readonly acts: readonly Act[];
    /** The "Jad" phase: ranged and magic in turn. */
    readonly jad?: boolean;
    /** Where the strategy guides stand for it. */
    readonly stand: StandName;
}

export interface Rotation {
    readonly number: 1 | 2 | 3 | 4;
    readonly name: string;
    /** Phases after the shared opening (green, middle) that every rotation starts with. */
    readonly phases: readonly Phase[];
}

/**
 * Tiles in the shrine's stitched window (rooms.ts): x east, z north. The island is a U open to the
 * north; Zulrah surfaces in the gap between its arms (middle), beside either arm or below it.
 */
export const ZULRAH_SIZE = 5;

/**
 * South-west corner of Zulrah at each spot, as measured in Scim.GG's packet captures
 * (docs/encounters/zulrah-facts-spec.md, MIT): middle (26,65), west (16,63), east (36,63), south (26,54)
 * in their frame, 32 tiles north of this window (their pillars are (25,63) and (31,63)).
 */
export const SPOTS: Record<Spot, Tile> = {
    middle: tile(26, 33),
    east: tile(36, 31),
    west: tile(16, 31),
    south: tile(26, 22),
};

/** The two whole pillars at the inner corners of the island. */
export const PILLARS: readonly Tile[] = [tile(25, 31), tile(31, 31)];

/** Where the boat leaves the player: the wiki's tile marker at the bottom of the U. */
export const PLAYER_START = tile(28, 29);

/** The wiki's Zulrah tile markers (Module:Tile markers/Zulrah.json), moved into the window. */
export const WIKI_MARKERS: readonly Tile[] = [tile(28, 29), tile(24, 32), tile(32, 32), tile(32, 38), tile(34, 37)];

/** Stand tiles of the old RuneLite Zulrah plugin (2017), relative to Zulrah's middle centre (28, 34). */
export const STAND: Record<StandName, Tile> = {
    WEST: tile(23, 34),
    EAST: tile(33, 32),
    SOUTH: tile(28, 28),
    SOUTH_WEST: tile(24, 30),
    SOUTH_EAST: tile(30, 28),
    TOP_EAST: tile(34, 36),
    TOP_WEST: tile(24, 37),
    /** The east arm's tip, which the opening's cloud fill leaves clear. */
    TIP_EAST: tile(32, 38),
    PILLAR_WEST_INSIDE: tile(24, 31),
    PILLAR_WEST_OUTSIDE: tile(23, 31),
    PILLAR_EAST_INSIDE: tile(32, 31),
    PILLAR_EAST_OUTSIDE: tile(32, 30),
};

/** [n] of [act]. */
const times = (act: Act, n: number): Act[] => Array<Act>(n).fill(act);

/** [n] acts switching between [first] and [second]. */
const alternate = (first: Act, second: Act, n: number): Act[] => Array.from({ length: n }, (_, i) => (i % 2 === 0 ? first : second));

const phase = (spot: Spot, form: Form, stand: StandName, ...acts: Act[][]): Phase => ({ spot, form, stand, acts: acts.flat() });

const jad = (spot: Spot, first: "ranged" | "magic", n: number, stand: StandName, ...after: Act[][]): Phase => ({
    spot,
    form: "serpentine",
    stand,
    jad: true,
    acts: [...alternate(first, first === "ranged" ? "magic" : "ranged", n), ...after.flat()],
});

/** The fight's first phase: green in the middle filling the island with clouds, the tips left clear. */
export const OPENING: Phase = phase("middle", "serpentine", "TIP_EAST", times("cloud", 4));

/** Every later rotation starts with the last phase of the one before: five ranged attacks, then the clouds. */
export const RESTART: Phase = phase("middle", "serpentine", "TIP_EAST", times("ranged", 5), times("cloud", 4));

/** The four rotations, phase for phase from the wiki's Zulrah/Strategies page. */
export const ROTATIONS: readonly Rotation[] = [
    {
        number: 1,
        name: "Crimson A",
        phases: [
            phase("middle", "magma", "TOP_EAST", times("melee", 2)),
            phase("middle", "tanzanite", "PILLAR_WEST_INSIDE", times("mixed", 4)),
            phase("south", "serpentine", "PILLAR_WEST_INSIDE", times("ranged", 5), times("snakeling", 2), times("cloud", 2), times("snakeling", 2)),
            phase("middle", "magma", "PILLAR_WEST_INSIDE", times("melee", 2)),
            phase("west", "tanzanite", "PILLAR_WEST_INSIDE", times("mixed", 5)),
            phase("south", "serpentine", "PILLAR_EAST_OUTSIDE", times("cloud", 3), times("snakeling", 4)),
            phase("south", "tanzanite", "SOUTH_WEST", times("mixed", 5), alternate("snakeling", "cloud", 5)),
            jad("west", "ranged", 10, "TOP_WEST", times("cloud", 4)),
            phase("middle", "magma", "TOP_WEST", times("melee", 2)),
        ],
    },
    {
        number: 2,
        name: "Crimson B",
        phases: [
            phase("middle", "magma", "TOP_EAST", times("melee", 2)),
            phase("middle", "tanzanite", "PILLAR_WEST_OUTSIDE", times("mixed", 4)),
            phase("west", "serpentine", "PILLAR_WEST_OUTSIDE", times("cloud", 3), times("snakeling", 4)),
            phase("south", "tanzanite", "SOUTH_WEST", times("mixed", 5), times("snakeling", 2), times("cloud", 2), times("snakeling", 2)),
            phase("middle", "magma", "PILLAR_WEST_INSIDE", times("melee", 2)),
            phase("east", "serpentine", "SOUTH_EAST", times("ranged", 5)),
            phase("south", "tanzanite", "SOUTH_WEST", times("mixed", 5), alternate("snakeling", "cloud", 5)),
            jad("west", "ranged", 10, "TOP_WEST", times("cloud", 4)),
            phase("middle", "magma", "TOP_WEST", times("melee", 2)),
        ],
    },
    {
        number: 3,
        name: "Serp",
        phases: [
            phase("east", "serpentine", "TOP_EAST", times("ranged", 5), times("snakeling", 3)),
            phase("middle", "magma", "TOP_WEST", alternate("cloud", "snakeling", 6), times("melee", 2)),
            phase("west", "tanzanite", "WEST", times("mixed", 5)),
            phase("south", "serpentine", "SOUTH_EAST", times("ranged", 5)),
            phase("east", "tanzanite", "PILLAR_EAST_OUTSIDE", times("mixed", 5)),
            phase("middle", "serpentine", "PILLAR_WEST_OUTSIDE", times("cloud", 3), times("snakeling", 3)),
            phase("west", "serpentine", "PILLAR_WEST_OUTSIDE", times("ranged", 5)),
            phase("middle", "tanzanite", "TOP_EAST", times("mixed", 5), times("cloud", 2), times("snakeling", 3)),
            jad("east", "magic", 10, "TOP_EAST"),
            phase("middle", "tanzanite", "TOP_EAST", times("snakeling", 4)),
        ],
    },
    {
        number: 4,
        name: "Tanz",
        phases: [
            phase("east", "tanzanite", "TOP_EAST", times("snakeling", 4), times("mixed", 6)),
            phase("south", "serpentine", "PILLAR_WEST_INSIDE", times("ranged", 4), times("cloud", 2)),
            phase("west", "tanzanite", "PILLAR_WEST_INSIDE", times("snakeling", 4), times("mixed", 4)),
            phase("middle", "magma", "PILLAR_EAST_OUTSIDE", times("melee", 2), times("cloud", 2)),
            phase("east", "serpentine", "PILLAR_EAST_OUTSIDE", times("ranged", 4)),
            phase("south", "serpentine", "PILLAR_WEST_OUTSIDE", times("snakeling", 6), times("cloud", 3)),
            phase("west", "tanzanite", "PILLAR_WEST_OUTSIDE", times("mixed", 5), times("snakeling", 4)),
            phase("middle", "serpentine", "TOP_EAST", times("ranged", 4)),
            phase("middle", "tanzanite", "TOP_EAST", times("mixed", 4), times("cloud", 3)),
            jad("east", "magic", 8, "TOP_EAST"),
            phase("middle", "tanzanite", "TOP_EAST", times("snakeling", 4)),
        ],
    },
];

/** Cloud barrages at the start: two clouds each over the U's base and lower arms, the tips left clear. */
/**
 * The nine cloud sites (centres of the 3x3), round the island's U from the west arm's tip to the
 * east's. Every cloud and snakeling orb in Scim.GG's four packet captures landed on one of these
 * (zulrah-facts-spec.md, Clouds and Snakeling orb).
 */
export const CLOUD_SITES: readonly Tile[] = [
    tile(23, 36),
    tile(23, 33),
    tile(23, 30),
    tile(26, 29),
    tile(29, 29),
    tile(32, 29),
    tile(33, 32),
    tile(33, 35),
    tile(33, 38),
];

/** The 4-barrage fill that opens the fight and ends each rotation, the same in every capture; the arm tips stay clear. */
export const OPENING_CLOUDS: readonly (readonly [Tile, Tile])[] = [
    [CLOUD_SITES[4], CLOUD_SITES[5]],
    [CLOUD_SITES[2], CLOUD_SITES[3]],
    [CLOUD_SITES[6], CLOUD_SITES[7]],
    [CLOUD_SITES[0], CLOUD_SITES[1]],
];

/** A barrage's two sites are at most two steps apart round the U (49 of 54 captured were neighbours). */
export const CLOUD_PAIRS: readonly (readonly [Tile, Tile])[] = CLOUD_SITES.flatMap((a, i) =>
    CLOUD_SITES.slice(i + 1, i + 3).map((b) => [a, b] as const),
);
