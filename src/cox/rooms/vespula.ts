import { CombatStyle, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, sameTile, translate } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";
import { edgeDistance } from "./tekton.js";

export const VESPULA_SIZE = 5;
export const PORTAL_SIZE = 4;
export const GRUB_SIZE = 3;
export const SOLDIER_SIZE = 3;

export const VESPULA_BASE_HP = 200;
export const PORTAL_BASE_HP = 250;
export const SOLDIER_BASE_HP = 100;

export const BLOSSOM = 30;
export const GRUB_METER = 125;
const MAX_METER = GRUB_METER;
const INFECTED_METER = 50;
const METER_DECAY = 1;
const GROUND_PERCENT = 20;
const LAND_CHANCE = 4;
const GROUNDED_TICKS = 33;
const STING_TICKS = 20;
const PORTAL_TICKS = 2;
const PORTAL_RANGE = 7;
const PORTAL_DRAIN = 3;
const GRUB_RESPAWN = 10;
const SOLDIER_HEAL_TICKS = 4;
const SOLDIER_HEAL = 5;
const SOLDIER_LIFE = 33;
const ENRAGED_TICKS = 6;
const ENRAGED_STING_TICKS = 2;
const ENRAGED_PACE = 3;
const ENRAGED_SWEEP = 3;
const ENRAGED_STING = range(5, 20);
const ENRAGED_STOMP = range(2, 8);
const EXPLOSION = range(10, 20);

export const VESPULA_SEQ = {
    landing: "seq.vespula_landing",
    takeOff: "seq.vespula_takeoff",
    sting: "seq.vespula_attack_melee_flying",
    grubIdle: "seq.luxgrub_idle_healthy",
    hatch: "seq.vespine_hatch",
} as const;
const HATCH = "spotanim.raids_vespula_vespine_hatch";
const SOLDIER_EXPLODE = "spotanim.raids_vespula_vespine_explode";
const PORTAL_ATTACK = "spotanim.raids_vespula_portal_attack";

export type VespulaMode = "flying" | "enraged" | "grounded" | "cleared";
export type GrubState = "healthy" | "sickly" | "infected" | "dead";

export class Grub {
    readonly npc: SimNpc;
    meter = MAX_METER;
    stung = false;
    soldier: SimNpc | null = null;
    soldierTicks = 0;
    /** Ticks since the soldier dropped to the ground; -1 while it still flies. */
    groundedTicks = -1;
    respawnTicks = -1;

    constructor(readonly home: Tile) {
        this.npc = new SimNpc("npc.raids_vespula_caterpillar_healthy", home, MAX_METER);
    }

    get state(): GrubState {
        if (this.soldier || this.respawnTicks >= 0) return "dead";
        if (!this.stung) return "healthy";
        return this.meter <= INFECTED_METER ? "infected" : "sickly";
    }
}

export interface VespulaSpots {
    portal: Tile;
    vespula: Tile;
    grubs: readonly Tile[];
}

export interface VespulaHooks {
    /** A free tile within [radius] of [near] for a hatching soldier. */
    freeNear: (near: Tile, radius: number) => Tile;
}

/**
 * Vespula flies over the room stinging one healthy lux grub every 20 ticks. A stung grub's meter
 * drains a point a tick; blossoms put 30 back and a full meter cures it, an empty one hatches a
 * vespine soldier that heals her and the portal 5 every 4 ticks and explodes after 33. Flying, she
 * can't drop below one hitpoint and only a halberd reaches her in melee; from 20% each hit has a
 * one in four chance of grounding her (certain at one hitpoint) for 33 ticks, after which she flies
 * at full health. The portal drains 3 prayer every 2 ticks from anyone within 7 (3 damage when
 * there is none left); hitting it while she flies enrages her over it, stomping and stinging.
 * Breaking the portal clears the room. Port of VespulaRoom in content/raids/cox.
 */
export class VespulaFight {
    readonly vespula: SimNpc;
    readonly portal: SimNpc;
    readonly grubs: Grub[];
    mode: VespulaMode = "flying";
    /** Set once a player has attacked her: until then she only stings grubs. */
    provoked = false;
    private ticks = 0;
    private groundedTicks = 0;
    private enragedTicks = 0;
    private sweep = 0;
    private readonly soldierHp: number;

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        spots: VespulaSpots,
        private readonly hooks: VespulaHooks,
    ) {
        this.vespula = new SimNpc("npc.raids_vespula_flying", spots.vespula, scaling.hitpoints(VESPULA_BASE_HP));
        this.portal = new SimNpc("npc.raids_vespula_portal", spots.portal, scaling.hitpoints(PORTAL_BASE_HP));
        this.grubs = spots.grubs.map((t) => new Grub(t));
        this.soldierHp = scaling.hitpoints(SOLDIER_BASE_HP);
    }

    get soldiers(): SimNpc[] {
        return this.grubs.flatMap((g) => (g.soldier ? [g.soldier] : []));
    }

    /** Where she flies while enraged: back and forth in front of the portal. */
    get moveGoal(): Tile | null {
        if (this.mode !== "enraged") return null;
        const front = translate(this.portal.tile, (PORTAL_SIZE - VESPULA_SIZE) >> 1, -VESPULA_SIZE);
        return translate(front, this.sweep % 2 === 0 ? -ENRAGED_SWEEP : ENRAGED_SWEEP, 0);
    }

    tick(players: readonly SimPlayer[]): boolean {
        if (this.mode === "cleared") return true;
        if (!this.portal.alive) {
            this.mode = "cleared";
            this.vespula.hp = 0;
            for (const g of this.grubs) if (g.soldier) g.soldier.hp = 0;
            this.fx.message("The portal collapses.", "00ff00");
            return true;
        }
        const living = players.filter((p) => p.alive);
        this.ticks++;
        if (this.vespula.alive) {
            if (this.mode === "grounded" && --this.groundedTicks <= 0) this.takeOff();
            if (this.ticks % STING_TICKS === 0 && this.mode !== "grounded") this.sting();
            if (this.mode === "enraged") this.tickEnraged(living);
        }
        if (this.ticks % PORTAL_TICKS === 0) this.drainPrayer(living);
        for (const grub of this.grubs) this.tickGrub(grub, living);
        return false;
    }

    /** Damage [npc] takes from a hit of [rolled]; [halberd] when it came from a halberd. */
    hit(npc: SimNpc, rolled: number, style: CombatStyle, halberd = false): number {
        if (!npc.alive || this.mode === "cleared") return 0;
        let damage = Math.max(0, rolled);
        if (npc === this.vespula) {
            this.provoked = true;
            if (this.mode !== "grounded") {
                if (style === "melee" && !halberd) damage = 0;
                damage = Math.min(damage, npc.hp - 1);
            }
            npc.hp -= Math.min(npc.hp, damage);
            const low = npc.hp * 100 <= npc.maxHp * GROUND_PERCENT;
            if (this.mode !== "grounded" && low && (npc.hp <= 1 || this.fx.random.nextInt(LAND_CHANCE) === 0)) this.ground();
            return damage;
        }
        const grub = this.grubs.find((g) => g.soldier === npc);
        if (grub) return this.hitSoldier(grub, npc, damage, style, halberd);
        damage = Math.min(npc.hp, damage);
        npc.hp -= damage;
        if (npc === this.portal && this.mode !== "grounded" && this.vespula.alive) this.enrage();
        return damage;
    }

    /** True once [npc], a vespine soldier, has dropped to the ground. */
    soldierGrounded(npc: SimNpc): boolean {
        return (this.grubs.find((g) => g.soldier === npc)?.groundedTicks ?? -1) >= 0;
    }

    /**
     * A soldier flies like Vespula (no melee but a halberd) until it is low, then drops: grounded it
     * takes no ranged and explodes [SOLDIER_LIFE] ticks later unless it dies first (wiki: Vespine soldier).
     */
    private hitSoldier(grub: Grub, npc: SimNpc, rolled: number, style: CombatStyle, halberd: boolean): number {
        let damage = rolled;
        if (grub.groundedTicks < 0) {
            if (style === "melee" && !halberd) damage = 0;
            damage = Math.min(damage, npc.hp - 1);
        } else if (style === "ranged") damage = 0;
        damage = Math.max(0, Math.min(npc.hp, damage));
        npc.hp -= damage;
        if (grub.groundedTicks < 0 && npc.hp * 100 <= npc.maxHp * GROUND_PERCENT) {
            grub.groundedTicks = 0;
            this.fx.anim(npc, VESPULA_SEQ.landing);
        }
        return damage;
    }

    /** Feeds [grub] a blossom; false when it can't eat (hatched or regrowing). */
    feed(grub: Grub): boolean {
        if (grub.soldier || grub.respawnTicks >= 0) return false;
        grub.meter = Math.min(MAX_METER, grub.meter + BLOSSOM);
        if (grub.meter >= MAX_METER) grub.stung = false;
        return true;
    }

    private ground() {
        this.mode = "grounded";
        this.groundedTicks = GROUNDED_TICKS;
        this.enragedTicks = 0;
        this.fx.anim(this.vespula, VESPULA_SEQ.landing);
        this.fx.message("Vespula lands! Destroy the portal before she flies again.", "ff0000");
    }

    private takeOff() {
        this.mode = "flying";
        this.vespula.hp = this.vespula.maxHp;
        this.fx.anim(this.vespula, VESPULA_SEQ.takeOff);
        this.fx.message("Vespula takes to the air again, fully healed.");
    }

    private enrage() {
        const calm = this.mode !== "enraged";
        this.enragedTicks = ENRAGED_TICKS;
        if (!calm) return;
        this.mode = "enraged";
        this.sweep = 0;
        this.fx.message("Vespula becomes enraged!", "ff0000");
    }

    private sting() {
        const options = this.grubs.filter((g) => !g.soldier && g.respawnTicks < 0 && !g.stung);
        if (options.length === 0) return;
        const grub = this.fx.random.pick(options);
        grub.stung = true;
        this.fx.anim(this.vespula, VESPULA_SEQ.sting);
    }

    private tickEnraged(players: SimPlayer[]) {
        this.enragedTicks--;
        if (this.enragedTicks % ENRAGED_PACE === 0) this.sweep++;
        let stung = false;
        for (const p of players) {
            const d = edgeDistance(this.vespula.tile, VESPULA_SIZE, p.tile);
            if (d === 0) this.fx.hazard(p, this.fx.roll(ENRAGED_STOMP), 0, "Trampled");
            else if (d === 1 && this.enragedTicks % ENRAGED_STING_TICKS === 0) {
                this.fx.hazard(p, this.fx.roll(ENRAGED_STING), 0, "Enraged sting");
                stung = true;
            }
        }
        if (stung) this.fx.anim(this.vespula, VESPULA_SEQ.sting);
        if (this.enragedTicks <= 0) this.mode = "flying";
    }

    private drainPrayer(players: SimPlayer[]) {
        for (const p of players) {
            if (edgeDistance(this.portal.tile, PORTAL_SIZE, p.tile) > PORTAL_RANGE) continue;
            this.fx.projectile(this.portal, p, PORTAL_ATTACK);
            if (p.stats.prayer > 0) p.drain("prayer", PORTAL_DRAIN);
            else this.fx.hazard(p, PORTAL_DRAIN, 2, "Abyssal portal");
        }
    }

    private tickGrub(grub: Grub, players: SimPlayer[]) {
        const soldier = grub.soldier;
        if (soldier) {
            if (!soldier.alive) {
                grub.soldier = null;
                grub.respawnTicks = GRUB_RESPAWN;
                return;
            }
            grub.soldierTicks++;
            if (grub.soldierTicks % SOLDIER_HEAL_TICKS === 0) {
                if (this.vespula.alive) this.vespula.heal(SOLDIER_HEAL);
                this.portal.heal(SOLDIER_HEAL);
            }
            if (grub.groundedTicks >= 0) grub.groundedTicks++;
            if (grub.groundedTicks >= SOLDIER_LIFE) {
                this.fx.spot(SOLDIER_EXPLODE, soldier.tile);
                for (const p of players) if (edgeDistance(soldier.tile, SOLDIER_SIZE, p.tile) <= 1) this.fx.hazard(p, this.fx.roll(EXPLOSION), 0, "Exploding soldier");
                soldier.hp = 0;
            }
            return;
        }
        if (grub.respawnTicks >= 0) {
            if (--grub.respawnTicks < 0) {
                grub.meter = MAX_METER;
                grub.stung = false;
                this.fx.anim(grub.npc, VESPULA_SEQ.grubIdle);
            }
            return;
        }
        if (!grub.stung) return;
        grub.meter -= METER_DECAY;
        grub.npc.hp = Math.max(0, grub.meter);
        if (grub.meter > 0) return;
        this.fx.spot(HATCH, grub.home);
        const at = this.hooks.freeNear(grub.home, 2);
        grub.soldier = new SimNpc("npc.raids_vespula_vespine_walking", sameTile(at, grub.home) ? grub.home : at, this.soldierHp);
        grub.soldierTicks = 0;
        grub.groundedTicks = -1;
        this.fx.anim(grub.soldier, VESPULA_SEQ.hatch);
    }
}
