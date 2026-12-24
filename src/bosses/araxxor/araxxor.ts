import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/** Infobox (Araxxor): 1,020 hitpoints, size 7, attacks every 6 ticks and every 4 once enraged. */
export const HITPOINTS = 1020;
export const SIZE = 7;
export const ATTACK_SPEED = 6;
export const ENRAGED_SPEED = 4;
/** "When Araxxor falls below 255 health, he will enter an enrage phase." */
export const ENRAGE_HP = 255;
export const MELEE_MAX = 38;
export const RANGED_MAX = 34;
export const MAGIC_MAX = 21;
/** Protect from Melee caps his melee at 5; Missiles takes ~45% off ranged (max 18), Magic ~50% off magic. */
export const PRAYED_MELEE_CAP = 5;
export const PRAYED_RANGED = 0.55;
export const PRAYED_MAGIC = 0.5;
/** Protect from Melee takes ~66% off the cleave. */
export const PRAYED_CLEAVE = 0.34;
/** Ranged drains 9% Defence and magic 9% Prayer; his hits venom one time in three. */
export const DRAIN = 0.09;
export const VENOM_ODDS = 3;
/** How far his magic and ranged attacks reach. */
export const ATTACK_REACH = 10;
/** "Every six standard attacks, Araxxor will use the same one of three possible special attacks." */
export const SPECIAL_EVERY = 6;
/** "The first egg hatches after three standard attacks ... subsequent eggs hatching after every six standard attacks." */
export const FIRST_HATCH = 3;
export const HATCH_EVERY = 6;
/** Ticks between the standard attack that hatches an egg and the hatching (server capture). */
export const HATCH_DELAY = 3;
export const EGG_HITPOINTS = 65;
export const MINION_HITPOINTS = 58;
export const MINION_MAX = 15;
export const MINION_SPEED = 6;
/** A hatched araxyte starts fighting this many ticks after it hatches (server capture). */
export const MINION_ENGAGE = 5;
export const ACIDIC_REACH = 7;
/** Mirrorbacks take 20% of what Araxxor would take and throw half of that back at you. */
export const MIRROR_REDIRECT = 0.2;
export const MIRROR_RECOIL = 0.5;
/** Ruptura blast by edge distance 0-3: full-health values (wiki), scaled by the ruptura's health left. */
export const RUPTURA_PLAYER = [70, 49, 28, 7] as const;
export const RUPTURA_NPC = [80, 64, 48, 33] as const;
export const RUPTURA_BLAST = 2;
export const RUPTURA_GONE = 4;
/** The acid ball: 3x3, two tiles a tick, ~18 venom damage once per ball, bursts on a wall into a 7x7 splatter. */
export const BALL_SIZE = 3;
export const BALL_STEP = 2;
export const BALL_DAMAGE = { min: 14, max: 18 } as const;
export const BALL_THROW = 2;
export const BURST_BLOBS = 6;
export const SPLATTER_SPREAD = 3;
export const ACIDIC_DEATH_BLOBS = 13;
export const SPRAY_BLOBS = 9;
export const SPRAY_RADIUS = 3;
/**
 * The acid drip lands 4 ticks after the throw (its projectile waits 30 client cycles and flies 90) and drips for
 * 7 ticks, pooling the 6 tiles you leave ("leaving pools behind as they move for 6 ticks").
 */
export const DRIP_LANDS = 4;
export const DRIP_TICKS = 7;
/** Acid pools: venom, and damage "increasingly larger ... (starting from 4) the longer the player stays on them". */
export const POOL_DAMAGE = 4;
export const POOL_STEP = 1;
/** Enraged cleave: when you're within 2 tiles; lands 2 ticks after "Skree!", he stands still 3 ticks. */
export const CLEAVE_REACH = 2;
export const CLEAVE_LANDS = 2;
export const CLEAVE_LOCK = 3;
export const CLEAVE_SELF = { min: 8, max: 12 } as const;
/** Enraging takes 2 ticks of animation, and his first cleave comes 3 ticks after. */
export const ENRAGE_TICKS = 2;
export const ENRAGE_FIRST = 3;
/** Aranea boots dodge his ranged once every 8 ticks and the cleave once every 20. */
export const ARANEA_RANGED = 8;
export const ARANEA_CLEAVE = 20;
/** He appears 5 ticks after you enter and holds his attacks 6 more (server capture). */
export const SPAWN_DELAY = 5;
export const SPAWN_HOLD = 6;

/**
 * The lair (region 14489, local tiles): Araxxor's south-west tile, and the nine egg spots around him in hatching
 * order, clockwise from the south-east (server AraxxorEggs offsets from his south-west tile).
 */
export const BOSS_TILE = tile(47, 22);
export const PLAYER_START = tile(60, 25);
export const EGG_OFFSETS: readonly [number, number][] = [
    [12, -9],
    [6, -12],
    [-1, -11],
    [-6, -8],
    [-11, -1],
    [-10, 8],
    [-2, 13],
    [6, 13],
    [13, 9],
];

export type BroodKind = "acidic" | "mirrorback" | "ruptura";
/** Which egg comes first (and so which special he uses): green acidic -> ball, white mirrorback -> spray, red ruptura -> drip. */
export const EGG_CYCLE: readonly BroodKind[] = ["acidic", "mirrorback", "ruptura"];
export type Special = "ball" | "spray" | "drip";
export const SPECIAL_OF: Record<BroodKind, Special> = { acidic: "ball", mirrorback: "spray", ruptura: "drip" };

export const EGG_NPC: Record<BroodKind, string> = {
    acidic: "npc.araxxor_minion_egg_venom",
    mirrorback: "npc.araxxor_minion_egg_mirrorback",
    ruptura: "npc.araxxor_minion_egg_explode",
};
export const MINION_NPC: Record<BroodKind, string> = {
    acidic: "npc.araxxor_minion_venom",
    mirrorback: "npc.araxxor_minion_mirrorback",
    ruptura: "npc.araxxor_minion_explode",
};

export class Brood {
    hatched = false;
    engageAt = 0;
    nextAttack = 0;
    /** Tick its blast goes off, once it starts to burst (rupturas). */
    blastAt = -1;
    gone = false;

    constructor(
        readonly kind: BroodKind,
        public npc: SimNpc,
    ) {}

    get alive() {
        return !this.gone && this.npc.alive;
    }
}

export type Attack =
    | { kind: "melee" | "ranged" | "magic"; dodged?: boolean }
    | { kind: "cleave"; aim: Tile; tiles: Tile[] }
    | { kind: "special"; special: Special; aim: Tile; tiles?: Tile[] }
    | { kind: "enrage" }
    | { kind: "minion"; brood: Brood }
    | { kind: "burst"; brood: Brood };

export interface Ball {
    /** South-west tile of the 3x3 ball. */
    tile: Tile;
    dx: number;
    dz: number;
    bursting: boolean;
    /** Tiles it moved this tick (the engine glides it). */
    moved: number;
    struck: boolean;
}

export interface AraxxorWorld {
    /** Open floor: no wall or scenery on it. */
    walkable(t: Tile): boolean;
    /** Whether your Defence roll against ranged is no higher than against magic (he picks the weaker). */
    rangedWeaker(): boolean;
    araneaBoots(): boolean;
    envenom(): void;
}

/** Chebyshev distance between two boxes' nearest tiles (0 when they overlap). */
export function edgeDistance(a: Tile, aSize: number, b: Tile, bSize = 1): number {
    const gap = (p: number, ps: number, q: number, qs: number) => Math.max(p - (q + qs - 1), q - (p + ps - 1), 0);
    return Math.max(gap(a.x, aSize, b.x, bSize), gap(a.z, aSize, b.z, bSize));
}

/**
 * The ball rolls along one of eight directions from Araxxor's middle towards [aim]: an axis is dropped when it is
 * under 40% of the other (server capture: offsets (1,-4) rolled straight, (3,-4) diagonally).
 */
export function ballDirection(centre: Tile, aim: Tile): [number, number] {
    const dx = aim.x - centre.x;
    const dz = aim.z - centre.z;
    const ax = Math.abs(dx);
    const az = Math.abs(dz);
    const sx = ax * 5 < az * 2 ? 0 : Math.sign(dx);
    const sz = az * 5 < ax * 2 ? 0 : Math.sign(dz);
    return sx === 0 && sz === 0 ? [0, -1] : [sx, sz];
}

/**
 * The cleave's 1x3 line lies across the blow: a target east or west of his middle gets a north-south line. A target
 * diagonally off one of his corners gets an L around it instead: its own tile and the two beside it towards him
 * ("if attacking while facing south-west the pool will appear both north and east of the player").
 */
export function cleaveLine(boss: Tile, aim: Tile): Tile[] {
    const dx = aim.x - (boss.x + 3);
    const dz = aim.z - (boss.z + 3);
    if (dx !== 0 && Math.abs(dx) === Math.abs(dz) && edgeDistance(boss, SIZE, aim) > 0)
        return [aim, translate(aim, -Math.sign(dx), 0), translate(aim, 0, -Math.sign(dz))];
    const northSouth = Math.abs(dx) > Math.abs(dz);
    return [-1, 0, 1].map((step) => (northSouth ? translate(aim, 0, step) : translate(aim, step, 0)));
}

/**
 * Araxxor against one player (Araxxor, Araxxor/Strategies; timings from the OpenRune server's captures): melee
 * up close, ranged or magic at whichever Defence roll is lower, a special every six standard attacks fixed by the
 * first egg's colour, an egg hatching every six, acid pools that build up damage, and the enraged cleave.
 * Engine-neutral: the region rolls the accuracy-based hits of the [Attack]s and moves the npcs.
 */
export class AraxxorFight {
    readonly boss = new SimNpc("npc.araxxor", BOSS_TILE, HITPOINTS);
    readonly brood: Brood[] = [];
    readonly pools = new Map<string, SimLoc>();
    readonly pattern: number;
    ticks = 0;
    spawned = false;
    enraged = false;
    enraging = false;
    nextAttack = 0;
    standards = 0;
    sinceSpecial = 0;
    hatchIn = FIRST_HATCH;
    /** Ticks he can't move (cleave). */
    lockedFor = 0;
    ball: Ball | null = null;
    drip: { left: number; last: Tile | null; passed: Tile | null } | null = null;
    private onAcid = 0;
    private araneaRangedAt = -ARANEA_RANGED;
    private araneaCleaveAt = -ARANEA_CLEAVE;
    private readonly later: { at: number; run: () => void }[] = [];
    killedAt = -1;
    /** Practice score. */
    acidHits = 0;
    acidDamage = 0;

    constructor(
        readonly fx: Fx,
        readonly player: SimPlayer,
        readonly world: AraxxorWorld,
        pattern?: number,
    ) {
        this.pattern = pattern ?? fx.random.nextInt(EGG_CYCLE.length);
        this.boss.hp = HITPOINTS;
    }

    get special(): Special {
        return SPECIAL_OF[EGG_CYCLE[this.pattern]];
    }

    get dead() {
        return this.killedAt >= 0;
    }

    get speed() {
        return this.enraged ? ENRAGED_SPEED : ATTACK_SPEED;
    }

    private after(ticks: number, run: () => void) {
        this.later.push({ at: this.ticks + ticks, run });
    }

    /** Edge distance from Araxxor to you. */
    distance(): number {
        return edgeDistance(this.boss.tile, SIZE, this.player.tile);
    }

    private spawn() {
        this.spawned = true;
        this.fx.anim(this.boss, "seq.npc_araxxor_01_spawn_01");
        EGG_OFFSETS.forEach(([dx, dz], i) => {
            const kind = EGG_CYCLE[(i + this.pattern) % EGG_CYCLE.length];
            const egg = new Brood(kind, new SimNpc(EGG_NPC[kind], translate(BOSS_TILE, dx, dz), EGG_HITPOINTS));
            this.brood.push(egg);
            this.fx.anim(egg.npc, "seq.egg_araxyte_spawn_01");
        });
        this.nextAttack = this.ticks + SPAWN_HOLD;
    }

    tick(): Attack[] {
        this.ticks++;
        const attacks: Attack[] = [];
        if (!this.spawned) {
            if (this.ticks >= SPAWN_DELAY) this.spawn();
            return attacks;
        }
        for (const job of this.later.filter((j) => j.at <= this.ticks)) {
            this.later.splice(this.later.indexOf(job), 1);
            if (!this.dead) job.run();
        }
        if (this.lockedFor > 0) this.lockedFor--;
        this.rollBall();
        this.dripTick();
        this.acidTick();
        if (this.dead) return attacks;
        if (!this.boss.alive) {
            this.die();
            return attacks;
        }
        const own = this.attack();
        if (own) attacks.push(own);
        for (const brood of this.brood) {
            const a = this.broodTurn(brood);
            if (a) attacks.push(a);
        }
        return attacks;
    }

    private die() {
        this.killedAt = this.ticks;
        this.ball = null;
        this.drip = null;
        for (const brood of this.brood) {
            if (!brood.alive) continue;
            if (brood.hatched) brood.npc.hp = 0;
            else this.fx.anim(brood.npc, "seq.egg_araxyte_death_01");
        }
        for (const loc of this.pools.values()) this.fx.delLoc(loc);
        this.pools.clear();
    }

    private attack(): Attack | null {
        if (this.enraging || this.ticks < this.nextAttack) return null;
        if (!this.enraged && this.boss.hp <= ENRAGE_HP) return this.enrage();
        if (this.sinceSpecial >= SPECIAL_EVERY) {
            this.sinceSpecial = 0;
            this.nextAttack = this.ticks + this.speed;
            return this.specialAttack();
        }
        const distance = this.distance();
        let attack: Attack;
        if (this.enraged && distance <= CLEAVE_REACH) attack = this.cleave();
        else if (!this.enraged && distance <= 1) {
            this.fx.anim(this.boss, "seq.npc_araxxor_01_attack_melee_01");
            attack = { kind: "melee" };
        } else if (distance <= ATTACK_REACH) {
            if (this.world.rangedWeaker()) {
                this.fx.anim(this.boss, "seq.npc_araxxor_01_acid_cannon_01");
                attack = { kind: "ranged", dodged: this.aranea("ranged") };
            } else {
                this.fx.anim(this.boss, "seq.npc_araxxor_01_attack_magic_01");
                attack = { kind: "magic" };
            }
        } else return null;
        this.nextAttack = this.ticks + this.speed;
        this.standard();
        return attack;
    }

    /** Counts one standard attack towards the next special and the next hatching. */
    private standard() {
        this.standards++;
        this.sinceSpecial++;
        if (--this.hatchIn === 0) {
            this.hatchIn = HATCH_EVERY;
            this.after(HATCH_DELAY, () => this.hatchNext());
        }
    }

    private aranea(kind: "ranged" | "cleave"): boolean {
        if (!this.world.araneaBoots()) return false;
        const cooldown = kind === "ranged" ? ARANEA_RANGED : ARANEA_CLEAVE;
        const last = kind === "ranged" ? this.araneaRangedAt : this.araneaCleaveAt;
        if (this.ticks - last < cooldown) return false;
        if (kind === "ranged") this.araneaRangedAt = this.ticks;
        else this.araneaCleaveAt = this.ticks;
        this.fx.message("Your Aranea boots let you avoid the spider-based attack.");
        return true;
    }

    private enrage(): Attack {
        this.enraging = true;
        this.fx.anim(this.boss, "seq.npc_araxxor_01_enrage_transition_01");
        this.after(ENRAGE_TICKS, () => {
            this.enraging = false;
            this.enraged = true;
            this.fx.anim(this.boss, "seq.npc_araxxor_01_enrage_transition_02");
            this.nextAttack = this.ticks + ENRAGE_FIRST;
        });
        return { kind: "enrage" };
    }

    private cleave(): Attack {
        const aim = this.player.tile;
        const under = edgeDistance(this.boss.tile, SIZE, aim) === 0;
        const tiles = cleaveLine(this.boss.tile, aim);
        this.fx.anim(this.boss, "seq.npc_araxxor_01_attack_melee_enraged_01");
        this.fx.say(this.boss, "Skree!");
        this.lockedFor = CLEAVE_LOCK;
        this.after(CLEAVE_LANDS, () => {
            for (const brood of this.brood) {
                if (!brood.alive || !brood.hatched) continue;
                if (tiles.some((t) => edgeDistance(brood.npc.tile, 2, t) === 0)) this.hurtNpc(brood.npc, this.fx.roll({ min: 0, max: MELEE_MAX }));
            }
            if (tiles.some((t) => edgeDistance(this.boss.tile, SIZE, t) === 0)) this.hurtNpc(this.boss, this.fx.roll(CLEAVE_SELF));
            if (!this.aranea("cleave") && tiles.some((t) => sameTile(t, this.player.tile))) {
                const rolled = this.fx.roll({ min: 0, max: MELEE_MAX });
                this.fx.hazard(this.player, this.player.protects("melee") ? Math.floor(rolled * PRAYED_CLEAVE) : rolled, 0, "Cleave", "melee");
            }
            for (const t of under ? [aim] : tiles) this.pool(t);
        });
        return { kind: "cleave", aim, tiles };
    }

    /** Damage straight off an npc's hitpoints (cleave, ruptura blast); the region shows the splat. */
    readonly npcHits: { npc: SimNpc; damage: number }[] = [];

    private hurtNpc(npc: SimNpc, damage: number) {
        const dealt = Math.min(npc.hp, damage);
        npc.hp -= dealt;
        this.npcHits.push({ npc, damage: dealt });
    }

    private specialAttack(): Attack {
        const aim = this.player.tile;
        switch (this.special) {
            case "ball":
                this.fx.anim(this.boss, "seq.npc_araxxor_01_attack_ranged_01");
                this.after(BALL_THROW, () => this.startBall(aim));
                return { kind: "special", special: "ball", aim };
            case "spray": {
                this.fx.anim(this.boss, "seq.npc_araxxor_01_attack_acid_spray_01");
                const tiles = this.scatter(aim, SPRAY_BLOBS, SPRAY_RADIUS, false, true);
                for (const t of tiles) this.blob(this.centre(), t);
                return { kind: "special", special: "spray", aim, tiles };
            }
            case "drip":
                this.fx.anim(this.boss, "seq.npc_araxxor_01_attack_acid_leak_01");
                this.fx.projectile(this.centre(), this.player, "spotanim.araxxor_pools_proj", DRIP_LANDS, { start: 170, end: 30, delay: 30, travel: Math.min(90, DRIP_LANDS * 30 - 30), angle: 35, progress: 200 });
                this.after(DRIP_LANDS, () => {
                    this.fx.message("Araxxor covers you in venom. It slowly drips off you and covers the floor.", "ff3045");
                    this.drip = { left: DRIP_TICKS, last: null, passed: null };
                });
                return { kind: "special", special: "drip", aim };
        }
    }

    centre(): Tile {
        return translate(this.boss.tile, 3, 3);
    }

    /** Flight ticks of an acid blob [distance] tiles (server: lands at 70 + 10 a tile client cycles, 30 a tick). */
    private blobTicks(distance: number) {
        return Math.max(1, Math.floor((70 + 10 * Math.max(1, distance)) / 30));
    }

    private blob(from: Tile, to: Tile) {
        const ticks = this.blobTicks(chebyshev(from, to));
        this.fx.projectile(from, to, "spotanim.araxxor_pools_proj", ticks, { start: 170, end: 0, delay: 30, travel: ticks * 30 - 30, angle: 35, progress: 200 });
        this.after(ticks, () => {
            this.fx.spot("spotanim.araxxor_pools_splash", to);
            if (sameTile(to, this.player.tile)) this.acidHit();
            this.pool(to);
        });
    }

    private scatter(centre: Tile, count: number, spread: number, skipCentre: boolean, allowRepeat = false): Tile[] {
        const tiles: Tile[] = [];
        for (let attempt = 0; tiles.length < count && attempt < 40; attempt++) {
            const t = translate(centre, this.fx.random.nextInt(spread * 2 + 1) - spread, this.fx.random.nextInt(spread * 2 + 1) - spread);
            if (skipCentre && sameTile(t, centre)) continue;
            if (!this.world.walkable(t)) continue;
            if (!allowRepeat && tiles.some((o) => sameTile(o, t))) continue;
            tiles.push(t);
        }
        return tiles;
    }

    pool(t: Tile) {
        if (!this.world.walkable(t) || this.pools.has(tileKey(t))) return;
        this.pools.set(tileKey(t), this.fx.addLoc("loc.araxxor_acidpool", t));
    }

    private acidHit() {
        const damage = POOL_DAMAGE + POOL_STEP * Math.max(0, this.onAcid - 1);
        this.fx.hazard(this.player, damage, 0, "Acid pools");
        this.world.envenom();
        this.acidHits++;
        this.acidDamage += damage;
    }

    /** Standing in acid hurts every tick, a little more each tick you stay. */
    private acidTick() {
        if (this.pools.has(tileKey(this.player.tile))) {
            this.onAcid++;
            this.acidHit();
        } else this.onAcid = 0;
    }

    private startBall(aim: Tile) {
        const centre = this.centre();
        const [dx, dz] = ballDirection(centre, aim);
        const at = translate(centre, dx * 3 - 1, dz * 3 - 1);
        this.ball = { tile: at, dx, dz, bursting: false, moved: 0, struck: false };
        this.sweep(at, translate(at, dx * BALL_STEP, dz * BALL_STEP));
    }

    private sweep(from: Tile, to: Tile) {
        const ball = this.ball!;
        const p = this.player.tile;
        const minX = Math.min(from.x, to.x);
        const maxX = Math.max(from.x, to.x) + BALL_SIZE - 1;
        const minZ = Math.min(from.z, to.z);
        const maxZ = Math.max(from.z, to.z) + BALL_SIZE - 1;
        if (ball.struck || p.x < minX || p.x > maxX || p.z < minZ || p.z > maxZ) return;
        ball.struck = true;
        this.fx.hazard(this.player, this.fx.roll(BALL_DAMAGE), 1, "Acid ball");
        this.world.envenom();
    }

    /** How many of its two steps stay on open floor, counting the row its body leads with. */
    private openStride(middle: Tile, dx: number, dz: number): number {
        let stride = 0;
        for (let step = 1; step <= BALL_STEP; step++) {
            const next = translate(middle, dx * step, dz * step);
            const front = translate(middle, dx * (step + 1), dz * (step + 1));
            if (!this.world.walkable(next) || !this.world.walkable(front)) break;
            stride = step;
        }
        return stride;
    }

    private rollBall() {
        const ball = this.ball;
        if (!ball) return;
        ball.moved = 0;
        if (ball.bursting) {
            this.ball = null;
            return;
        }
        const middle = translate(ball.tile, 1, 1);
        this.pool(middle);
        this.pool(translate(middle, -ball.dx, -ball.dz));
        const stride = this.openStride(middle, ball.dx, ball.dz);
        if (stride > 0) {
            const to = translate(ball.tile, ball.dx * stride, ball.dz * stride);
            this.sweep(ball.tile, to);
            ball.tile = to;
            ball.moved = stride;
        }
        if (stride < BALL_STEP) {
            ball.bursting = true;
            const from = translate(ball.tile, 1 - ball.dx, 1 - ball.dz);
            for (const t of this.scatter(from, BURST_BLOBS, SPLATTER_SPREAD, true)) this.blob(from, t);
        }
    }

    private dripTick() {
        const drip = this.drip;
        if (!drip) return;
        this.fx.spot("spotanim.araxxor_venom_drip", this.player);
        if (drip.last) this.pool(drip.last);
        if (drip.passed) this.pool(drip.passed);
        const now = this.player.tile;
        const last = drip.last;
        drip.passed = last && chebyshev(last, now) === 2 ? translate(last, Math.sign(now.x - last.x), Math.sign(now.z - last.z)) : null;
        drip.last = now;
        if (--drip.left <= 0) this.drip = null;
    }

    private hatchNext() {
        const egg = this.brood.find((b) => !b.hatched && b.alive);
        if (!egg) return;
        const taken = EGG_HITPOINTS - egg.npc.hp;
        egg.gone = true;
        if (taken >= MINION_HITPOINTS) return;
        const minion = new Brood(egg.kind, new SimNpc(MINION_NPC[egg.kind], egg.npc.tile, MINION_HITPOINTS));
        minion.npc.hp = MINION_HITPOINTS - taken;
        minion.hatched = true;
        minion.engageAt = this.ticks + MINION_ENGAGE;
        this.brood.push(minion);
        this.fx.anim(minion.npc, "seq.npc_araxyte02_hatch");
        this.fx.spot(`spotanim.araxyte_${egg.kind === "acidic" ? "acid" : egg.kind === "ruptura" ? "explosive" : "mirrorback"}_spider_egg`, minion.npc.tile);
    }

    /** One hatched araxyte's turn: acidics shoot off-tick from Araxxor, mirrorbacks bite, rupturas burst beside you. */
    private broodTurn(brood: Brood): Attack | null {
        if (!brood.hatched || brood.gone) return null;
        if (!brood.npc.alive) {
            brood.gone = true;
            if (brood.kind === "acidic") this.acidicDeath(brood);
            return null;
        }
        if (this.ticks < brood.engageAt) return null;
        const distance = edgeDistance(brood.npc.tile, 2, this.player.tile);
        if (brood.kind === "ruptura") {
            if (brood.blastAt < 0 && distance <= 1) {
                brood.blastAt = this.ticks + RUPTURA_BLAST;
                this.fx.anim(brood.npc, "seq.npc_araxyte_explode");
                this.after(RUPTURA_BLAST, () => this.rupturaBlast(brood));
                this.after(RUPTURA_GONE, () => (brood.gone = true));
                return { kind: "burst", brood };
            }
            return null;
        }
        if (brood.nextAttack === 0) brood.nextAttack = this.offTick(brood.engageAt);
        if (this.ticks < brood.nextAttack) return null;
        const reach = brood.kind === "acidic" ? ACIDIC_REACH : 1;
        if (distance > reach || distance === 0) return null;
        brood.nextAttack = this.ticks + MINION_SPEED;
        this.fx.anim(brood.npc, brood.kind === "acidic" ? "seq.npc_araxyte_acidic_01_attack" : "seq.npc_araxyte_mirror_back_01_attack");
        return { kind: "minion", brood };
    }

    /** The first tick from [from] halfway between Araxxor's attacks. */
    private offTick(from: number): number {
        let t = from;
        while ((((this.nextAttack - t) % this.speed) + this.speed) % this.speed !== Math.floor(this.speed / 2)) t++;
        return t;
    }

    /** A ruptura killed before its fuse runs out doesn't go off ("If they are killed normally they will not explode"). */
    private rupturaBlast(ruptura: Brood) {
        if (!ruptura.npc.alive) return;
        const health = ruptura.npc.hp / MINION_HITPOINTS;
        this.fx.spot("spotanim.araxyte_explosive_spider_explosion", ruptura.npc.tile);
        const toPlayer = edgeDistance(ruptura.npc.tile, 2, this.player.tile);
        if (toPlayer < RUPTURA_PLAYER.length) this.fx.hazard(this.player, Math.round(RUPTURA_PLAYER[toPlayer] * health), 0, "Ruptura explosion");
        const targets: [SimNpc, number][] = [[this.boss, SIZE], ...this.brood.filter((b) => b !== ruptura && b.alive).map((b) => [b.npc, 2] as [SimNpc, number])];
        for (const [npc, size] of targets) {
            const d = edgeDistance(ruptura.npc.tile, 2, npc.tile, size);
            if (d < RUPTURA_NPC.length) this.hurtNpc(npc, Math.round(RUPTURA_NPC[d] * health));
        }
        ruptura.npc.hp = 0;
    }

    private acidicDeath(acidic: Brood) {
        const middle = translate(acidic.npc.tile, 1, 1);
        this.fx.spot("spotanim.araxyte_acid_spider_explosion", acidic.npc.tile);
        for (const t of this.scatter(middle, ACIDIC_DEATH_BLOBS, SPLATTER_SPREAD, false)) this.blob(middle, t);
    }

    /** A hit on Araxxor: a living mirrorback takes 20% of it and throws half of that back at you. */
    bossHit(damage: number): number {
        const mirror = this.brood.find((b) => b.hatched && b.kind === "mirrorback" && b.alive);
        const redirected = mirror ? Math.floor(damage * MIRROR_REDIRECT) : 0;
        if (mirror && redirected > 0) {
            this.hurtNpc(mirror.npc, redirected);
            const recoil = Math.floor(redirected * MIRROR_RECOIL);
            if (recoil > 0) this.fx.hazard(this.player, recoil, 1, "Mirrorback recoil");
        }
        const dealt = Math.min(this.boss.hp, damage - redirected);
        this.boss.hp -= dealt;
        return dealt;
    }

    /** A melee hit on a mirrorback from beside it comes half back at you. */
    mirrorHit(brood: Brood, damage: number, melee: boolean): number {
        const dealt = Math.min(brood.npc.hp, damage);
        brood.npc.hp -= dealt;
        if (melee && brood.kind === "mirrorback" && brood.hatched && edgeDistance(brood.npc.tile, 2, this.player.tile) <= 1) {
            const recoil = Math.floor(dealt * MIRROR_RECOIL);
            if (recoil > 0) this.fx.hazard(this.player, recoil, 1, "Mirrorback recoil");
        }
        return dealt;
    }
}
