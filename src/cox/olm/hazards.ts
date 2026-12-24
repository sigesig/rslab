import { SimNpc, SimPlayer, Stat } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tileKey, translate } from "../../core/tile.js";
import { OLM_FALLING_CRYSTAL, olmFlameSpread, olmShot } from "../projectiles.js";
import { LAST_FLOOR_INDEX, OLM_ARENA, Side, Zone, facedFloor, isOlmFloor, mouthTile, spreadTiles } from "./view.js";

export interface OlmArena {
    readonly columns: readonly number[];
    contains(t: Tile): boolean;
    players(): SimPlayer[];
    spawn(type: string, t: Tile): SimNpc;
    despawn(npc: SimNpc): void;
}

/** The head as it attacks: the wall it is on and where it looks. [enraged] from the penultimate phase on. */
export interface HeadAim {
    readonly side: Side;
    readonly zone: Zone;
    readonly enraged: boolean;
}

interface Timed {
    ticks: number;
    action: () => void;
}

interface Pool {
    loc: SimLoc;
    born: number;
    ends: number;
}

interface Wall {
    row: number;
    /** Every tile the wall closes; a doused one drops out a tick later. */
    tiles: Tile[];
    closed: boolean;
    npcs: SimNpc[];
}

/** Client cycles (20 ms) in a game tick. */
const CYCLES = 30;

/** The tick a flight of [cycles] hits a player: the game rounds down, and never lands a hit on the launch tick. */
const hitTicks = (cycles: number) => Math.max(1, Math.floor((cycles - 1) / CYCLES));
/** Ticks a magic or ranged auto takes from the mouth to someone [distance] tiles away: 1 up to 2 tiles, 2 up to 8, then 3. */
export const autoTicks = (distance: number) => hitTicks(46 + 5 * distance);
const slowCycles = (distance: number) => 46 + 10 * distance;

/**
 * Everything the Great Olm leaves behind that keeps hurting players after the attack that made it: acid pools,
 * crystals in flight, bombs, fire walls, burns, lightning, portals and siphon pools. Each is judged on the tile a
 * player starts the tick on. Timings and damage are those of recorded solo raids (Scim.GG's Great Olm facts, MIT),
 * which agree with the wiki where it has a number.
 */
export class OlmHazards {
    private readonly timed: Timed[] = [];
    private readonly pools = new Map<string, Pool>();
    private readonly burns = new Map<SimPlayer, { hits: number; wait: number }>();
    private readonly drips = new Map<SimPlayer, { left: number; last: Tile }>();
    private readonly walls: Wall[] = [];
    private readonly doused = new Set<SimNpc>();
    private waves: { next: number; last: number; onPlayer: boolean } | null = null;
    private now = 0;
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
        return this.drips.has(p);
    }

    fireWallNpcs(): SimNpc[] {
        return this.walls.flatMap((w) => w.npcs);
    }

    /** Tiles the fire walls close: from two ticks before the flames stand on them. */
    closedTiles(): Tile[] {
        return this.walls.flatMap((w) => (w.closed ? w.tiles : []));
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
        this.now++;
        this.tickPools(players);
        const due = this.timed.filter((t) => --t.ticks <= 0);
        for (const entry of due) this.timed.splice(this.timed.indexOf(entry), 1);
        for (const entry of due) entry.action();
        this.tickWaves();
        this.tickBurns(players);
        this.tickDrips(players);
    }

    clear(): void {
        this.timed.length = 0;
        this.waves = null;
        for (const pool of this.pools.values()) this.fx.delLoc(pool.loc);
        this.pools.clear();
        this.burns.clear();
        this.drips.clear();
        for (const wall of this.walls) wall.npcs.forEach((n) => this.arena.despawn(n));
        this.walls.length = 0;
    }

    /** A tile that already has a pool keeps the one it has. */
    private acidPool(t: Tile, ticks: number): void {
        const key = tileKey(t);
        if (!isOlmFloor(t) || this.pools.has(key)) return;
        this.pools.set(key, { loc: this.fx.addLoc(ACID_POOL, t), born: this.now, ends: this.now + ticks });
    }

    /** Spits several pools over the part of the floor the head faces. */
    acidSpray(head: HeadAim): void {
        const mouth = mouthTile(head.side, head.zone);
        const count = this.fx.random.pick(SPRAY_COUNTS);
        this.launchSound(SPIT_SOUND, mouth);
        for (const t of this.aimed(mouth, count)) {
            const land = hitTicks(slowCycles(chebyshev(mouth, t))) + 1;
            this.fx.projectile(mouth, t, ACID_SPIT, land, olmShot(head.zone, "floor"));
            this.after(land, () => {
                this.acidPool(t, SPRAY_POOL_TICKS);
                this.fx.sound(SPLASH_SOUND, t, 3);
            });
        }
    }

    acidDrip(head: HeadAim, p: SimPlayer): void {
        const mouth = mouthTile(head.side, head.zone);
        this.launchSound(SPIT_SOUND, mouth);
        this.fx.projectile(mouth, p, ACID_SPIT, autoTicks(chebyshev(mouth, p.tile)), olmShot(head.zone, "player"));
        this.fx.message("The Great Olm has smothered you in acid. It starts to drip off slowly.", RED);
        this.drips.set(p, { left: head.enraged ? ENRAGED_DRIP_TICKS : DRIP_TICKS, last: p.tile });
    }

    deepBurn(head: HeadAim, p: SimPlayer): void {
        const mouth = mouthTile(head.side, head.zone);
        const land = hitTicks(slowCycles(chebyshev(mouth, p.tile)));
        this.fx.sound(BURN_SOUND, mouth);
        this.fx.projectile(mouth, p, BURN_TRAVEL, land, olmShot(head.zone, "player"));
        this.after(land, () => this.ignite(p, "The Great Olm infects you with a burning overwhelming power."));
    }

    private ignite(p: SimPlayer, message: string): void {
        this.fx.message(message);
        this.burns.set(p, { hits: BURN_HITS, wait: 0 });
    }

    /** Eleven crystals, each on the tile the target stands on two ticks before it lands. */
    targetCrystals(head: HeadAim, p: SimPlayer): void {
        this.fx.message("The Great Olm sounds a cry...");
        this.fx.message("The Great Olm has chosen you as its target - watch out!", RED);
        this.launchSound(CRY_SOUND, mouthTile(head.side, head.zone));
        this.fx.spot(TARGET_AURA, p);
        for (let i = 1; i <= TARGET_CRYSTALS; i++) {
            this.after(i * TARGET_CRYSTAL_GAP, () => {
                this.fx.spot(TARGET_AURA, p);
                const t = p.tile;
                if (!isOlmFloor(t)) return;
                this.fx.projectile(this.above(t), t, TARGET_CRYSTAL, TARGET_FALL_TICKS, OLM_FALLING_CRYSTAL);
                this.after(TARGET_FALL_TICKS, () => {
                    this.fx.spot(TARGET_SHATTER, t, TARGET_SHATTER_HEIGHT);
                    this.fx.sound(CRYSTAL_SOUND, t, 3);
                    for (const other of this.arena.players()) {
                        if (!sameTile(other.tile, t)) continue;
                        this.fx.hazard(other, this.fx.roll(TARGET_CRYSTAL_DAMAGE), 0, "Marked crystal");
                        this.fx.message("The falling crystal shatters into you.");
                    }
                });
            });
        }
    }

    crystalBombs(head: HeadAim): void {
        const mouth = mouthTile(head.side, head.zone);
        this.launchSound(SPIT_SOUND, mouth);
        for (const t of this.aimed(mouth, head.enraged ? ENRAGED_BOMBS : BOMBS)) {
            const land = Math.ceil(slowCycles(chebyshev(mouth, t)) / CYCLES);
            this.fx.projectile(mouth, t, BOMB_TRAVEL, land, olmShot(head.zone, "floor"));
            this.after(land, () => {
                const loc = this.fx.addLoc(BOMB_LOC, t);
                this.after(BOMB_TICKS - land, () => {
                    this.fx.delLoc(loc);
                    this.fx.spot(BOMB_EXPLODE, t, BOMB_EXPLODE_HEIGHT);
                    this.fx.sound(EXPLODE_SOUND, t, 10);
                    for (const p of this.arena.players()) {
                        const d = chebyshev(p.tile, t);
                        if (d <= BOMB_RADIUS) this.fx.hazard(p, BOMB_STEP * (BOMB_RADIUS + 1 - d), 0, "Crystal bomb");
                    }
                });
            });
        }
    }

    /** From now until [last] ticks away (or the end of the fight) a wave of crystals drops every two ticks. */
    startWaves(first: number, last: number, onPlayer: boolean): void {
        this.waves = { next: this.now + first, last: this.now + last, onPlayer };
        if (first === 0) this.tickWaves();
    }

    /** Waves take turns: one crystal on each player, then three spread over the whole floor. */
    private tickWaves(): void {
        const waves = this.waves;
        if (!waves || this.now < waves.next) return;
        if (this.now > waves.last) {
            this.waves = null;
            return;
        }
        const targets = waves.onPlayer
            ? this.arena.players().map((p) => p.tile)
            : spreadTiles([0, LAST_FLOOR_INDEX], WAVE_SPREAD, (bound) => this.fx.random.nextInt(bound));
        waves.next += WAVE_GAP;
        waves.onPlayer = !waves.onPlayer;
        for (const t of targets) this.fallingCrystal(t);
        if (Number.isFinite(waves.last)) this.fx.sound(WAVE_SOUND, WAVE_SOUND_TILE);
    }

    fallingCrystal(t: Tile): void {
        this.fx.projectile(this.above(t), t, FALLING, FALL_TICKS, OLM_FALLING_CRYSTAL);
        this.fx.spot(FALL_SHADOW, t);
        this.after(FALL_TICKS, () => {
            this.fx.spot(FALL_SHATTER, t, FALL_SHATTER_HEIGHT);
            this.fx.sound(EXPLODE_SOUND, t, 4);
            for (const p of this.arena.players()) {
                const d = chebyshev(p.tile, t);
                if (d <= 1) this.fx.hazard(p, this.fx.roll(d === 0 ? FALL_DIRECT : FALL_BESIDE), 0, "Falling crystal");
            }
        });
    }

    /** A crystal comes down at a slant from one of the tiles around its target. */
    private above(t: Tile): Tile {
        const around = AROUND.map(([dx, dz]) => translate(t, dx, dz)).filter((o) => o.x >= OLM_ARENA.minX && o.x <= OLM_ARENA.maxX && o.z <= OLM_ARENA.maxZ);
        return this.fx.random.pick(around);
    }

    /** Crystals grow under every player and burst, shoving whoever still stands there aside. */
    crystalBurst(): void {
        for (const player of this.arena.players()) {
            const t = player.tile;
            const seed = this.fx.addLoc(CRYSTAL_SMALL, t);
            this.after(CRYSTAL_TICKS, () => {
                this.fx.delLoc(seed);
                const burst = this.fx.addLoc(CRYSTAL_LARGE, t);
                for (const other of this.arena.players()) {
                    if (!sameTile(other.tile, t)) continue;
                    this.fx.hazard(other, this.fx.roll(CRYSTAL_DAMAGE), 0, "Crystal burst");
                    this.fx.message("The crystal beneath your feet grows rapidly and shunts you to the side.");
                    const free = AROUND.map(([dx, dz]) => translate(t, dx, dz)).filter((o) => this.open(o));
                    if (free.length > 0) this.fx.teleport(other, this.fx.random.pick(free));
                }
                this.after(1, () => {
                    this.fx.delLoc(burst);
                    this.fx.spot(CRYSTAL_SHATTER, t);
                    this.fx.sound(CRYSTAL_SOUND, t, 2);
                });
            });
        }
    }

    private open(t: Tile): boolean {
        return isOlmFloor(t) && !this.walls.some((w) => w.tiles.some((c) => sameTile(c, t)));
    }

    /** Fire along the rows either side of [target]: it flies to the far end of each row and runs back towards Olm. */
    fireWall(head: HeadAim, target: SimPlayer): void {
        const row = target.tile.z;
        const mouth = mouthTile(head.side, head.zone);
        const far = head.side === "east" ? OLM_ARENA.minX : OLM_ARENA.maxX;
        const wall: Wall = { row, tiles: [], closed: false, npcs: [] };
        this.launchSound(WALL_SOUND, mouth);
        for (const z of [row - 1, row + 1]) {
            const end = { x: far, z };
            this.fx.projectile(mouth, end, WALL_TRAVEL, WALL_CLOSES, olmShot(head.zone, "floor"));
            for (const x of this.arena.columns) {
                const t = { x, z };
                if (!isOlmFloor(t)) continue;
                wall.tiles.push(t);
                if (x !== far) this.after(WALL_CLOSES, () => this.fx.projectile(end, t, WALL_SPREAD, 1, olmFlameSpread(Math.abs(x - far))));
            }
        }
        this.walls.push(wall);
        this.after(WALL_CLOSES, () => this.closeWall(wall));
        this.after(WALL_BURNS, () => {
            wall.npcs = wall.tiles.map((t) => this.arena.spawn(FIREWALL_NPC, t));
        });
        this.after(WALL_ENDS, () => {
            for (const p of this.arena.players()) {
                if (p.tile.z !== wall.row) continue;
                this.fx.hazard(p, this.fx.roll(WALL_TRAPPED), 0, "Flame wall");
                this.fx.message("You are scorched by the imbued flames.");
            }
            wall.npcs.forEach((n) => this.arena.despawn(n));
            this.walls.splice(this.walls.indexOf(wall), 1);
        });
    }

    /** Whoever stands on the wall as it closes is hit, and leaps off it unless they step away that tick. */
    private closeWall(wall: Wall): void {
        wall.closed = true;
        const on = (p: SimPlayer) => wall.tiles.some((t) => sameTile(t, p.tile));
        for (const p of this.arena.players().filter(on)) {
            this.fx.hazard(p, this.fx.roll(WALL_LEAP), 0, "Flame wall");
            this.fx.message("You leap away from the flame, getting slightly scorched in the process.");
            this.after(1, () => {
                if (!on(p)) return;
                const outward = { x: p.tile.x, z: p.tile.z + (p.tile.z < wall.row ? -1 : 1) };
                this.fx.teleport(p, this.open(outward) ? outward : { x: p.tile.x, z: wall.row });
            });
        }
    }

    /**
     * Puts out one segment of flame (wiki: water douses "a segment"), leaving a gap a trapped player walks out
     * through: the tile opens a tick later, the flame is gone a tick after that. Whoever is still between the walls
     * when they burn out is hit as before.
     */
    douse(npc: SimNpc): boolean {
        const wall = this.walls.find((w) => w.npcs.includes(npc));
        if (!wall || this.doused.has(npc)) return false;
        this.doused.add(npc);
        this.after(1, () => {
            wall.tiles = wall.tiles.filter((t) => !sameTile(t, npc.tile));
        });
        this.after(2, () => {
            this.doused.delete(npc);
            if (!wall.npcs.includes(npc)) return;
            wall.npcs.splice(wall.npcs.indexOf(npc), 1);
            this.arena.despawn(npc);
        });
        return true;
    }

    /** Bolts in different columns, each running the length of the room north or south, a tile a tick. */
    lightning(enraged: boolean): void {
        const columns = this.fx.random.shuffle(this.arena.columns).slice(0, enraged ? ENRAGED_BOLTS : BOLTS);
        for (const x of columns) {
            const rows = Array.from({ length: OLM_ARENA.maxZ - OLM_ARENA.entranceZ + 1 }, (_, i) => ({ x, z: OLM_ARENA.entranceZ + i })).filter(isOlmFloor);
            if (this.fx.random.bool()) rows.reverse();
            rows.forEach((t, step) => {
                if (step === 0) this.strike(t, enraged);
                else this.after(step, () => this.strike(t, enraged));
            });
        }
    }

    private strike(t: Tile, enraged: boolean): void {
        this.fx.spot(LIGHTNING, t);
        this.fx.sound(LIGHTNING_SOUND, t, 3);
        for (const p of this.arena.players()) {
            if (!sameTile(p.tile, t)) continue;
            this.fx.hazard(p, this.fx.roll(enraged ? ENRAGED_LIGHTNING_DAMAGE : LIGHTNING_DAMAGE), 0, "Lightning");
            this.fx.message("You've been electrocuted to the spot!", RED);
            if (p.overhead) this.fx.message("You've been injured and can't use protection prayers!", HIGHLIGHT_RED);
            p.overhead = null;
            p.protectionLockTicks = LIGHTNING_PRAYER_LOCK;
            p.frozenTicks = Math.max(p.frozenTicks, enraged ? ENRAGED_LIGHTNING_BIND : LIGHTNING_BIND);
        }
    }

    /**
     * Swaps each pair after a delay; damage grows with how far apart the pair stands then and lands a tick later, no
     * more than the hitpoints they have at the swap. Someone with no partner is taken to a random tile of the room.
     */
    portals(pairs: Array<[SimPlayer, SimPlayer | null]>, enraged: boolean): void {
        pairs.forEach(([a, b], index) => {
            const colour = PORTAL_SPOTS[index % PORTAL_SPOTS.length];
            const alone = b ? null : this.portalTile(a.tile);
            const mark = (elapsed: number) => {
                this.fx.spot(colour, a);
                if (b) this.fx.spot(colour, b);
                else if (elapsed >= PORTAL_SHOWN) this.fx.spot(colour, alone!);
            };
            mark(0);
            for (let t = PORTAL_MARK_EVERY; t <= PORTAL_TICKS; t += PORTAL_MARK_EVERY) this.after(t, () => mark(t));
            this.after(PORTAL_TICKS, () => {
                const from = a.tile;
                const dest = b ? b.tile : alone!;
                const distance = chebyshev(from, dest);
                if (distance === 0) {
                    this.fx.message("The teleport attack has no effect!");
                    return;
                }
                this.fx.sound(WARP_SOUND, from, 3);
                const damage = Math.floor(distance * (enraged ? ENRAGED_PORTAL_DAMAGE : PORTAL_DAMAGE));
                if (b) {
                    this.fx.teleport(b, from);
                    this.fx.hazard(b, damage, 1, "Teleport");
                } else this.fx.message("As you had no pairing... you are taken to a random spot.");
                this.fx.teleport(a, dest);
                this.fx.hazard(a, damage, 1, "Teleport");
            });
        });
    }

    private portalTile(from: Tile): Tile {
        const floor = this.arena.columns.flatMap((x) =>
            Array.from({ length: OLM_ARENA.maxZ - OLM_ARENA.minZ + 1 }, (_, i) => ({ x, z: OLM_ARENA.minZ + i })),
        );
        return this.fx.random.pick(floor.filter((t) => isOlmFloor(t) && !sameTile(t, from)));
    }

    /** Two safe pools on the floor the head faces; anyone off them loses a fifth of their hitpoints to Olm. */
    siphon(head: HeadAim): void {
        const mouth = mouthTile(head.side, head.zone);
        this.fx.message("The Great Olm prepares to absorb energy from anyone unprotected...");
        this.launchSound(SPIT_SOUND, mouth);
        const pools = this.aimed(mouth, SIPHON_POOLS);
        for (const t of pools) {
            const cycles = slowCycles(chebyshev(mouth, t));
            this.fx.projectile(mouth, t, SIPHON_TRAVEL, Math.ceil(cycles / CYCLES), olmShot(head.zone, "floor"));
            this.fx.spot(SIPHON_SPOT, t, 0, cycles);
            for (const again of SIPHON_RESENT) this.after(again, () => this.fx.spot(SIPHON_SPOT, t));
        }
        this.after(SIPHON_TICKS, () => {
            for (const p of this.arena.players()) {
                if (pools.some((s) => sameTile(s, p.tile))) continue;
                const damage = Math.min(p.hp, Math.floor(p.hp / 5) + 1);
                this.fx.hazard(p, damage, 0, "Life siphon");
                this.fx.spot(SIPHON_HIT, p);
                this.fx.sound(SIPHON_HIT_SOUND, mouth, 10);
                this.siphonHealed += damage * SIPHON_HEAL_MULTIPLIER;
            }
        });
    }

    private aimed(mouth: Tile, count: number): Tile[] {
        return spreadTiles(facedFloor(mouth), count, (bound) => this.fx.random.nextInt(bound));
    }

    private launchSound(name: string, mouth: Tile): void {
        this.fx.sound(name, mouth, 15, LAUNCH_SOUND_DELAY);
    }

    /** A pool hurts from the tick after it appears up to and including the tick it goes. */
    private tickPools(players: SimPlayer[]): void {
        for (const p of players) {
            if (!this.pools.has(tileKey(p.tile))) continue;
            this.fx.hazard(p, this.fx.roll(POOL_DAMAGE), 0, "Acid pool");
            p.poison = Math.max(p.poison, POOL_POISON);
        }
        for (const [key, pool] of [...this.pools]) {
            if (this.now < pool.ends) continue;
            this.fx.delLoc(pool.loc);
            this.pools.delete(key);
        }
    }

    /** Acid lands under a dripping player and on the tile a run passed over. */
    private tickDrips(players: SimPlayer[]): void {
        for (const [p, drip] of [...this.drips]) {
            if (!players.includes(p)) {
                this.drips.delete(p);
                continue;
            }
            const passed = { x: Math.trunc((drip.last.x + p.tile.x) / 2), z: Math.trunc((drip.last.z + p.tile.z) / 2) };
            if (chebyshev(drip.last, p.tile) === 2) this.acidPool(passed, DRIP_POOL_TICKS);
            this.acidPool(p.tile, DRIP_POOL_TICKS);
            drip.last = p.tile;
            if (--drip.left <= 0) this.drips.delete(p);
        }
    }

    private tickBurns(players: SimPlayer[]): void {
        const spread: SimPlayer[] = [];
        for (const [p, burn] of [...this.burns]) {
            if (!players.includes(p)) {
                this.burns.delete(p);
                continue;
            }
            if (burn.wait-- > 0) continue;
            burn.wait = BURN_INTERVAL - 1;
            this.fx.say(p, BURN_YELL);
            this.fx.spot(BURN_SPOT, p);
            this.fx.sound(BURN_PULSE_SOUND);
            for (const stat of BURN_STATS) p.drain(stat, BURN_DRAIN);
            this.fx.hazard(p, BURN_DAMAGE, 1, "Burn with me");
            for (const other of players) {
                if (other !== p && !this.burns.has(other) && chebyshev(other.tile, p.tile) <= 1) spread.push(other);
            }
            if (--burn.hits > 0) continue;
            this.burns.delete(p);
            this.fx.message("You feel the deep burning inside dissipate.");
        }
        for (const p of spread) {
            if (this.burns.has(p)) continue;
            this.fx.say(p, BURN_SPREAD);
            this.burns.set(p, { hits: BURN_HITS, wait: BURN_INTERVAL - 1 });
        }
    }
}

const RED = "ff0000";
const HIGHLIGHT_RED = "ff3045";
const LAUNCH_SOUND_DELAY = 12;
const SPIT_SOUND = "synth.bane_tolna_spit";
const SPLASH_SOUND = "synth.barbassault_splat";
const BURN_SOUND = "synth.dragonbreath";
const BURN_PULSE_SOUND = "synth.salamander_scorch";
const CRY_SOUND = "synth.brawler_cry";
const WALL_SOUND = "synth.dragonslayer_dragonbreath";
const CRYSTAL_SOUND = "synth.kr_smash_window";
const EXPLODE_SOUND = "synth._100_cauldron_explodes";
const WAVE_SOUND = "synth.godwars_avatar_footsteps";
const LIGHTNING_SOUND = "synth.godwars_saradomin_magic_impact";
const WARP_SOUND = "synth.teleport_all";
const SIPHON_HIT_SOUND = "synth.crumble_hit";
const WAVE_SOUND_TILE = { x: 33, z: 43 };

const AROUND = [
    [-1, 1],
    [0, 1],
    [1, 1],
    [-1, 0],
    [1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
] as const;

const ACID_POOL = "loc.olm_acid_pool";
const ACID_SPIT = "spotanim.olm_acid_spit";
/** Pools in a solo raid's spray, as often as each count was recorded (7: 3, 8: 9, 9: 3, 10: 1). */
const SPRAY_COUNTS = [7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 10] as const;
const SPRAY_POOL_TICKS = 14;
const DRIP_POOL_TICKS = 15;
const DRIP_TICKS = 20;
const ENRAGED_DRIP_TICKS = 24;
const POOL_POISON = 2;
const POOL_DAMAGE = range(3, 6);

const BURN_TRAVEL = "spotanim.olm_burnwithme_travel";
const BURN_SPOT = "spotanim.olm_burnwithme_pl_spot";
const BURN_HITS = 6;
const BURN_INTERVAL = 8;
const BURN_DAMAGE = 5;
const BURN_DRAIN = 2;
const BURN_SPREAD = "I will burn with you.";
const BURN_YELL = "Burn with me!";
const BURN_STATS: Stat[] = ["attack", "strength", "defence", "ranged", "magic", "prayer"];

const FALLING = "spotanim.olm_crystalrock_falling";
const FALL_SHADOW = "spotanim.gargboss_debris_shadow_120";
const FALL_SHATTER = "spotanim.olm_crystal_explode";
const FALL_SHATTER_HEIGHT = 20;
const FALL_TICKS = 4;
const FALL_DIRECT: Range = range(15, 25);
const FALL_BESIDE: Range = range(10, 16);
const WAVE_GAP = 2;
const WAVE_SPREAD = 3;

const TARGET_AURA = "spotanim.sp_attackglow_red";
const TARGET_CRYSTAL = "spotanim.olm_crystal_bomb_travel";
const TARGET_SHATTER = "spotanim.olm_crystalwave_shatter";
const TARGET_SHATTER_HEIGHT = 10;
const TARGET_CRYSTALS = 11;
const TARGET_CRYSTAL_GAP = 2;
const TARGET_FALL_TICKS = 2;
const TARGET_CRYSTAL_DAMAGE = range(10, 20);

const BOMB_LOC = "loc.olm_crystal_bomb";
const BOMB_TRAVEL = "spotanim.olm_crystalrock_falling";
const BOMB_EXPLODE = "spotanim.olm_crystal_bomb_explode";
const BOMB_EXPLODE_HEIGHT = 40;
const BOMBS = 1;
const ENRAGED_BOMBS = 2;
const BOMB_TICKS = 11;
const BOMB_RADIUS = 3;
const BOMB_STEP = 15;

const CRYSTAL_SMALL = "loc.olm_crystal_attack_small";
const CRYSTAL_LARGE = "loc.olm_crystal_attack_large";
const CRYSTAL_SHATTER = "spotanim.raids_olm_central_shattercrystal";
const CRYSTAL_TICKS = 4;
const CRYSTAL_DAMAGE = range(20, 40);

export const FIREWALL_NPC = "npc.olm_firewall_npc";
const WALL_TRAVEL = "spotanim.olm_firewall_travel";
const WALL_SPREAD = "spotanim.olm_firewall_travel_2";
const WALL_CLOSES = 2;
const WALL_BURNS = 4;
const WALL_ENDS = 11;
const WALL_LEAP = range(5, 10);
const WALL_TRAPPED = range(41, 65);

const LIGHTNING = "spotanim.olm_shockwave";
const BOLTS = 4;
const ENRAGED_BOLTS = 5;
const LIGHTNING_BIND = 4;
const ENRAGED_LIGHTNING_BIND = 6;
/** Prayers come back on the eighth tick after the hit. */
const LIGHTNING_PRAYER_LOCK = 7;
const LIGHTNING_DAMAGE = range(5, 15);
const ENRAGED_LIGHTNING_DAMAGE = range(5, 16);

const PORTAL_SPOTS = [
    "spotanim.olm_playerswap_0",
    "spotanim.olm_playerswap_1",
    "spotanim.olm_playerswap_2",
    "spotanim.olm_playerswap_3",
];
const PORTAL_TICKS = 8;
const PORTAL_MARK_EVERY = 2;
/** The random tile's own portal first shows two ticks in. */
const PORTAL_SHOWN = 2;
/** Damage for each tile the swap covers. */
const PORTAL_DAMAGE = 5;
const ENRAGED_PORTAL_DAMAGE = 5.4;

const SIPHON_TRAVEL = "spotanim.olm_healme_spit";
const SIPHON_SPOT = "spotanim.olm_healme_spotanim";
const SIPHON_HIT = "spotanim.crumbleundead_impact";
const SIPHON_POOLS = 2;
const SIPHON_RESENT = [3, 6];
const SIPHON_TICKS = 8;
const SIPHON_HEAL_MULTIPLIER = 5;
