import { CombatStyle, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";

export type Colour = "white" | "red" | "green" | "blue";
export type CrystalKind = "black" | "cyan" | "magenta" | "yellow";
export type Heading = "north" | "east" | "south" | "west";

/** Which orb each crystal needs (wiki): black white, cyan red, magenta green, yellow blue. */
export const CRYSTAL_WANTS: Record<CrystalKind, Colour> = { black: "white", cyan: "red", magenta: "green", yellow: "blue" };
/** The colour an attack style paints a crab (wiki): melee red, ranged green, magic blue. */
export const STYLE_COLOUR: Record<CombatStyle, Colour> = { melee: "red", ranged: "green", magic: "blue" };

const STEP: Record<Heading, Tile> = { north: { x: 0, z: 1 }, east: { x: 1, z: 0 }, south: { x: 0, z: -1 }, west: { x: -1, z: 0 } };
const RIGHT: Record<Heading, Heading> = { north: "east", east: "south", south: "west", west: "north" };

/** A crab holds a colour for about five seconds (wiki). */
export const COLOUR_TICKS = 8;
/** Crabs only notice a raider this close and lose interest past it (wiki: "within three tiles"). */
export const CRAB_AGGRO_RANGE = 3;
export const CRAB_ATTACK_TICKS = 4;
const CRYSTALS = 4;
/** Guess (docs/quirks.md): four crabs for a solo raid, one more per extra raider up to the room's spots. */
const SOLO_CRABS = 4;
/** Guess (docs/quirks.md): the orb takes 10-20% of a raider's current hitpoints. */
const ORB_PERCENT_MIN = 10;
const ORB_PERCENT_MAX = 20;

/** Mod Ash: a smashed crab stays stunned 50-60 ticks solo, 30-40 for 2-3, 20-30 for 4-5, 10-20 beyond. */
export function stunTicks(fx: Fx, partySize: number): number {
    const low = partySize <= 1 ? 50 : partySize <= 3 ? 30 : partySize <= 5 ? 20 : 10;
    return low + fx.random.nextInt(11);
}

export function crabCount(partySize: number, spots: number): number {
    return Math.min(spots, SOLO_CRABS + Math.max(0, partySize - 1));
}

/** The tile a crab at [from] steps to on its way to [to] (longer axis first), or null once beside it. */
export function followStep(from: Tile, to: Tile): Tile | null {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    if (Math.abs(dx) + Math.abs(dz) <= 1 || (Math.abs(dx) === 1 && Math.abs(dz) === 1)) return null;
    return Math.abs(dx) >= Math.abs(dz) ? { x: from.x + Math.sign(dx), z: from.z } : { x: from.x, z: from.z + Math.sign(dz) };
}

export class Crab {
    colour: Colour = "white";
    until = 0;
    stunnedUntil = 0;
    chasing = false;
    nextAttack = 0;

    constructor(readonly npc: SimNpc) {}
}

export interface Crystal {
    tile: Tile;
    kind: CrystalKind;
    lit: boolean;
}

const same = (a: Tile, b: Tile) => a.x === b.x && a.z === b.z;
const chebyshev = (a: Tile, b: Tile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

/**
 * The jewelled crab puzzle. A focus of energy leaves the carving one tile a tick; a crab in its way
 * turns it right (from the orb's view) and a white orb takes the crab's colour, while a coloured orb
 * meeting a crab of another colour fizzles. An orb meeting a crystal of its colour lights it white;
 * anything else (a wall, the wrong crystal, a raider, whom it hurts) sends a new white orb out from
 * the carving. Crabs take no damage: a hit paints them in the attack's colour for a few seconds, and
 * a smash with something blunt holds them still and red. Four lit crystals clear the room. Port of
 * CrabsRoom in content/raids/cox, rules per the wiki.
 */
export class CrabsFight {
    readonly crabs: Crab[];
    readonly orb: SimNpc;
    readonly crystals: Crystal[];
    heading: Heading;
    colour: Colour = "white";
    cycle = 0;

    constructor(
        private readonly fx: Fx,
        private readonly scaling: CoxScaling,
        private readonly spots: { orb: Tile; heading: Heading; crabs: readonly Tile[]; crystals: readonly { tile: Tile; kind: CrystalKind }[] },
        private readonly walkable: (tile: Tile) => boolean,
    ) {
        this.crabs = spots.crabs.slice(0, crabCount(scaling.partySize, spots.crabs.length)).map((t) => new Crab(new SimNpc("npc.raids_lasercrabs_crab_grey", t, 1)));
        this.orb = new SimNpc("npc.raids_lasercrabs_energy_white", spots.orb, 1);
        this.crystals = spots.crystals.map((c) => ({ ...c, lit: false }));
        this.heading = spots.heading;
    }

    get cleared(): boolean {
        return this.crystals.filter((c) => c.lit).length >= CRYSTALS;
    }

    crabAt(tile: Tile): Crab | undefined {
        return this.crabs.find((c) => same(c.npc.tile, tile));
    }

    /** [style] hit [crab]: it turns that colour for a while. */
    paint(crab: Crab, style: CombatStyle) {
        crab.colour = STYLE_COLOUR[style];
        crab.until = Math.max(crab.until, this.cycle + COLOUR_TICKS);
        if (this.cycle >= crab.stunnedUntil) crab.chasing = true;
    }

    /** A hammer or blunt weapon stuns [crab] where it stands and turns it red. */
    smash(crab: Crab) {
        crab.stunnedUntil = this.cycle + stunTicks(this.fx, this.scaling.partySize);
        crab.chasing = false;
        crab.colour = "red";
        crab.until = this.cycle + COLOUR_TICKS;
    }

    stunned(crab: Crab): boolean {
        return this.cycle < crab.stunnedUntil;
    }

    /**
     * One tick: colours fade, crabs chase a raider within reach and bite one beside them, the orb
     * moves. Returns the crab that bites this tick, if any.
     */
    tick(player: SimPlayer): Crab | null {
        this.cycle++;
        if (this.cleared) return null;
        let biter: Crab | null = null;
        for (const crab of this.crabs) {
            if (crab.colour !== "white" && this.cycle >= crab.until) crab.colour = "white";
            this.chase(crab, player.tile);
            if (!biter && this.cycle >= crab.nextAttack && Math.abs(crab.npc.tile.x - player.tile.x) + Math.abs(crab.npc.tile.z - player.tile.z) === 1) {
                crab.nextAttack = this.cycle + CRAB_ATTACK_TICKS;
                biter = crab;
            }
        }
        this.moveOrb(player);
        return biter;
    }

    private chase(crab: Crab, target: Tile) {
        const distance = chebyshev(crab.npc.tile, target);
        if (distance > CRAB_AGGRO_RANGE) crab.chasing = false;
        else if (distance > 0) crab.chasing = true;
        if (!crab.chasing || this.stunned(crab)) return;
        const next = followStep(crab.npc.tile, target);
        if (!next || !this.walkable(next) || same(next, this.orb.tile) || this.crabAt(next)) return;
        crab.npc.tile = next;
    }

    private moveOrb(player: SimPlayer) {
        const step = STEP[this.heading];
        const next = { x: this.orb.tile.x + step.x, z: this.orb.tile.z + step.z };
        if (same(next, player.tile)) {
            const percent = ORB_PERCENT_MIN + this.fx.random.nextInt(ORB_PERCENT_MAX - ORB_PERCENT_MIN + 1);
            this.fx.hazard(player, Math.floor((player.hp * percent) / 100));
            this.reset();
            return;
        }
        const crab = this.crabAt(next);
        if (crab) {
            if (this.colour === "white") this.colour = crab.colour;
            else if (crab.colour !== this.colour) {
                this.reset();
                return;
            }
            this.heading = RIGHT[this.heading];
            return;
        }
        const crystal = this.crystals.find((c) => same(c.tile, next));
        if (crystal) {
            if (!crystal.lit && CRYSTAL_WANTS[crystal.kind] === this.colour) {
                crystal.lit = true;
                this.fx.spot("spotanim.raids_lasercrabs_shattercrystal", next);
                this.fx.message(this.cleared ? "The last crystal lights up. The way on is open." : "The crystal lights up.");
            }
            this.reset();
            return;
        }
        if (!this.walkable(next)) {
            this.reset();
            return;
        }
        this.orb.tile = next;
    }

    private reset() {
        this.fx.spot("spotanim.raids_lasercrabs_shattercrystal", this.orb.tile);
        this.orb.tile = this.spots.orb;
        this.heading = this.spots.heading;
        this.colour = "white";
    }
}
