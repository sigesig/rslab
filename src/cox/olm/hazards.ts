import { SimNpc, SimPlayer, Stat } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tileKey } from "../../core/tile.js";
import { OLM_FALLING_CRYSTAL, OLM_FLAME_SPREAD, OLM_FLAME_WALL, OLM_TO_FLOOR } from "../projectiles.js";

export interface OlmArena {
    readonly columns: readonly number[];
    readonly rows: readonly number[];
    contains(t: Tile): boolean;
    players(): SimPlayer[];
    randomTile(): Tile;
    freeNear(t: Tile): Tile;
    spawn(type: string, t: Tile): SimNpc;
    despawn(npc: SimNpc): void;
}

export type TelegraphKind = "falling-crystal" | "lightning" | "shield";

/** Drawn on a tile before it lands; [ticks] counts down to the moment it matters. */
export interface Telegraph {
    readonly kind: TelegraphKind;
    readonly tile: Tile;
    ticks: number;
}

interface Timed {
    ticks: number;
    action: () => void;
}

interface Pool {
    loc: SimLoc;
    ticks: number;
}

interface Burn {
    hits: number;
    wait: number;
}

interface Wall {
    row: number;
    npcs: SimNpc[];
    ticks: number;
}

/**
 * Everything the Great Olm leaves behind that keeps hurting players after the attack that made it:
 * acid pools, crystals in flight, bombs, fire walls, burns, lightning, portals and siphon shields.
 * A port of OlmHazards.kt from content/raids/cox.
 */
export class OlmHazards {
    private readonly timed: Timed[] = [];
    private readonly pools = new Map<string, Pool>();
    private readonly burns = new Map<SimPlayer, Burn>();
    private readonly drips = new Map<SimPlayer, number>();
    private readonly walls: Wall[] = [];
    readonly telegraphs: Telegraph[] = [];
    private siphonHealed = 0;

    constructor(
        private readonly fx: Fx,
        private readonly arena: OlmArena,
    ) {}

    get poolTiles(): Tile[] {
        return [...this.pools.values()].map((p) => p.loc.tile);
    }

    burning(p: SimPlayer): boolean {
        return this.burns.has(p);
    }

    dripping(p: SimPlayer): boolean {
        return (this.drips.get(p) ?? 0) > 0;
    }

    wallRows(): number[] {
        return this.walls.map((w) => w.row);
    }

    fireWallNpcs(): SimNpc[] {
        return this.walls.flatMap((w) => w.npcs);
    }

    after(ticks: number, action: () => void): void {
        this.timed.push({ ticks, action });
    }

    takeSiphonHeal(): number {
        const healed = this.siphonHealed;
        this.siphonHealed = 0;
        return healed;
    }

    tick(players: SimPlayer[]): void {
        for (let i = this.telegraphs.length - 1; i >= 0; i--) {
            if (--this.telegraphs[i].ticks < 0) this.telegraphs.splice(i, 1);
        }
        const due = this.timed.filter((t) => --t.ticks <= 0);
        for (const entry of due) this.timed.splice(this.timed.indexOf(entry), 1);
        for (const entry of due) entry.action();
        this.tickPools(players);
        this.tickDrips(players);
        this.tickBurns(players);
        this.tickWalls(players);
    }

    clear(): void {
        this.timed.length = 0;
        this.telegraphs.length = 0;
        for (const pool of this.pools.values()) this.fx.delLoc(pool.loc);
        this.pools.clear();
        this.burns.clear();
        this.drips.clear();
        for (const wall of this.walls) wall.npcs.forEach((n) => this.arena.despawn(n));
        this.walls.length = 0;
    }

    acidPool(t: Tile): void {
        if (!this.arena.contains(t)) return;
        const key = tileKey(t);
        const old = this.pools.get(key);
        if (old) this.fx.delLoc(old.loc);
        this.pools.set(key, { loc: this.fx.addLoc(ACID_POOL, t), ticks: POOL_TICKS });
    }

    acidDrip(p: SimPlayer): void {
        this.drips.set(p, DRIP_TICKS);
    }

    deepBurn(p: SimPlayer): void {
        if (!this.burns.has(p)) this.burns.set(p, { hits: BURN_HITS, wait: BURN_INTERVAL });
    }

    fallingCrystal(t: Tile, direct: Range, adjacent: Range | null): void {
        const above = this.fx.random.bool() ? { x: t.x + 1, z: t.z } : { x: t.x, z: t.z + 1 };
        this.fx.projectile(above, t, FALLING, FALL_TICKS, OLM_FALLING_CRYSTAL);
        this.telegraphs.push({ kind: "falling-crystal", tile: t, ticks: FALL_TICKS });
        this.after(FALL_TICKS, () => {
            this.fx.spot(CRYSTAL_EXPLODE, t);
            for (const p of this.arena.players()) {
                const d = chebyshev(p.tile, t);
                if (d === 0) this.fx.hazard(p, this.fx.roll(direct));
                else if (d === 1 && adjacent) this.fx.hazard(p, this.fx.roll(adjacent));
            }
        });
    }

    crystalBomb(head: SimNpc, t: Tile): void {
        this.fx.projectile(head, t, BOMB_TRAVEL, BOMB_THROW_TICKS, OLM_TO_FLOOR);
        const loc = this.fx.addLoc(BOMB_LOC, t);
        this.after(BOMB_TICKS, () => {
            this.fx.delLoc(loc);
            this.fx.spot(BOMB_EXPLODE, t);
            for (const p of this.arena.players()) {
                const d = chebyshev(p.tile, t);
                if (d > BOMB_RADIUS) continue;
                this.fx.hazard(p, Math.min(BOMB_MAX, BOMB_MIN + BOMB_STEP * (BOMB_RADIUS - d)));
            }
        });
    }

    fireWall(head: SimNpc, target: SimPlayer): void {
        const row = target.tile.z;
        const npcs: SimNpc[] = [];
        const near = this.arena.columns.reduce((a, b) => (Math.abs(b - head.tile.x) < Math.abs(a - head.tile.x) ? b : a));
        for (const z of [row - 1, row + 1]) {
            const end = { x: near, z };
            this.fx.projectile(head, end, FIREWALL_TRAVEL, FIREWALL_DELAY - 1, OLM_FLAME_WALL);
            for (const x of this.arena.columns) {
                const t = { x, z };
                if (!this.arena.contains(t)) continue;
                this.after(FIREWALL_DELAY - 1, () => this.fx.projectile(end, t, FIREWALL_SPREAD, 1, OLM_FLAME_SPREAD));
                for (const p of this.arena.players()) {
                    if (sameTile(p.tile, t)) this.fx.hazard(p, this.fx.roll(WALL_LEAP), FIREWALL_DELAY);
                }
                npcs.push(this.arena.spawn(FIREWALL_NPC, t));
            }
        }
        if (npcs.length > 0) this.walls.push({ row, npcs, ticks: FIREWALL_TICKS });
    }

    /**
     * Puts out one segment of flame (wiki: water douses "a segment"), leaving a gap a trapped player walks out
     * through; whoever is still between the walls when they burn out is hit as before.
     */
    douse(npc: SimNpc): boolean {
        const wall = this.walls.find((w) => w.npcs.includes(npc));
        if (!wall) return false;
        wall.npcs.splice(wall.npcs.indexOf(npc), 1);
        this.arena.despawn(npc);
        return true;
    }

    lightning(column: number, fromNorth: boolean): void {
        const rows = fromNorth ? [...this.arena.rows].reverse() : this.arena.rows;
        rows.forEach((z, step) => {
            const t = { x: column, z };
            if (!this.arena.contains(t)) return;
            this.telegraphs.push({ kind: "lightning", tile: t, ticks: step + 1 });
            this.after(step + 1, () => {
                this.fx.spot(LIGHTNING, t);
                for (const p of this.arena.players()) {
                    if (!sameTile(p.tile, t)) continue;
                    p.overhead = null;
                    this.fx.hazard(p, this.fx.roll(LIGHTNING_DAMAGE));
                    p.frozenTicks = Math.max(p.frozenTicks, LIGHTNING_BIND);
                }
            });
        });
    }

    /** Swaps each pair after a delay; damage grows with how far apart the pair stands then. */
    portals(pairs: Array<[SimPlayer, SimPlayer | null]>): void {
        pairs.forEach(([a, b], index) => {
            const colour = PORTAL_SPOTS[index % PORTAL_SPOTS.length];
            this.fx.spot(colour, a);
            if (b) this.fx.spot(colour, b);
            const alone = b ? null : this.soloDestination(a.tile);
            if (alone) for (let t = 0; t < PORTAL_TICKS; t += PORTAL_MARK_EVERY) this.after(t, () => this.fx.spot(colour, alone));
            this.after(PORTAL_TICKS, () => {
                const dest = b ? b.tile : alone!;
                const damage = Math.min(PORTAL_MAX, chebyshev(a.tile, dest) * PORTAL_DAMAGE_PER_TILE);
                if (b) {
                    this.fx.teleport(b, a.tile);
                    this.fx.hazard(b, damage);
                }
                this.fx.teleport(a, dest);
                this.fx.hazard(a, damage);
            });
        });
    }

    /** A lone raider's swap lands on a random tile up to ten from where they stood, shown with their colour. */
    private soloDestination(from: Tile): Tile {
        const near = this.arena.columns.flatMap((x) =>
            this.arena.rows.map((z) => ({ x, z })).filter((t) => chebyshev(t, from) <= SOLO_PORTAL_RANGE && !sameTile(t, from)),
        );
        return near.length > 0 ? this.fx.random.pick(near) : this.arena.randomTile();
    }

    siphon(head: SimNpc, shields: Tile[]): void {
        for (const t of shields) {
            this.fx.projectile(head, t, SIPHON_TRAVEL, SIPHON_LAND, OLM_TO_FLOOR);
            this.after(SIPHON_LAND, () => this.fx.spot(SIPHON_SPOT, t));
            this.telegraphs.push({ kind: "shield", tile: t, ticks: SIPHON_TICKS });
        }
        this.after(SIPHON_TICKS, () => {
            for (const p of this.arena.players()) {
                if (shields.some((s) => sameTile(s, p.tile))) continue;
                const damage = Math.min(p.hp, this.fx.roll(SIPHON_DAMAGE));
                this.fx.hazard(p, damage);
                this.siphonHealed += damage * SIPHON_HEAL_MULTIPLIER;
            }
        });
    }

    private tickPools(players: SimPlayer[]): void {
        for (const [key, pool] of [...this.pools]) {
            if (--pool.ticks > 0) continue;
            this.fx.delLoc(pool.loc);
            this.pools.delete(key);
        }
        for (const p of players) {
            if (!this.pools.has(tileKey(p.tile))) continue;
            this.fx.hazard(p, this.fx.roll(POOL_DAMAGE));
            p.poison = Math.max(p.poison, POOL_POISON);
        }
    }

    private tickDrips(players: SimPlayer[]): void {
        for (const [p, left] of [...this.drips]) {
            if (!players.includes(p) || left <= 0) {
                this.drips.delete(p);
                continue;
            }
            this.drips.set(p, left - 1);
            this.acidPool(p.tile);
        }
    }

    private tickBurns(players: SimPlayer[]): void {
        const spread: SimPlayer[] = [];
        for (const [p, burn] of [...this.burns]) {
            if (!players.includes(p)) {
                this.burns.delete(p);
                continue;
            }
            if (--burn.wait > 0) continue;
            burn.wait = BURN_INTERVAL;
            this.fx.say(p, BURN_YELL);
            this.fx.hazard(p, BURN_DAMAGE);
            for (const stat of BURN_STATS) p.drain(stat, BURN_DRAIN);
            for (const other of players) {
                if (other !== p && !this.burns.has(other) && chebyshev(other.tile, p.tile) <= 1) spread.push(other);
            }
            if (--burn.hits <= 0) this.burns.delete(p);
        }
        for (const p of spread) {
            if (this.burns.has(p)) continue;
            this.fx.say(p, BURN_SPREAD);
            this.burns.set(p, { hits: BURN_HITS, wait: BURN_INTERVAL });
        }
    }

    private tickWalls(players: SimPlayer[]): void {
        for (const wall of [...this.walls]) {
            if (--wall.ticks > 0) continue;
            for (const p of players) if (p.tile.z === wall.row) this.fx.hazard(p, this.fx.roll(WALL_TRAPPED));
            wall.npcs.forEach((n) => this.arena.despawn(n));
            this.walls.splice(this.walls.indexOf(wall), 1);
        }
    }
}

const ACID_POOL = "loc.olm_acid_pool";
const POOL_TICKS = 25;
const POOL_POISON = 2;
const POOL_DAMAGE = range(3, 6);
const DRIP_TICKS = 23;

const BURN_HITS = 6;
const BURN_INTERVAL = 4;
const BURN_DAMAGE = 5;
const BURN_DRAIN = 2;
const BURN_SPREAD = "I will burn with you.";
const BURN_YELL = "Burn with me!";
const BURN_STATS: Stat[] = ["attack", "strength", "defence", "ranged", "magic", "prayer"];

const FALLING = "spotanim.olm_crystalrock_falling";
const CRYSTAL_EXPLODE = "spotanim.olm_crystal_explode";
const FALL_TICKS = 3;

const BOMB_LOC = "loc.olm_crystal_bomb";
const BOMB_TRAVEL = "spotanim.olm_crystal_bomb_travel";
const BOMB_EXPLODE = "spotanim.olm_crystal_bomb_explode";
const BOMB_THROW_TICKS = 3;
const BOMB_TICKS = 8;
const BOMB_RADIUS = 4;
const BOMB_MIN = 15;
const BOMB_STEP = 15;
const BOMB_MAX = 60;

export const FIREWALL_NPC = "npc.olm_firewall_npc";
const FIREWALL_TRAVEL = "spotanim.olm_firewall_travel";
const FIREWALL_SPREAD = "spotanim.olm_firewall_travel_2";
const FIREWALL_DELAY = 2;
const FIREWALL_TICKS = 9;
const WALL_LEAP = range(8, 10);
const WALL_TRAPPED = range(50, 65);

const LIGHTNING = "spotanim.olm_shockwave";
const LIGHTNING_BIND = 4;
const LIGHTNING_DAMAGE = range(10, 20);

const PORTAL_SPOTS = [
    "spotanim.olm_playerswap_0",
    "spotanim.olm_playerswap_1",
    "spotanim.olm_playerswap_2",
    "spotanim.olm_playerswap_3",
];
const PORTAL_TICKS = 8;
const PORTAL_MARK_EVERY = 2;
const SOLO_PORTAL_RANGE = 10;
const PORTAL_DAMAGE_PER_TILE = 5;
const PORTAL_MAX = 50;

const SIPHON_TRAVEL = "spotanim.olm_healme_spit";
const SIPHON_SPOT = "spotanim.olm_healme_spotanim";
const SIPHON_LAND = 3;
const SIPHON_TICKS = 10;
const SIPHON_HEAL_MULTIPLIER = 5;
const SIPHON_DAMAGE = range(10, 18);
