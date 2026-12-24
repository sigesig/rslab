import { Tile, tile, tileKey } from "../../core/tile.js";

/**
 * The Leviathan's floor as recorded: the platform, the eight sections its wound is judged by, the lightning beam's
 * twenty directions and the tiles lightning orbs fall on. Read off packet captures by Scim.GG (github.com/scimgg/scimgg,
 * MIT). Tiles are local to region 8291.
 */

/** Rows of the platform round the pool: z, first x, last x. */
const PLATFORM_ROWS: readonly (readonly [number, number, number])[] = [
    [26, 28, 32], [27, 25, 34], [27, 39, 41], [28, 24, 42], [29, 24, 42], [30, 24, 42], [31, 23, 42],
    [32, 23, 29], [32, 37, 42], [33, 23, 28], [33, 38, 43], [34, 22, 28], [34, 38, 44], [35, 22, 28],
    [35, 38, 44], [36, 22, 28], [36, 38, 44], [37, 23, 28], [37, 38, 44], [38, 23, 28], [38, 38, 43],
    [39, 23, 28], [39, 38, 43], [40, 23, 29], [40, 37, 43], [41, 23, 42], [42, 24, 42], [43, 24, 42],
    [44, 24, 42], [45, 24, 41], [46, 27, 29], [46, 35, 40], [47, 36, 38],
];

export const PLATFORM: ReadonlySet<string> = new Set(PLATFORM_ROWS.flatMap(([z, from, to]) => Array.from({ length: to - from + 1 }, (_, i) => tileKey(tile(from + i, z)))));

const CENTRE_X = 33;
const CENTRE_Z = 36;

/** The lines between the platform's eight sections, one a compass point: a tile and the side of it the line runs along. */
const SECTION_EDGES: readonly (readonly [number, number, "N" | "S" | "E" | "W"])[] = [
    [28, 26, "E"], [28, 27, "E"], [28, 28, "E"], [29, 28, "N"], [30, 29, "W"], [30, 30, "S"], [31, 30, "W"],
    [31, 31, "W"], [38, 28, "W"], [37, 29, "S"], [36, 29, "E"], [36, 30, "S"], [35, 30, "E"], [35, 31, "E"],
    [38, 33, "N"], [39, 33, "N"], [40, 33, "W"], [40, 32, "N"], [41, 32, "W"], [41, 31, "N"], [42, 31, "N"],
    [38, 38, "N"], [39, 38, "N"], [40, 39, "W"], [41, 40, "W"], [40, 40, "S"], [41, 41, "S"], [42, 40, "N"],
    [43, 40, "N"], [36, 41, "W"], [36, 42, "W"], [36, 43, "S"], [37, 43, "W"], [37, 44, "S"], [38, 44, "W"],
    [38, 45, "W"], [38, 46, "W"], [38, 47, "W"], [31, 41, "W"], [31, 42, "W"], [30, 43, "S"], [29, 43, "E"],
    [29, 44, "S"], [28, 44, "E"], [29, 45, "W"], [29, 46, "W"], [28, 38, "N"], [27, 38, "N"], [27, 39, "W"],
    [26, 39, "N"], [26, 40, "W"], [25, 40, "N"], [24, 40, "N"], [23, 40, "N"], [28, 34, "S"], [27, 34, "S"],
    [27, 33, "W"], [26, 33, "S"], [26, 32, "W"], [25, 32, "S"], [24, 32, "S"], [23, 32, "S"],
];
const EDGE_STEPS = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] } as const;

/** The compass section, 0 north to 7 north-west, of a direction from the centre. */
const compassSection = (dx: number, dz: number) => (Math.round(Math.atan2(dx, dz) / (Math.PI / 4)) + 8) % 8;

const edgeKey = (a: string, b: string) => [a, b].sort().join("|");

const SECTIONS: ReadonlyMap<string, number> = (() => {
    const cut = new Set(SECTION_EDGES.map(([x, z, side]) => edgeKey(tileKey(tile(x, z)), tileKey(tile(x + EDGE_STEPS[side][0], z + EDGE_STEPS[side][1])))));
    const sections = new Map<string, number>();
    for (const [z, from, to] of PLATFORM_ROWS)
        for (let x = from; x <= to; x++) {
            if (sections.has(tileKey(tile(x, z)))) continue;
            const wedge = [tile(x, z)];
            const seen = new Set([tileKey(wedge[0])]);
            for (const at of wedge)
                for (const [dx, dz] of Object.values(EDGE_STEPS)) {
                    const next = tile(at.x + dx, at.z + dz);
                    const key = tileKey(next);
                    if (!PLATFORM.has(key) || seen.has(key) || cut.has(edgeKey(tileKey(at), key))) continue;
                    seen.add(key);
                    wedge.push(next);
                }
            const section = compassSection(
                wedge.reduce((sum, t) => sum + t.x - CENTRE_X, 0),
                wedge.reduce((sum, t) => sum + t.z - CENTRE_Z, 0),
            );
            for (const key of seen) sections.set(key, section);
        }
    return sections;
})();

export const sectionOf = (t: Tile): number => SECTIONS.get(tileKey(t)) ?? compassSection(t.x - CENTRE_X, t.z - CENTRE_Z);

/** How many sections apart two tiles are, 0 to 4. */
export function sectionsApart(a: Tile, b: Tile): number {
    const apart = Math.abs(sectionOf(a) - sectionOf(b));
    return Math.min(apart, 8 - apart);
}

const parse = (tiles: string): Tile[] =>
    tiles.split(" ").map((t) => {
        const [x, z] = t.split(",").map(Number);
        return tile(x, z);
    });

/** The tiles the beam lights in each of its 20 directions (degrees clockwise from north), nearest first. */
export const BEAM_TILES: Readonly<Record<number, readonly Tile[]>> = {
    9: parse("33,38 33,39 33,40 34,40 33,41 34,41 33,42 34,42 33,43 34,43 35,43 33,44 34,44 35,44 33,45 34,45 35,45 35,46"),
    27: parse("33,36 34,38 34,39 35,39 35,40 35,41 36,41 35,42 36,42 37,42 36,43 37,43 38,43 36,44 37,44 38,44 36,45 37,45 38,45 39,45 36,46 37,46 38,46 39,46 40,46 36,47 37,47 38,47"),
    45: parse("33,36 34,37 35,38 36,39 36,40 37,39 37,40 37,41 38,40 38,41 38,42 39,41 39,42 39,43 40,42 40,43 39,44 40,44 41,42 41,43 41,44 40,45 41,45 42,43 42,44 42,45"),
    63: parse("33,36 35,37 36,37 36,38 37,38 38,38 38,39 39,38 39,39 39,40 40,39 40,40 40,41 41,39 41,40 41,41 42,39 42,40 42,41 42,42 43,39 43,40"),
    81: parse("33,36 34,36 35,36 36,36 37,36 37,37 38,36 38,37 39,36 39,37 40,36 40,37 40,38 41,36 41,37 41,38 42,36 42,37 42,38 43,37 43,38 44,37"),
    99: parse("34,36 35,36 36,36 37,35 37,36 38,35 38,36 39,35 39,36 40,34 40,35 40,36 41,34 41,35 41,36 42,34 42,35 42,36 43,34 43,35 43,36 44,34 44,35 44,36"),
    117: parse("35,35 36,34 36,35 37,34 38,33 38,34 39,32 39,33 39,34 40,31 40,32 40,33 41,31 41,32 41,33 42,30 42,31 42,32 42,33 43,33 44,33"),
    135: parse("33,36 34,35 35,34 36,33 36,32 37,32 37,33 37,31 38,31 38,32 38,30 39,30 39,31 39,29 40,29 40,30 39,28 40,28 41,28 41,29 41,30 40,27 41,27 42,27 42,28 42,29"),
    153: parse("33,36 34,34 34,33 35,33 35,32 35,31 36,31 35,30 36,30 37,30 36,29 37,29 38,29 36,28 37,28 38,28 36,27 37,27 38,27 39,27"),
    171: parse("33,36 33,35 33,34 33,33 33,32 34,32 33,31 34,31 33,30 34,30 33,29 34,29 35,29 33,28 34,28 35,28 33,27 34,27 35,27"),
    189: parse("33,36 33,35 33,34 33,33 32,32 33,32 32,31 33,31 32,30 33,30 31,29 32,29 33,29 31,28 32,28 33,28 31,27 32,27 33,27 31,26 32,26 33,26"),
    207: parse("33,36 32,34 31,33 32,33 31,32 30,31 31,31 29,30 30,30 31,30 28,29 29,29 30,29 28,28 29,28 30,28 27,27 28,27 29,27 30,27 28,26 29,26 30,26"),
    225: parse("33,36 32,35 31,34 30,33 29,32 29,33 30,32 28,31 28,32 29,31 27,30 27,31 28,30 26,29 26,30 27,29 25,28 25,29 25,30 26,28 27,28 24,27 24,28 24,29 25,27 26,27"),
    243: parse("33,36 31,35 30,34 30,35 29,34 28,33 28,34 27,32 27,33 27,34 26,31 26,32 26,33 25,31 25,32 25,33 24,30 24,31 24,32 24,33 23,31 23,32"),
    261: parse("33,36 32,36 31,36 30,36 29,35 29,36 28,35 28,36 27,35 27,36 26,34 26,35 26,36 25,34 25,35 25,36 24,34 24,35 24,36 23,33 23,34 23,35 22,34 22,35"),
    279: parse("33,36 32,36 31,36 30,36 29,36 29,37 28,36 28,37 27,36 27,37 26,36 26,37 26,38 25,36 25,37 25,38 24,36 24,37 24,38 23,36 23,37 23,38 22,36"),
    297: parse("33,36 31,37 30,37 30,38 29,38 28,38 28,39 27,38 27,39 27,40 26,39 26,40 26,41 25,39 25,40 25,41 24,39 24,40 24,41 24,42 23,39 23,40 23,41"),
    315: parse("33,36 32,37 31,38 30,39 29,39 29,40 30,40 28,40 28,41 29,41 27,41 27,42 28,42 26,42 26,43 27,43 25,42 25,43 25,44 26,44 27,44 24,43 24,44 24,45 25,45 26,45"),
    333: parse("33,36 32,38 31,39 32,39 31,40 30,41 31,41 29,42 30,42 31,42 28,43 29,43 30,43 28,44 29,44 30,44 27,45 28,45 29,45 30,45 27,46 28,46 29,46"),
    351: parse("33,36 33,37 33,38 33,39 32,40 33,40 32,41 33,41 32,42 33,42 31,43 32,43 33,43 31,44 32,44 33,44 31,45 32,45 33,45"),
};

/** The only tiles lightning orbs land on. */
export const LIGHTNING_ORB_TILES: readonly Tile[] = [
    tile(27, 32), tile(27, 33), tile(27, 34), tile(27, 35), tile(27, 37), tile(27, 39), tile(27, 41),
    tile(28, 30), tile(29, 42), tile(30, 30), tile(30, 42), tile(31, 29), tile(31, 42), tile(32, 42),
    tile(33, 30), tile(33, 42), tile(33, 43), tile(34, 30), tile(35, 42), tile(36, 29), tile(36, 42),
    tile(37, 30), tile(38, 42), tile(39, 33), tile(39, 35), tile(39, 38), tile(39, 39), tile(39, 41),
];
