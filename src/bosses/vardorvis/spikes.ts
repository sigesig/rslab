import { Tile, chebyshev, sameTile, tile, translate } from "../../core/tile.js";

/*
 * Where Vardorvis' darts land and what they crack. Based on Scim.GG's src/encounters/vardorvis/spikes.ts
 * (github.com/scimgg/scimgg, MIT, see docs/THIRD_PARTY_NOTICES.md), fitted there to recorded fights in both modes.
 */

export type DashSide = "north" | "south" | "east" | "west";

/** A crack and the client cycles before it shows. */
export interface Mark {
    readonly tile: Tile;
    readonly delay: number;
}

export interface Floor {
    /** Floor inside the tendrils, clear of pillars. */
    readonly open: (t: Tile) => boolean;
    /** Inside the tendrils, pillars included. */
    readonly inside: (t: Tile) => boolean;
}

const SIZE = 2;
const OPPOSITE: Record<DashSide, DashSide> = { north: "south", south: "north", east: "west", west: "east" };
const TOWARD: Record<DashSide, readonly [number, number]> = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] };
/** The half X, row by row from his side of the player to the far one: tiles east of the player (north, for a dash from the east or west). */
const HALF_X = [1, -1, 0, 1, -1] as const;
/** Rows of the half X on his own side of a player beside him, and of one under him. */
const ROWS_BESIDE = 2;
const ROWS_UNDER = 1;
const ROW_CYCLES = 3;
const REACH = 2;
/** Chance that a half X tile this attack already cracked becomes a random crack touching it instead. */
const REPLACE_CHANCE = 0.2;
/** Furthest he darts to catch up with a player who ran. */
const CATCH_UP_TILES = 3;

const footprint = (sw: Tile): Tile[] => [sw, translate(sw, 1, 0), translate(sw, 0, 1), translate(sw, 1, 1)];
export const under = (sw: Tile, player: Tile): boolean => footprint(sw).some((t) => sameTile(t, player));

export function besidePlayer(sw: Tile, player: Tile): boolean {
    const inColumn = player.x >= sw.x && player.x < sw.x + SIZE;
    const inRow = player.z >= sw.z && player.z < sw.z + SIZE;
    return (inColumn && (player.z === sw.z - 1 || player.z === sw.z + SIZE)) || (inRow && (player.x === sw.x - 1 || player.x === sw.x + SIZE));
}

/** The side of the player he is on, along the longer axis; north or south on a tie. */
export function dashSide(sw: Tile, player: Tile): DashSide {
    const dx = sw.x + (SIZE - 1) / 2 - player.x;
    const dz = sw.z + (SIZE - 1) / 2 - player.z;
    if (Math.abs(dz) >= Math.abs(dx)) return dz >= 0 ? "north" : "south";
    return dx > 0 ? "east" : "west";
}

/** Beside the player on their [on] side, mirrored through their tile on the other axis. */
function mirrored(sw: Tile, player: Tile, on: DashSide): Tile {
    const x = 2 * player.x - sw.x - (SIZE - 1);
    const z = 2 * player.z - sw.z - (SIZE - 1);
    if (on === "south") return tile(x, player.z - SIZE);
    if (on === "north") return tile(x, player.z + 1);
    return on === "west" ? tile(player.x - SIZE, z) : tile(player.x + 1, z);
}

/** The side of the player he dashes from to land on [landing], beside them. */
function sideFrom(landing: Tile, player: Tile): DashSide {
    if (player.x === landing.x - 1) return "west";
    if (player.x === landing.x + SIZE) return "east";
    return player.z === landing.z - 1 ? "south" : "north";
}

function landingsBeside(sw: Tile, player: Tile, floor: Floor): Tile[] {
    const across = dashSide(sw, player);
    const vertical = (side: DashSide) => side === "north" || side === "south";
    const found: Tile[] = [];
    for (let x = player.x - SIZE; x <= player.x + 1; x++)
        for (let z = player.z - SIZE; z <= player.z + 1; z++) {
            const t = tile(x, z);
            if (besidePlayer(t, player) && footprint(t).every(floor.open)) found.push(t);
        }
    const cost = (t: Tile) => chebyshev(t, sw) * 4 + (vertical(sideFrom(t, player)) === vertical(across) ? 2 : 0) + (t.x !== sw.x && t.z !== sw.z ? 1 : 0);
    return found.sort((a, b) => cost(a) - cost(b));
}

export interface Dart {
    /** Where he lands (south-west tile); his own tile when he dashes in place. */
    readonly to: Tile;
    readonly marks: Mark[];
    /** Whether he crossed to another side of the player, rather than dashing in place. */
    readonly crosses: boolean;
}

const cycles = (row: number, across: number) => ROW_CYCLES * Math.max(1, row, Math.abs(across));

function randomPool(player: Tile, side: DashSide, floor: Floor, taken: readonly Tile[], rows: number): Mark[] {
    const [tx, tz] = TOWARD[side];
    const pool: Mark[] = [];
    for (let dz = REACH; dz >= -REACH; dz--)
        for (let dx = -REACH; dx <= REACH; dx++) {
            const at = translate(player, dx, dz);
            if ((dx === 0 && dz === 0) || !floor.open(at) || taken.some((t) => sameTile(t, at))) continue;
            pool.push({ tile: at, delay: cycles(rows - (dx * tx + dz * tz), tx === 0 ? dx : dz) });
        }
    return pool;
}

function halfX(player: Tile, side: DashSide, floor: Floor, taken: readonly Tile[], random: () => number, rows = ROWS_BESIDE): Mark[] {
    const [tx, tz] = TOWARD[side];
    const laid: Mark[] = [];
    const replaced: Tile[] = [];
    HALF_X.forEach((across, row) => {
        const along = rows - row;
        if (along < -ROWS_BESIDE) return;
        const at = tx === 0 ? translate(player, across, tz * along) : translate(player, tx * along, across);
        if (!floor.open(at)) return;
        if (!taken.some((t) => sameTile(t, at))) laid.push({ tile: at, delay: cycles(row, across) });
        else if (random() < REPLACE_CHANCE) replaced.push(at);
    });
    for (const old of replaced) {
        const pool = randomPool(player, side, floor, [...taken, ...laid.map((m) => m.tile)], rows).filter((m) => chebyshev(m.tile, old) === 1);
        if (pool.length > 0) laid.push(pool[Math.floor(random() * pool.length)]);
    }
    return laid;
}

/** One tile along the tendrils, keeping the player beside him, or null where that doesn't fit. */
function hop(sw: Tile, player: Tile, floor: Floor): Tile | null {
    if (!besidePlayer(sw, player)) return null;
    const inRow = player.z >= sw.z && player.z < sw.z + SIZE;
    const to = inRow ? tile(sw.x, 2 * player.z - sw.z - (SIZE - 1)) : tile(2 * player.x - sw.x - (SIZE - 1), sw.z);
    return footprint(to).every(floor.open) ? to : null;
}

/** Dart [index] (0 first) of an attack, from [from] with the player on [player]; [taken] are the tiles it cracked already. */
export function planDart(index: number, from: Tile, player: Tile, floor: Floor, taken: readonly Tile[], random: () => number): Dart {
    const side = dashSide(from, player);
    const far = mirrored(from, player, OPPOSITE[side]);
    const fits = footprint(far).every(floor.open);
    if (under(from, player)) {
        const to = fits ? far : landingsBeside(from, player, floor)[0];
        return to ? { to, marks: halfX(player, sideFrom(to, player), floor, taken, random, ROWS_UNDER), crosses: true } : { to: from, marks: [], crosses: false };
    }
    if (!besidePlayer(from, player)) {
        const to = landingsBeside(from, player, floor).find((t) => chebyshev(t, from) <= CATCH_UP_TILES && !sameTile(t, from));
        return to ? { to, marks: halfX(player, side, floor, taken, random), crosses: true } : { to: from, marks: [], crosses: false };
    }
    if (fits) return { to: far, marks: halfX(player, side, floor, taken, random), crosses: true };
    if (footprint(far).every(floor.inside)) {
        const to = landingsBeside(from, player, floor).find((t) => !sameTile(t, from) && sideFrom(t, player) !== OPPOSITE[side]);
        if (to) return { to, marks: halfX(player, side, floor, taken, random), crosses: true };
    }
    const clamp = (value: number, low: number) => Math.min(Math.max(value, low), low + SIZE - 1);
    const crack = { tile: tile(clamp(player.x, from.x), clamp(player.z, from.z)), delay: 0 };
    return { to: hop(from, player, floor) ?? from, marks: index === 0 ? [crack] : [], crosses: false };
}

/** A dart after he chased a tick, against the tile the attack began on [origin]: beside the player with 0 to 2 random cracks. */
export function planCatchUp(origin: Tile, from: Tile, player: Tile, floor: Floor, taken: readonly Tile[], random: () => number): Dart | null {
    const near = dashSide(origin, player);
    const across: DashSide[] = near === "north" || near === "south" ? ["east", "west"] : ["north", "south"];
    const to = [OPPOSITE[near], ...across, near]
        .map((on) => mirrored(origin, player, on))
        .find((t) => !sameTile(t, from) && chebyshev(t, from) <= CATCH_UP_TILES && footprint(t).every((f) => floor.open(f) && !sameTile(f, player)));
    if (!to) return null;
    const marks: Mark[] = [];
    for (let left = Math.floor(random() * 3); left > 0; left--) {
        const pool = randomPool(player, near, floor, [...taken, ...marks.map((m) => m.tile)], ROWS_BESIDE);
        if (pool.length > 0) marks.push(pool[Math.floor(random() * pool.length)]);
    }
    return { to, marks, crosses: true };
}
