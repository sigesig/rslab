import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { BEAM_SWEEP_A, BEAM_SWEEP_B, WINDMILL } from "../../generated/wardens.js";
import { ToaScaling } from "../scaling.js";

/**
 * The Wardens, phases one and two (region 15184, plane 1). Phase one: the player hits the obelisk
 * while it feeds both wardens energy orbs; a full warden fires pyramids (UFOs) or a charged shot;
 * standing in a trough blocks the orbs for 3 damage each. The warden fed less is destroyed when the
 * obelisk breaks. Phase two: the other warden fights behind a prayer shield until its core is
 * knocked out, the core takes five times the damage, and the obelisk runs its skull, beam and
 * windmill specials meanwhile. Port of raid/encounter/wardens/*.kt, checked against the wiki.
 */

export type God = "elidinis" | "tumeken";
export const GODS: readonly God[] = ["elidinis", "tumeken"];
export const other = (god: God): God => (god === "elidinis" ? "tumeken" : "elidinis");

type Lane = "middle" | "north" | "south";
const LANE_DZ: Record<Lane, number> = { middle: 0, north: 1, south: -1 };

export interface GodInfo {
    readonly name: string;
    readonly tile: Tile;
    readonly orbSide: number;
    readonly arenaX: number;
    readonly lanes: readonly Lane[];
    readonly pyramidParity: number;
    readonly colour: string;
    readonly ball: string;
    readonly pyramid: string;
    readonly pyramidLoad: string;
    readonly coreProjectile: string;
    /** Phase two's first form and the style its shield takes; it swaps forms each time it stands up. */
    readonly phaseTwoStyle: "magic" | "ranged";
    readonly maxHit: number;
    readonly forms: {
        readonly inactive: string;
        readonly active: string;
        readonly phaseTwo: string;
        readonly phaseTwoAlt: string;
        readonly exposed: string;
        readonly destroyed: string;
        readonly core: string;
    };
}

export const GOD: Record<God, GodInfo> = {
    elidinis: {
        name: "Elidinis' Warden",
        tile: tile(16, 32),
        orbSide: -1,
        arenaX: 21,
        lanes: ["middle", "north", "south"],
        pyramidParity: 1,
        colour: "3366ff",
        ball: "spotanim.spotanim_wardens_phase01_ball02",
        pyramid: "loc.toa_wardens_pyramid01",
        pyramidLoad: "loc.toa_wardens_pyramid01_load",
        coreProjectile: "spotanim.projectile_warden_elidinis_core",
        phaseTwoStyle: "magic",
        maxHit: 20,
        forms: {
            inactive: "npc.toa_warden_elidinis_phase1_inactive",
            active: "npc.toa_warden_elidinis_phase1",
            phaseTwo: "npc.toa_warden_elidinis_phase2_mage",
            phaseTwoAlt: "npc.toa_warden_elidinis_phase2_range",
            exposed: "npc.toa_warden_elidinis_phase2_exposed",
            destroyed: "npc.toa_warden_elidinis_phase3_inactive",
            core: "npc.toa_warden_elidinis_core",
        },
    },
    tumeken: {
        name: "Tumeken's Warden",
        tile: tile(44, 32),
        orbSide: 1,
        arenaX: 38,
        lanes: ["south", "north", "middle"],
        pyramidParity: 0,
        colour: "ff8e32",
        ball: "spotanim.spotanim_wardens_phase01_ball01",
        pyramid: "loc.toa_wardens_pyramid02",
        pyramidLoad: "loc.toa_wardens_pyramid02_load",
        coreProjectile: "spotanim.projectile_warden_tumeken_core",
        phaseTwoStyle: "ranged",
        maxHit: 22,
        forms: {
            inactive: "npc.toa_warden_tumeken_phase1_inactive",
            active: "npc.toa_warden_tumeken_phase1",
            phaseTwo: "npc.toa_warden_tumeken_phase2_range",
            phaseTwoAlt: "npc.toa_warden_tumeken_phase2_mage",
            exposed: "npc.toa_warden_tumeken_phase2_exposed",
            destroyed: "npc.toa_warden_tumeken_phase3_inactive",
            core: "npc.toa_warden_tumeken_core",
        },
    },
};

export const WARDEN_SIZE = 5;
export const WARDEN_RADIUS = 2;
export const OBELISK_CENTRE = tile(32, 34);
export const OBELISK_TILE = tile(31, 33);
export const OBELISK_SIZE = 3;
export const OSMUMTEN_TILE = tile(32, 38);
export const PLAYER_START = tile(32, 40);
export const ARENA_MIN = tile(21, 22);
export const ARENA_MAX = tile(43, 46);
export const PYRAMID_SIZE = 3;

const ORB_SPAWN_OFFSET = 3;
const ORB_BLOCK_FIRST = 2;
const LANE_STEPS = 8;
const PYRAMID_ORIGIN = tile(22, 21);
const PYRAMID_STEP = 3;
const PYRAMID_COLUMNS = 7;
const PYRAMID_ROWS = 9;

export const OBELISK_HP = 260;
export const SHIELD_HP = 140;
export const REAL_HP = 4500;
const REAL_RAID_HP_FACTOR = 0.25;

export const MAX_CHARGE = 100;
const PASSIVE_EVEN = 2;
const PASSIVE_ODD = 1;
const ORB_CHARGE = 2;
const HASTE_FACTOR = 2;
export const BLOCK_DAMAGE = 3;
const ORB_FIRST_TICK = 2;
const ORB_INTERVAL = 2;
const PLATFORM_STEP = 5;

const UFO_ADD = 3;
const UFO_LOAD = 4;
const UFO_DAMAGE_FIRST = 6;
const UFO_DAMAGE_LAST = 10;
const UFO_ATTACK = 7;
const UFO_LEAVE = 11;
const UFO_REMOVE = 14;
const PYRAMID_DAMAGE = 11;
const PYRAMID_SPREAD = 2;

const SHOT_LAUNCH = 3;
export const SHOT_DAMAGE_TICK = 16;
const SHOT_FLIGHT = 13;
const ELIDINIS_SHOT = 18;
const ELIDINIS_SHOT_CAP = 45;
const TUMEKEN_SHOT = 12;
const TUMEKEN_SHOT_CAP = 30;

const BLAST_EDGE_X = 34;
const BLAST_LANE = 8;
const BLAST_DELAY_PER_TILE = 6;
const BLAST_DAMAGE = 11;
/** Region-local x mirror between the two sides of the obelisk (world x sum 7616). */
const MIRROR_SUM = 64;

const TRANSITION_DELAY = 2;
const WALK_DELAY = 15;
export const READY_DELAY = 22;
const FIRST_ATTACK_LEAD = 1;

const ATTACK_RATE = 7;
const TUMEKEN_ATTACK_RATE = 8;
const ACCELERATION_REDUCTION = 1;
const SPECIAL_ODDS = 5;
const MELEE_ODDS = 3;
const PROJECTILE_DELAY = 2;
export const MISSILE_FLIGHT = 3;
const DIVINE_FLIGHT = 4;
const ENTOMB_FLIGHT = 4;
const MELEE_HIT_DELAY = 0;
export const PRAYER_PENETRATION = 0.15;
const DIVINE_MIN = 22;
const DIVINE_MAX = 32;
export const ENTOMB_BELOW = 0.55;
export const ENTOMB_TICKS = 6;

const KNEEL_DELAY = 5;
const CORE_SPAWN_DELAY = 2;
const CORE_OFFSET = 3;
const PUSH_DISTANCE = 2;
export const MIRROR_FACTOR = 5;
/** Core exposure by the warden's health when it kneels (wiki: 21, 29 and 37 ticks). */
const EXPOSURE: readonly { above: number; ticks: number }[] = [
    { above: 0.8, ticks: 21 },
    { above: 0.6, ticks: 29 },
    { above: -1, ticks: 37 },
];
const CORE_REMOVE_DELAY = 1;
const STAND_UP_DELAY = 3;
const FIRST_ATTACK_AFTER_STAND = 4;

const RESTORE_ANNOUNCE = 1;
const RESTORE_HEAL = 7;
const RESTORE_OBELISK_DEATH = 10;
export const RESTORE_DONE = 13;

const SLOW_PLAYS = [5, 9, 5];
const FAST_PLAYS = [4, 4, 4];
const PLAY_SPACING = 2;
const SETTLE_TICKS = 3;
const CHARGE_SEQS = ["seq.fx_obelisk_wardens01_charge_part1", "seq.fx_obelisk_wardens01_charge_part2", "seq.fx_obelisk_wardens01_charge_part3"];

export type ObeliskSpecial = "skull" | "beam" | "windmill";
const SPECIALS: readonly ObeliskSpecial[] = ["skull", "beam", "windmill"];
const SPECIAL_DURATION: Record<ObeliskSpecial, number> = { skull: 21, beam: 13, windmill: 37 };
const WARN_TICKS = 4;
const WARN_TILES = 3;
const WARN_RADIUS = 2;
const SKULL_BOMB_TICK = 2;
const SKULL_FIRST = 3;
const SKULL_STEP = 2;
export const SKULL_COUNT = 10;
export const SKULL_IMPACT = 4;
const SKULL_RADIUS = 3;
const SKULL_RING_DELAY = 10;
export const BEAM_VERTICAL = 8;
const BEAM_SWEEP_A_TICK = 9;
const BEAM_HORIZONTAL = 14;
const BEAM_SWEEP_B_TICK = 15;
const SWEEP_STEP = 30;
const SWEEP_A_OFFSET = 12;
const SWEEP_B_OFFSET = 11;
const VERTICAL_REACH = 12;
const HORIZONTAL_REACH = 11;
const WINDMILL_FIRST = 4;
const WINDMILL_STEP = 3;
const WINDMILL_STEPS = 12;
const HIGHLIGHT_DELAY = 30;
const OBELISK_HALF = 1;
export const CYCLES_PER_TICK = 30;
const STRIKE_DAMAGE = 13;
const PENETRATION_DAMAGE = 18;
const STRIKE_SPREAD = 2;
/** Defence levels an obelisk strike drains under Penetration (wiki: "lower defence level", no number; guessed). */
const PENETRATION_DEFENCE_DRAIN = 5;
const PRAYER_LOCK_TICKS = 8;

const LIGHTNING_WARN = "spotanim.wardens_lightning_warn";
const DARKNESS_WARN = "spotanim.wardens_darkness_warn";
const BURN_WARN = "spotanim.wardens_burn_warn";
const STRIKE = "spotanim.spotanim_amascut01_strike01";
const HIGHLIGHT = "spotanim.spotanim_amascut01_strike01_highlight01";
const SWEEP = "spotanim.spotanim_wardens01_dronestrike01_fire01";
const SHADOW = "spotanim.gargboss_debris_shadow_120";

export const MESSAGES = {
    scimitar: "The warden throws an arcane scimitar.",
    arrow: "The warden fires an arcane arrow.",
    spell: "The warden launches an arcane spell.",
    prayersOff: "Your protection prayers have been disabled!",
    obeliskPrayers: "Your prayers have been disabled!",
    entombed: "You've been entombed in stone!",
    pushed: "You are pushed off the core.",
    entombedAttack: "You cannot attack while entombed in stone.",
};

export type Phase = "waiting" | "one" | "transition" | "two" | "restoring" | "done";
export type CoreState = "shield" | "kneeling" | "down" | "reviving" | "defeated";
type Style = "melee" | "ranged" | "magic";

export interface Orb {
    readonly npc: SimNpc;
    readonly god: God;
    readonly path: readonly Tile[];
    step: number;
    ending: boolean;
    dying: boolean;
}

export interface Pyramid {
    readonly god: God;
    readonly tile: Tile;
    loaded: boolean;
    stage: "appear" | "load" | "attack" | "leave";
}

export interface WardensHooks {
    /** A ranged or magic auto lands now: accuracy-rolled up to [max]; the right prayer lets 15% through. */
    missile(style: "ranged" | "magic", max: number): void;
    /** A melee auto lands after [delay] ticks, accuracy-rolled up to [max]; Protect from Melee blocks it. */
    melee(max: number, delay: number): void;
    /** Phase two is over: [restored] fights phase three. */
    finished(restored: God): void;
}

interface Timed {
    at: number;
    run: () => void;
}

const inRect = (t: Tile, min: Tile, max: Tile) => t.x >= min.x && t.x <= max.x && t.z >= min.z && t.z <= max.z;
const inside = (t: Tile, at: Tile, size: number) => t.x >= at.x && t.x < at.x + size && t.z >= at.z && t.z < at.z + size;
const centreOf = (at: Tile) => translate(at, WARDEN_RADIUS, WARDEN_RADIUS);

/** Whether [t] touches an npc of [size] at [at] on a side, where a melee swing reaches (no corners). */
export function besideSide(at: Tile, size: number, t: Tile): boolean {
    const alongX = t.x >= at.x && t.x < at.x + size;
    const alongZ = t.z >= at.z && t.z < at.z + size;
    return (alongZ && (t.x === at.x - 1 || t.x === at.x + size)) || (alongX && (t.z === at.z - 1 || t.z === at.z + size));
}

/** The tiles an orb travels from the obelisk to [god]: straight, or bending one then two tiles off the middle. */
export function lanePath(god: God, index: number): Tile[] {
    const info = GOD[god];
    const lane = info.lanes[index % info.lanes.length];
    const originX = OBELISK_CENTRE.x + info.orbSide * ORB_SPAWN_OFFSET;
    const path: Tile[] = [];
    for (let step = 1; step <= LANE_STEPS; step++) {
        const offset = lane === "middle" ? 0 : step === 1 ? LANE_DZ[lane] : LANE_DZ[lane] * 2;
        path.push(tile(originX + info.orbSide * step, OBELISK_CENTRE.z + offset));
    }
    return path;
}

/** Where an orb appears and the trough tile before it: standing on either blocks the orb at once. */
export function orbBlockTiles(god: God): Tile[] {
    const tiles: Tile[] = [];
    for (let d = ORB_BLOCK_FIRST; d <= ORB_SPAWN_OFFSET; d++) tiles.push(translate(OBELISK_CENTRE, GOD[god].orbSide * d, 0));
    return tiles;
}

/** The south-west corners of [god]'s UFO pyramids: every other 3x3 of the arena, the obelisk's left out. */
export function pyramidOrigins(god: God): Tile[] {
    const out: Tile[] = [];
    for (let i = 0; i < PYRAMID_COLUMNS; i++) {
        for (let j = 0; j < PYRAMID_ROWS; j++) {
            if ((i + j) % 2 !== GOD[god].pyramidParity) continue;
            const t = tile(PYRAMID_ORIGIN.x + i * PYRAMID_STEP, PYRAMID_ORIGIN.z + j * PYRAMID_STEP);
            if (!sameTile(t, OBELISK_TILE)) out.push(t);
        }
    }
    return out;
}

/** The obelisk's blast down [loser]'s trough, with each tile's delay in client cycles. */
export function blastTiles(loser: God): { tile: Tile; delay: number }[] {
    const lane: { tile: Tile; delay: number }[] = [];
    const z = OBELISK_CENTRE.z;
    for (let d = 1; d <= BLAST_LANE; d++) lane.push({ tile: tile(BLAST_EDGE_X + d, z), delay: d * BLAST_DELAY_PER_TILE });
    for (const dz of [-1, 1]) lane.push({ tile: tile(BLAST_EDGE_X + 2, z + dz), delay: 2 * BLAST_DELAY_PER_TILE });
    for (let d = 3; d <= BLAST_LANE; d++) {
        lane.push({ tile: tile(BLAST_EDGE_X + d, z - 2), delay: d * BLAST_DELAY_PER_TILE });
        lane.push({ tile: tile(BLAST_EDGE_X + d, z + 2), delay: d * BLAST_DELAY_PER_TILE });
    }
    if (GOD[loser].orbSide > 0) return lane;
    return lane.map(({ tile: t, delay }) => ({ tile: tile(MIRROR_SUM - t.x, t.z), delay }));
}

const insideObelisk = (t: Tile) => Math.abs(t.x - OBELISK_CENTRE.x) <= OBELISK_HALF && Math.abs(t.z - OBELISK_CENTRE.z) <= OBELISK_HALF;
const ringOf = (t: Tile) => chebyshev(t, OBELISK_CENTRE);

/** A Lightning Skull's strike around [target]: a 7x7 with each ring a little later, the two tiles each way along the axes spared. */
export function skullTiles(target: Tile): Map<string, { tile: Tile; delay: number }> {
    const out = new Map<string, { tile: Tile; delay: number }>();
    for (let dx = -SKULL_RADIUS; dx <= SKULL_RADIUS; dx++) {
        for (let dz = -SKULL_RADIUS; dz <= SKULL_RADIUS; dz++) {
            const t = translate(target, dx, dz);
            const ring = Math.max(Math.abs(dx), Math.abs(dz));
            const cardinal = (dx === 0 || dz === 0) && ring >= 1 && ring <= 2;
            if (cardinal || !inRect(t, ARENA_MIN, ARENA_MAX) || insideObelisk(t)) continue;
            out.set(tileKey(t), { tile: t, delay: SKULL_RING_DELAY * ring });
        }
    }
    return out;
}

/** The converging beam's straight line through the obelisk, north-south or east-west, delays in cycles. */
export function beamLine(vertical: boolean): { tile: Tile; delay: number }[] {
    const reach = vertical ? VERTICAL_REACH : HORIZONTAL_REACH;
    const out: { tile: Tile; delay: number }[] = [];
    for (let o = -reach; o <= reach; o++) {
        if (Math.abs(o) <= OBELISK_HALF) continue;
        out.push({ tile: vertical ? translate(OBELISK_CENTRE, 0, o) : translate(OBELISK_CENTRE, o, 0), delay: 2 * Math.abs(o) });
    }
    return out;
}

/** When a sweep reaches [t] (cycles): sweep A spreads from the north-south line, sweep B from the east-west one. */
export function sweepDelay(t: Tile, sweepB: boolean): number {
    const dx = Math.abs(t.x - OBELISK_CENTRE.x);
    const dz = Math.abs(t.z - OBELISK_CENTRE.z);
    return sweepB ? SWEEP_STEP * (dz + SWEEP_B_OFFSET - dx) : SWEEP_STEP * (dx + SWEEP_A_OFFSET - dz);
}

export class WardensFight {
    phase: Phase = "waiting";
    ticks = 0;
    readonly obelisk: SimNpc;
    obeliskForm = "npc.toa_wardens_p1_obelisk_npc_inactive";
    readonly wardens: Record<God, SimNpc>;
    readonly form: Record<God, string>;
    readonly charge: Record<God, number> = { elidinis: 0, tumeken: 0 };
    readonly specials: Record<God, number> = { elidinis: 0, tumeken: 0 };
    readonly orbs: Orb[] = [];
    readonly pyramids: Pyramid[] = [];
    /** Phase two: the warden that powered up, and its state. */
    active: God | null = null;
    ready = false;
    core: SimNpc | null = null;
    coreState: CoreState = "shield";
    shieldMax = 0;
    shieldHp = 0;
    realMax = 0;
    entombedUntil = -1;
    /** The obelisk's special cycle in phase two. */
    obeliskMode: "off" | "charging" | "busy" | "settle" = "off";
    nextObeliskSpecial: ObeliskSpecial = "skull";
    obeliskSpecial: ObeliskSpecial | null = null;
    private obeliskPaused = false;
    private obeliskCharged = 0;
    private obeliskSettled = 0;
    private obeliskEpoch = 0;
    private chargingStart = 0;
    private spawned = 0;
    private obeliskRemaining: number;
    private capped = false;
    private timed: Timed[] = [];
    private nextAttack = 0;
    private lastWasSpecial = false;
    private shieldForm = "";

    constructor(
        private readonly fx: Fx,
        readonly scaling: ToaScaling,
        private readonly invocation: (key: string) => boolean,
        private readonly player: SimPlayer,
        private readonly hooks: WardensHooks,
    ) {
        this.obelisk = new SimNpc("npc.toa_wardens_p1_obelisk_npc", OBELISK_TILE, scaling.hitpoints(OBELISK_HP, false));
        this.obeliskRemaining = this.obelisk.hp;
        this.realMax = scaling.hitpoints(REAL_HP, false, REAL_RAID_HP_FACTOR);
        this.wardens = {
            elidinis: new SimNpc("npc.toa_warden_elidinis_phase2_mage", GOD.elidinis.tile, this.realMax),
            tumeken: new SimNpc("npc.toa_warden_tumeken_phase2_range", GOD.tumeken.tile, this.realMax),
        };
        this.form = { elidinis: GOD.elidinis.forms.inactive, tumeken: GOD.tumeken.forms.inactive };
    }

    get warden(): SimNpc | null {
        return this.active ? this.wardens[this.active] : null;
    }

    get realFraction(): number {
        const w = this.warden;
        return !w || this.realMax === 0 ? 1 : w.hp / this.realMax;
    }

    get entombPhase(): boolean {
        return this.realFraction < ENTOMB_BELOW;
    }

    get entombed(): boolean {
        return this.ticks < this.entombedUntil;
    }

    get attackRate(): number {
        const base = this.active === "tumeken" ? TUMEKEN_ATTACK_RATE : ATTACK_RATE;
        return this.invocation("acceleration") ? base - ACCELERATION_REDUCTION : base;
    }

    /** Which style gets through the shield: the form's own style, the other missile style after it swaps. */
    get vulnerable(): Style {
        const god = this.active;
        if (!god) return "magic";
        const info = GOD[god];
        const primary = this.form[god] === info.forms.phaseTwo || (this.form[god] === info.forms.exposed && this.shieldForm === info.forms.phaseTwo);
        if (primary) return info.phaseTwoStyle;
        return info.phaseTwoStyle === "magic" ? "ranged" : "magic";
    }

    get canHitObelisk(): boolean {
        return this.phase === "one" && !this.capped;
    }

    get canHitWarden(): boolean {
        return this.phase === "two" && this.ready && this.coreState === "shield";
    }

    get canHitCore(): boolean {
        return this.phase === "two" && this.coreState === "down" && this.core !== null;
    }

    platform(god: God): number {
        return Math.floor(this.charge[god] / PLATFORM_STEP);
    }

    lifetimeCharge(god: God): number {
        return this.specials[god] * MAX_CHARGE + this.charge[god];
    }

    /** Osmumten's Begin: the obelisk wakes and starts feeding the wardens. */
    begin() {
        if (this.phase !== "waiting") return;
        this.phase = "one";
        this.chargingStart = this.ticks;
        this.obeliskForm = "npc.toa_wardens_p1_obelisk_npc";
        for (const god of GODS) this.form[god] = GOD[god].forms.active;
    }

    tick() {
        this.ticks++;
        this.runTimed();
        if (this.phase === "one") this.tickCharging(this.ticks - this.chargingStart);
        if (this.phase === "two") {
            this.tickObelisk();
            if (this.ready && this.coreState === "shield" && this.ticks >= this.nextAttack) this.attack();
        }
    }

    private after(delay: number, run: () => void) {
        this.timed.push({ at: this.ticks + delay, run });
    }

    private runTimed() {
        for (;;) {
            const due = this.timed.filter((t) => t.at <= this.ticks);
            if (due.length === 0) return;
            this.timed = this.timed.filter((t) => t.at > this.ticks);
            for (const t of due) t.run();
        }
    }

    private hazard(base: number, spread: number): number {
        return this.fx.roll(this.scaling.hazard(base, spread));
    }

    // ---- phase one

    private tickCharging(ticks: number) {
        this.stepOrbs();
        if (ticks >= ORB_FIRST_TICK && ticks % ORB_INTERVAL === 0) this.spawnPair();
        for (const god of GODS) {
            this.addCharge(god, ticks % 2 === 0 ? PASSIVE_EVEN : PASSIVE_ODD);
            if (this.charge[god] >= MAX_CHARGE) {
                this.charge[god] = 0;
                this.fire(god);
            }
        }
    }

    private addCharge(god: God, amount: number) {
        this.charge[god] = Math.min(MAX_CHARGE, this.charge[god] + amount);
    }

    private get orbCharge(): number {
        return this.invocation("ancient_haste") ? ORB_CHARGE * HASTE_FACTOR : ORB_CHARGE;
    }

    private spawnPair() {
        const index = this.spawned++;
        this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens01_cast");
        for (const god of ["tumeken", "elidinis"] as const) {
            const at = translate(OBELISK_CENTRE, GOD[god].orbSide * ORB_SPAWN_OFFSET, 0);
            const orb: Orb = { npc: new SimNpc("npc.toa_wardens_energy", at, 1), god, path: lanePath(god, index), step: 0, ending: false, dying: false };
            if (orbBlockTiles(god).some((t) => sameTile(t, this.player.tile))) {
                this.fx.hazard(this.player, BLOCK_DAMAGE, 0, "Obelisk orb");
                orb.ending = true;
            }
            this.orbs.push(orb);
        }
    }

    private stepOrbs() {
        for (const orb of [...this.orbs]) {
            if (orb.dying) {
                this.orbs.splice(this.orbs.indexOf(orb), 1);
                continue;
            }
            if (orb.ending) {
                this.fx.anim(orb.npc, "seq.fx_wardens_energy_death01");
                orb.dying = true;
                continue;
            }
            orb.npc.tile = orb.path[orb.step++];
            if (sameTile(orb.npc.tile, this.player.tile)) {
                this.fx.hazard(this.player, BLOCK_DAMAGE, 0, "Obelisk orb");
                orb.ending = true;
            } else if (orb.step === orb.path.length) {
                this.addCharge(orb.god, this.orbCharge);
                orb.ending = true;
            }
        }
    }

    /** A full warden fires: pyramids and the charged shot take turns. */
    fire(god: God) {
        if (this.specials[god] % 2 === 0) this.ufo(god);
        else this.chargedShot(god);
        this.specials[god]++;
    }

    private ufo(god: God) {
        const warden = this.wardens[god];
        this.fx.anim(warden, "seq.npc_wardens_impact01");
        this.fx.spot("spotanim.spotanim_wardens01_magic01_activate01", centreOf(warden.tile), 400);
        const origins = pyramidOrigins(god);
        const live = () => this.phase === "one";
        this.after(UFO_ADD, () => {
            if (!live()) return;
            this.clearPyramids(god);
            for (const t of origins) this.pyramids.push({ god, tile: t, loaded: false, stage: "appear" });
        });
        this.after(UFO_LOAD, () => live() && this.stagePyramids(god, "load"));
        this.after(UFO_ATTACK, () => live() && this.stagePyramids(god, "attack"));
        this.after(UFO_LEAVE, () => live() && this.stagePyramids(god, "leave"));
        for (let t = UFO_DAMAGE_FIRST; t <= UFO_DAMAGE_LAST; t++) {
            this.after(t, () => {
                if (!live()) return;
                if (origins.some((o) => inside(this.player.tile, o, PYRAMID_SIZE))) this.fx.hazard(this.player, this.hazard(PYRAMID_DAMAGE, PYRAMID_SPREAD), 0, "Pyramid");
            });
        }
        this.after(UFO_REMOVE, () => this.clearPyramids(god));
    }

    private stagePyramids(god: God, stage: Pyramid["stage"]) {
        for (const p of this.pyramids) {
            if (p.god !== god) continue;
            p.stage = stage;
            if (stage === "load") p.loaded = true;
        }
    }

    private clearPyramids(god: God) {
        for (let i = this.pyramids.length - 1; i >= 0; i--) if (this.pyramids[i].god === god) this.pyramids.splice(i, 1);
    }

    private chargedShot(god: God) {
        const warden = this.wardens[god];
        this.fx.anim(warden, "seq.npc_wardens_impact01");
        this.fx.spot("spotanim.spotanim_wardens01_magic02_activate01", centreOf(warden.tile), 400);
        this.after(SHOT_LAUNCH, () => {
            if (this.phase !== "one") return;
            this.fx.message("A large ball of energy is shot your way...", GOD[god].colour);
            this.fx.projectile(centreOf(warden.tile), this.player, GOD[god].ball, SHOT_FLIGHT, { start: 348, end: 80, delay: 30, angle: 40, progress: 64 });
        });
        this.after(SHOT_DAMAGE_TICK, () => {
            const solo = god === "elidinis" ? Math.min(ELIDINIS_SHOT_CAP, this.hazard(ELIDINIS_SHOT, 0)) : Math.min(TUMEKEN_SHOT_CAP, this.hazard(TUMEKEN_SHOT, 0));
            this.fx.hazard(this.player, solo, 0, "Charged shot");
        });
    }

    /** The player's hit on the obelisk: it never drops below 1 until the phase ends, then breaks. */
    hitObelisk(rolled: number): number {
        if (!this.canHitObelisk) return 0;
        const dealt = Math.min(rolled, this.obeliskRemaining - 1);
        this.obeliskRemaining -= dealt;
        this.obelisk.hp = this.obeliskRemaining;
        if (this.obeliskRemaining <= 1) {
            this.capped = true;
            this.after(1, () => this.transition());
        }
        return dealt;
    }

    /** The warden fed less energy over the phase; a tie is a coin flip. */
    loser(): God {
        const e = this.lifetimeCharge("elidinis");
        const t = this.lifetimeCharge("tumeken");
        if (e < t) return "elidinis";
        if (t < e) return "tumeken";
        return this.fx.random.bool() ? "elidinis" : "tumeken";
    }

    private transition() {
        if (this.phase !== "one") return;
        this.phase = "transition";
        const loser = this.loser();
        const winner = other(loser);
        this.orbs.length = 0;
        this.pyramids.length = 0;
        this.obeliskForm = "npc.toa_wardens_p2_obelisk_npc";
        this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens01_charge");
        const blast = blastTiles(loser);
        for (const { tile: t, delay } of blast) this.fx.spot("spotanim.obelisk_explode_energy", t, 0, delay);
        if (blast.some(({ tile: t }) => sameTile(t, this.player.tile))) this.fx.hazard(this.player, this.hazard(BLAST_DAMAGE, 0), 0, "Obelisk blast");
        this.after(WALK_DELAY, () => this.walkIn(winner));
        this.after(TRANSITION_DELAY, () => {
            this.fx.message(`As ${GOD[loser].name} falls, ${GOD[winner].name} powers up!`, GOD[winner].colour);
            const fallen = this.wardens[loser];
            this.fx.anim(fallen, "seq.npc_wardens_explosion01");
            this.fx.spot("spotanim.spotanim_wardens01_explosion01_explode01", centreOf(fallen.tile), 200);
            this.form[loser] = GOD[loser].forms.destroyed;
            const w = this.wardens[winner];
            this.fx.anim(w, "seq.npc_wardens_wake01");
            this.form[winner] = GOD[winner].forms.phaseTwo;
            this.shieldForm = GOD[winner].forms.phaseTwo;
            this.shieldMax = this.scaling.hitpoints(SHIELD_HP, false);
            this.shieldHp = this.shieldMax;
            this.active = winner;
            this.coreState = "shield";
            this.phase = "two";
            this.startObelisk();
            this.after(READY_DELAY - TRANSITION_DELAY, () => {
                this.ready = true;
                this.lastWasSpecial = false;
                this.nextAttack = this.ticks + FIRST_ATTACK_LEAD;
            });
        });
    }

    /** The winner walks from its platform onto the arena floor. */
    private walkIn(god: God) {
        const w = this.wardens[god];
        const target = GOD[god].arenaX;
        if (w.tile.x === target) return;
        w.tile = translate(w.tile, Math.sign(target - w.tile.x), 0);
        if (w.tile.x !== target) this.after(1, () => this.walkIn(god));
    }

    // ---- phase two: the warden

    private attack() {
        const god = this.active!;
        const w = this.wardens[god];
        this.nextAttack = this.ticks + this.attackRate;
        const special = !this.lastWasSpecial && this.fx.random.nextInt(SPECIAL_ODDS) === 0;
        this.lastWasSpecial = special;
        if (special) {
            this.fx.anim(w, "seq.npc_wardens_magic01");
            if (this.entombPhase) this.entomb();
            else this.divine(this.fx.random.pick(["melee", "ranged", "magic"] as const));
            return;
        }
        const canMelee = besideSide(w.tile, WARDEN_SIZE, this.player.tile);
        if (canMelee && this.fx.random.nextInt(MELEE_ODDS) === 0) {
            this.fx.anim(w, "seq.npc_wardens_melee01");
            this.hooks.melee(this.maxHit, MELEE_HIT_DELAY);
            return;
        }
        const style = this.fx.random.bool() ? "ranged" : "magic";
        this.fx.anim(w, style === "ranged" ? "seq.npc_wardens_ranged01" : "seq.npc_wardens_magic01");
        this.after(PROJECTILE_DELAY, () => {
            if (this.coreState !== "shield") return;
            this.fx.projectile(w, this.player, style === "ranged" ? "spotanim.projectile_warden_ranged01" : "spotanim.fx_wardens_bomb01", MISSILE_FLIGHT, { start: 400, end: 100, angle: 12, progress: 128 });
            this.after(MISSILE_FLIGHT, () => this.hooks.missile(style, this.maxHit));
        });
    }

    get maxHit(): number {
        return this.active ? this.scaling.maxHit(GOD[this.active].maxHit, false) : 0;
    }

    private divine(style: Style) {
        const w = this.warden!;
        const spots = {
            melee: ["spotanim.toa_wardens_prayer_melee_travel", "spotanim.toa_wardens_prayer_melee_impact", MESSAGES.scimitar, "ff3045", "melee"],
            ranged: ["spotanim.toa_wardens_prayer_ranged_travel", "spotanim.toa_wardens_prayer_ranged_impact", MESSAGES.arrow, "229628", "missiles"],
            magic: ["spotanim.toa_wardens_prayer_magic_travel", "spotanim.toa_wardens_prayer_magic_impact", MESSAGES.spell, "a53fff", "magic"],
        } as const;
        const [travel, impact, text, colour, protection] = spots[style];
        this.after(PROJECTILE_DELAY, () => {
            this.fx.message(text, colour);
            this.player.overhead = null;
            this.fx.message(MESSAGES.prayersOff, "ff3045");
            this.fx.projectile(w, this.player, travel, DIVINE_FLIGHT, { start: 100, end: 25, angle: 12, progress: 64 });
            this.after(DIVINE_FLIGHT, () => {
                this.fx.spot(impact, this.player);
                const prayed = this.player.protects(protection);
                if (prayed && this.scaling.prayerLeak === 0) return;
                const max = this.scaling.maxHit(DIVINE_MAX, false);
                const rolled = this.fx.roll({ min: DIVINE_MIN, max: Math.max(DIVINE_MIN, max) });
                const damage = prayed ? this.scaling.prayed(rolled) : rolled;
                if (damage > 0) this.fx.hazard(this.player, damage, 0, "Divine projectile", protection);
            });
        });
    }

    private entomb() {
        const w = this.warden!;
        this.after(PROJECTILE_DELAY, () => {
            const cell = this.player.tile;
            this.fx.spot(SHADOW, cell);
            this.fx.projectile(w, cell, "spotanim.toa_wardens_entomb_travel", ENTOMB_FLIGHT, { start: 400, end: 40, angle: 12, progress: 64 });
            this.after(ENTOMB_FLIGHT, () => {
                if (!sameTile(this.player.tile, cell)) {
                    this.fx.spot("spotanim.toa_wardens_entomb_miss", cell);
                    return;
                }
                this.entombedUntil = this.ticks + ENTOMB_TICKS;
                this.player.frozenTicks = ENTOMB_TICKS;
                this.fx.message(MESSAGES.entombed, "ff3045");
                this.after(ENTOMB_TICKS, () => this.fx.spot("spotanim.toa_wardens_entomb_end", this.player));
            });
        });
    }

    /** The player's hit on the warden: only its shield takes damage, and only from the style it lets through. */
    hitWarden(rolled: number, style: Style): number {
        if (!this.canHitWarden || style !== this.vulnerable) return 0;
        const dealt = Math.min(rolled, this.shieldHp);
        this.shieldHp -= dealt;
        if (this.shieldHp <= 0) this.kneel();
        return dealt;
    }

    /** The player's hit on the core: five times the damage goes through to the warden's real health. */
    hitCore(rolled: number): number {
        const w = this.warden;
        if (!this.canHitCore || !w) return 0;
        const dealt = Math.max(1, rolled);
        w.hp = Math.max(0, w.hp - dealt * MIRROR_FACTOR);
        if (w.hp <= 0) this.defeated();
        return dealt;
    }

    private kneel() {
        const god = this.active!;
        this.coreState = "kneeling";
        this.coreOut();
        this.fx.anim(this.wardens[god], "seq.npc_wardens_kneel01");
        this.after(KNEEL_DELAY, () => this.coreState === "kneeling" && this.expose(god));
    }

    private expose(god: God) {
        const w = this.wardens[god];
        this.coreState = "down";
        this.shieldForm = this.form[god];
        this.form[god] = GOD[god].forms.exposed;
        const centre = centreOf(w.tile);
        const at = translate(centre, -GOD[god].orbSide * CORE_OFFSET, CORE_OFFSET);
        this.fx.projectile(centre, at, GOD[god].coreProjectile, CORE_SPAWN_DELAY, { start: 380, end: 50, angle: 127, progress: 124 });
        const exposure = EXPOSURE.find((e) => this.realFraction > e.above)!.ticks;
        this.after(CORE_SPAWN_DELAY, () => {
            if (this.coreState !== "down") return;
            this.core = new SimNpc(GOD[god].forms.core, at, 1);
            if (sameTile(this.player.tile, at)) {
                this.fx.teleport(this.player, translate(at, 0, -PUSH_DISTANCE));
                this.fx.message(MESSAGES.pushed);
            }
            this.after(exposure, () => this.coreState === "down" && this.revive(god, at, centre));
        });
    }

    private revive(god: God, at: Tile, centre: Tile) {
        this.coreState = "reviving";
        this.fx.projectile(at, centre, GOD[god].coreProjectile, 3, { start: 80, end: 250, angle: 20, progress: 64 });
        this.after(CORE_REMOVE_DELAY, () => (this.core = null));
        this.after(STAND_UP_DELAY, () => {
            if (this.coreState !== "reviving") return;
            const info = GOD[god];
            this.form[god] = this.shieldForm === info.forms.phaseTwo ? info.forms.phaseTwoAlt : info.forms.phaseTwo;
            this.shieldForm = this.form[god];
            this.shieldHp = this.shieldMax;
            this.coreState = "shield";
            this.fx.anim(this.wardens[god], "seq.npc_wardens_standup01");
            this.coreBack();
            this.nextAttack = this.ticks + FIRST_ATTACK_AFTER_STAND;
        });
    }

    private defeated() {
        const god = this.active!;
        this.coreState = "defeated";
        this.obeliskMode = "off";
        this.obeliskEpoch++;
        const coreAt = this.core?.tile;
        this.core = null;
        this.phase = "restoring";
        const restored = other(god);
        if (coreAt) this.fx.spot("spotanim.vfx_scarab_explosion01", coreAt, 50, 30);
        this.after(RESTORE_ANNOUNCE, () => {
            this.fx.message(`${GOD[god].name} uses the last of its power to restore ${GOD[restored].name}!`, GOD[restored].colour);
            this.fx.anim(this.wardens[god], "seq.npc_wardens_death01");
            this.fx.anim(this.wardens[restored], "seq.npc_wardens_wake02");
        });
        this.after(RESTORE_HEAL, () => {
            for (let i = 0; i < 24; i++) {
                const t = translate(OBELISK_CENTRE, this.fx.random.nextInt(9) - 4, this.fx.random.nextInt(9) - 4);
                this.fx.spot(this.fx.random.pick(["spotanim.vfx_scarab_explosion01", "spotanim.vfx_scarab_explosion02", "spotanim.vfx_scarab_explosion03", "spotanim.vfx_scarab_explosion04"]), t, 0, 30 * (1 + this.fx.random.nextInt(7)));
            }
        });
        this.after(RESTORE_OBELISK_DEATH, () => this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens02_death"));
        this.after(RESTORE_DONE, () => {
            this.phase = "done";
            this.hooks.finished(restored);
        });
    }

    // ---- phase two: the obelisk

    private startObelisk() {
        this.obeliskEpoch++;
        this.obeliskPaused = false;
        this.nextObeliskSpecial = this.fx.random.pick(SPECIALS);
        this.beginObeliskCharge();
    }

    private coreOut() {
        if (this.obeliskMode === "off") return;
        this.obeliskEpoch++;
        this.obeliskPaused = true;
        if (this.obeliskMode === "busy") {
            this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens02_close");
            this.obeliskSpecial = null;
            this.beginObeliskCharge();
            this.obeliskCharged = PLAY_SPACING;
        }
    }

    private coreBack() {
        this.obeliskPaused = false;
    }

    private beginObeliskCharge() {
        this.obeliskMode = "charging";
        this.obeliskCharged = 0;
        this.obeliskSettled = 0;
    }

    private tickObelisk() {
        if (this.obeliskMode === "off" || this.obeliskPaused) return;
        if (this.obeliskMode === "charging") {
            const plays = this.invocation("acceleration") ? FAST_PLAYS : SLOW_PLAYS;
            const total = plays.reduce((a, b) => a + b, 0) * PLAY_SPACING;
            if (this.obeliskCharged % PLAY_SPACING === 0 && this.obeliskCharged < total) {
                let left = this.obeliskCharged / PLAY_SPACING;
                let part = plays.length - 1;
                for (let i = 0; i < plays.length; i++) {
                    if (left < plays[i]) {
                        part = i;
                        break;
                    }
                    left -= plays[i];
                }
                this.fx.anim(this.obelisk, CHARGE_SEQS[part]);
            }
            if (++this.obeliskCharged >= total) this.openObelisk();
        } else if (this.obeliskMode === "settle" && ++this.obeliskSettled >= SETTLE_TICKS) {
            this.beginObeliskCharge();
        }
    }

    private openObelisk() {
        this.obeliskMode = "busy";
        const special = this.nextObeliskSpecial;
        this.obeliskSpecial = special;
        this.nextObeliskSpecial = SPECIALS[(SPECIALS.indexOf(special) + 1) % SPECIALS.length];
        this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens02_open");
        const epoch = this.obeliskEpoch;
        if (special === "skull") this.skull(epoch);
        else if (special === "beam") this.beam(epoch);
        else this.windmill(epoch);
        this.later(epoch, SPECIAL_DURATION[special], () => {
            this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens02_close");
            this.obeliskMode = "settle";
            this.obeliskSpecial = null;
            this.obeliskSettled = 0;
        });
    }

    private later(epoch: number, ticks: number, run: () => void) {
        if (ticks <= 0) {
            run();
            return;
        }
        this.after(ticks, () => epoch === this.obeliskEpoch && run());
    }

    private warnings(epoch: number, spot: string) {
        const ring: Tile[] = [];
        for (let dx = -WARN_RADIUS; dx <= WARN_RADIUS; dx++)
            for (let dz = -WARN_RADIUS; dz <= WARN_RADIUS; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === WARN_RADIUS) ring.push(translate(OBELISK_CENTRE, dx, dz));
        for (let t = 0; t < WARN_TICKS; t++) {
            this.later(epoch, t, () => {
                const pool = [...ring];
                for (let i = 0; i < WARN_TILES; i++) this.fx.spot(spot, pool.splice(this.fx.random.nextInt(pool.length), 1)[0]);
            });
        }
    }

    private skull(epoch: number) {
        this.warnings(epoch, LIGHTNING_WARN);
        this.later(epoch, SKULL_BOMB_TICK, () => this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens02_bomb"));
        for (let i = 0; i < SKULL_COUNT; i++) this.later(epoch, SKULL_FIRST + i * SKULL_STEP, () => this.launchSkull());
    }

    /** A skull's landing spot: anywhere on the floor away from the walls, not on the obelisk. */
    skullTarget(): Tile {
        for (;;) {
            const t = tile(ARENA_MIN.x + 1 + this.fx.random.nextInt(ARENA_MAX.x - ARENA_MIN.x - 1), ARENA_MIN.z + 2 + this.fx.random.nextInt(ARENA_MAX.z - ARENA_MIN.z - 3));
            if (!insideObelisk(t)) return t;
        }
    }

    private launchSkull() {
        const target = this.skullTarget();
        this.fx.spot(SHADOW, target);
        this.fx.projectile(OBELISK_CENTRE, target, "spotanim.fx_wardens_bomb02", SKULL_IMPACT, { start: 400, end: 3, delay: 23, angle: 40, progress: 64 });
        this.after(SKULL_IMPACT, () => this.strike([...skullTiles(target).values()], LIGHTNING_WARN));
    }

    private beam(epoch: number) {
        this.warnings(epoch, DARKNESS_WARN);
        this.later(epoch, 1, () => this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens02_beam"));
        this.later(epoch, BEAM_VERTICAL, () => this.strike(beamLine(true), STRIKE));
        this.later(epoch, BEAM_SWEEP_A_TICK, () => this.strike(BEAM_SWEEP_A.map((t) => ({ tile: t, delay: sweepDelay(t, false) })), SWEEP));
        this.later(epoch, BEAM_HORIZONTAL, () => this.strike(beamLine(false), STRIKE));
        this.later(epoch, BEAM_SWEEP_B_TICK, () => this.strike(BEAM_SWEEP_B.map((t) => ({ tile: t, delay: sweepDelay(t, true) })), SWEEP));
    }

    private windmill(epoch: number) {
        this.warnings(epoch, BURN_WARN);
        this.later(epoch, 1, () => this.fx.anim(this.obelisk, "seq.fx_obelisk_wardens02_sweep"));
        for (let step = 0; step < WINDMILL_STEPS; step++) {
            this.later(epoch, WINDMILL_FIRST + step * WINDMILL_STEP, () => {
                const set = WINDMILL[step % WINDMILL.length];
                for (const t of set) this.fx.spot(HIGHLIGHT, t, 0, HIGHLIGHT_DELAY);
                this.after(WINDMILL_STEP, () => this.strike(set.map((t) => ({ tile: t, delay: 2 * ringOf(t) })), STRIKE));
            });
        }
    }

    /** Graphics on each tile after its delay (cycles); the player is hit on the tick each one lands. */
    private strike(tiles: readonly { tile: Tile; delay: number }[], spot: string) {
        const byTick = new Map<number, Tile[]>();
        for (const { tile: t, delay } of tiles) {
            this.fx.spot(spot, t, 0, delay);
            const tick = Math.floor(delay / CYCLES_PER_TICK);
            byTick.set(tick, [...(byTick.get(tick) ?? []), t]);
        }
        for (const [tick, set] of byTick) {
            const land = () => {
                if (set.some((t) => sameTile(t, this.player.tile))) this.strikeHit();
            };
            if (tick <= 0) land();
            else this.after(tick, land);
        }
    }

    private strikeHit() {
        const penetration = this.invocation("penetration");
        this.fx.hazard(this.player, this.hazard(penetration ? PENETRATION_DAMAGE : STRIKE_DAMAGE, STRIKE_SPREAD), 0, "Lightning");
        if (penetration) {
            this.player.drain("defence", PENETRATION_DEFENCE_DRAIN);
            this.player.prayerLockTicks = PRAYER_LOCK_TICKS;
            this.fx.message(MESSAGES.obeliskPrayers, "ff3045");
        }
    }
}
