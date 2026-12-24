import { CombatStyle, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, chebyshev } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";
import { covers, edgeDistance } from "./tekton.js";
import { VASA_LOB } from "../projectiles.js";

export const VASA_SIZE = 5;
export const VASA_CRYSTAL_SIZE = 4;
export const VASA_BASE_HP = 300;
export const VASA_CRYSTAL_HP = 120;

export type VasaMode = "dormant" | "charge" | "to-crystal" | "siphon" | "to-centre" | "dead";

export interface VasaHooks {
    /** Throws one boulder at [player]'s tile; lands on the 3x3 around it after the flight. */
    boulderHit(player: SimPlayer): void;
    walkable(t: Tile): boolean;
    /** Restores up to [amount] of Vasa's drained Defence. */
    restoreDefence(amount: number): void;
}

export class VasaCrystal {
    active = false;
    loc: SimLoc;

    constructor(
        readonly npc: SimNpc,
        loc: SimLoc,
    ) {
        this.loc = loc;
    }
}

const CRYSTAL_ON = "loc.raids_vasanistirio_crystal_on";
const CRYSTAL_OFF = "loc.raids_vasanistirio_crystal_off";
const FLAME = "loc.raids_vasanistirio_fire";
export const VASA_SEQ = {
    spawn: "seq.vasa_spawn",
    stunSpawn: "seq.vasa_stun_spawn",
    attack: "seq.vasa_attack",
    healSpawn: "seq.vasa_heal_spawn",
    healed: "seq.vasa_healed",
    death: "seq.vasa_death",
} as const;
const GRAB_SPOT = "spotanim.xeric_teleport_spotanim";
const BLAST_TRAVEL = "spotanim.raids_vasanistirio_magic_travel";
const BLAST_IMPACT = "spotanim.raids_vasanistirio_magic_impact";
const BOULDER_TRAVEL = "spotanim.raids_vasanistirio_range_travel";
const BOULDER_IMPACT = "spotanim.raids_vasanistirio_range_impact";

const WAKE_RANGE = 10;
const ATTACK_TICKS = 3;
const BOULDER_RANGE = 8;
const BOULDER_FLIGHT = 3;
const STOMP = range(1, 8);
const CHARGE_TICKS = 8;
const FLAME_DAMAGE = range(10, 20);
const SOLO_SPARE = 5;
const WALL_DISTANCE = 9;
const CENTRE_REACH = 1;
const CRYSTAL_REACH = 1;
const WALK_TIMEOUT = 20;
const SIPHON_TICKS = 2;
const SIPHON_TIMER = 66;
const CRYSTAL_MAGIC_DIVISOR = 3;

/** Tiles between two square footprints along the axis where they are furthest apart (0 = touching or overlapping). */
function gap(a: Tile, aSize: number, b: Tile, bSize: number): number {
    const dx = Math.max(0, b.x - (a.x + aSize - 1), a.x - (b.x + bSize - 1));
    const dz = Math.max(0, b.z - (a.z + aSize - 1), a.z - (b.z + bSize - 1));
    return Math.max(dx, dz);
}

/**
 * Vasa Nistirio, solo or in a party. He wakes from a rock pile when someone comes within ten
 * tiles, lights a flame across the entrance, and opens with his teleport: half the party (all of a
 * solo) lands beside him, frozen and without prayers, the rest by the walls. After eight ticks he
 * blasts everyone beside him for the grabbed raiders' hitpoints less five each, shared out;
 * runners-in praying magic take none. He then lights a corner crystal and walks to it throwing
 * boulders, and siphons it, invulnerable: 1% hitpoints and 10% + 1 Defence every two ticks, kept
 * only if the crystal survives. A 66-tick timer runs while any crystal glows; breaking his crystal
 * sends him to another, and when the timer ends he heals what he siphoned, walks to the centre and
 * teleports again. Port of VasaRoom in content/raids/cox, wiki-checked.
 */
export class VasaFight {
    readonly vasa: SimNpc;
    readonly crystals: VasaCrystal[];
    mode: VasaMode = "dormant";
    target: VasaCrystal | null = null;
    private last: VasaCrystal | null = null;
    private ticks = 0;
    private attackTicks = 0;
    private siphonTimer = -1;
    private siphoned = 0;
    private defenceSiphoned = 0;
    private grabbed = new Map<SimPlayer, number>();
    private flame: SimLoc | null = null;
    private onFlame = new Set<SimPlayer>();

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        readonly centre: Tile,
        crystalTiles: readonly Tile[],
        private readonly flameTile: Tile,
        private readonly baseDefence: number,
        private readonly hooks: VasaHooks,
    ) {
        this.vasa = new SimNpc("npc.raids_vasanistirio_walking", centre, scaling.hitpoints(VASA_BASE_HP));
        this.crystals = crystalTiles.map(
            (t) => new VasaCrystal(new SimNpc("npc.raids_vasanistirio_crystal", t, VASA_CRYSTAL_HP), fx.addLoc(CRYSTAL_OFF, t)),
        );
    }

    get invulnerable(): boolean {
        return this.mode === "dormant" || this.mode === "charge" || this.mode === "siphon";
    }

    get moveGoal(): Tile | null {
        if (this.mode === "to-crystal") return this.target?.npc.tile ?? null;
        if (this.mode === "to-centre") return this.centre;
        return null;
    }

    get siphonTicksLeft(): number {
        return this.siphonTimer;
    }

    /** Damage [npc] takes from [rolled]; only Vasa while he walks, and only the glowing crystal. */
    hit(npc: SimNpc, rolled: number, style: CombatStyle): number {
        let damage = rolled;
        if (npc === this.vasa) {
            if (this.invulnerable || this.mode === "dead") damage = 0;
        } else {
            const crystal = this.crystals.find((c) => c.npc === npc);
            if (!crystal?.active || crystal !== this.target) damage = 0;
            else if (style === "ranged") damage = 0;
            else if (style === "magic") damage = Math.floor(damage / CRYSTAL_MAGIC_DIVISOR);
        }
        damage = Math.min(npc.hp, Math.max(0, damage));
        npc.hp -= damage;
        return damage;
    }

    tick(players: readonly SimPlayer[]): boolean {
        if (this.mode === "dead") return true;
        if (!this.vasa.alive) {
            this.mode = "dead";
            this.fx.anim(this.vasa, VASA_SEQ.death);
            for (const c of this.crystals) if (c.active) this.setActive(c, false);
            if (this.flame) this.fx.delLoc(this.flame);
            return true;
        }
        const alive = players.filter((p) => p.alive);
        if (this.mode === "dormant") {
            if (alive.some((p) => edgeDistance(this.vasa.tile, VASA_SIZE, p.tile) <= WAKE_RANGE)) {
                this.fx.anim(this.vasa, VASA_SEQ.spawn);
                this.flame = this.fx.addLoc(FLAME, this.flameTile);
                this.fx.message("Vasa Nistirio awakens!", "ff0000");
                this.startCharge(alive);
            }
            return false;
        }
        this.burnFlame(alive);
        this.ticks++;
        for (const p of alive) if (covers(this.vasa.tile, VASA_SIZE, p.tile)) this.fx.hazard(p, this.fx.roll(STOMP), 0, "Trampled");
        if ((this.mode === "to-crystal" || this.mode === "to-centre") && ++this.attackTicks % ATTACK_TICKS === 0) this.boulders(alive);
        switch (this.mode) {
            case "charge":
                if (this.ticks >= CHARGE_TICKS) this.explode(alive);
                break;
            case "to-crystal":
                this.tickToCrystal();
                break;
            case "siphon":
                this.tickSiphon();
                break;
            case "to-centre":
                if (chebyshev(this.vasa.tile, this.centre) <= CENTRE_REACH || this.ticks > WALK_TIMEOUT) this.startCharge(alive);
                break;
        }
        return false;
    }

    private tickToCrystal() {
        const crystal = this.target;
        if (!crystal) return this.walkToCentre();
        if (this.siphonTimer > 0) this.siphonTimer--;
        if (!crystal.npc.alive) return this.crystalBroken(crystal);
        if (this.siphonTimer === 0) return this.finishSiphon();
        if (gap(this.vasa.tile, VASA_SIZE, crystal.npc.tile, VASA_CRYSTAL_SIZE) <= CRYSTAL_REACH || this.ticks > WALK_TIMEOUT) {
            if (this.siphonTimer < 0) this.siphonTimer = SIPHON_TIMER;
            this.mode = "siphon";
            this.ticks = 0;
            this.fx.anim(this.vasa, VASA_SEQ.healSpawn);
        }
    }

    private tickSiphon() {
        const crystal = this.target;
        if (!crystal) return this.walkToCentre();
        this.siphonTimer--;
        if (!crystal.npc.alive) return this.crystalBroken(crystal);
        if (this.ticks % SIPHON_TICKS === 0) {
            this.siphoned += Math.max(1, Math.floor(this.vasa.maxHp / 100));
            this.defenceSiphoned += Math.floor(this.baseDefence / 10) + 1;
        }
        if (this.siphonTimer <= 0) this.finishSiphon();
    }

    private startCharge(players: readonly SimPlayer[]) {
        this.mode = "charge";
        this.ticks = 0;
        this.grabbed.clear();
        this.fx.anim(this.vasa, VASA_SEQ.stunSpawn);
        const shuffled = this.fx.random.shuffle(players);
        const beside = Math.ceil(shuffled.length / 2);
        shuffled.forEach((player, i) => {
            this.fx.spot(GRAB_SPOT, player);
            if (i < beside) {
                this.fx.teleport(player, this.besideTile());
                player.frozenTicks = CHARGE_TICKS;
                player.prayerLockTicks = CHARGE_TICKS + 1;
                this.grabbed.set(player, player.hp);
            } else {
                const wall = this.wallTile();
                if (wall) this.fx.teleport(player, wall);
            }
        });
    }

    private besideTile(): Tile {
        const v = this.vasa.tile;
        const ring: Tile[] = [];
        for (let dx = -1; dx <= VASA_SIZE; dx++)
            for (let dz = -1; dz <= VASA_SIZE; dz++) {
                const t = { x: v.x + dx, z: v.z + dz };
                if (!covers(v, VASA_SIZE, t) && this.hooks.walkable(t)) ring.push(t);
            }
        return ring.length ? this.fx.random.pick(ring) : { x: v.x - 1, z: v.z - 1 };
    }

    private wallTile(): Tile | null {
        const v = this.vasa.tile;
        for (let r = WALL_DISTANCE; r >= CENTRE_REACH + 2; r--) {
            const options: Tile[] = [];
            for (let dx = -r; dx <= r + VASA_SIZE; dx++)
                for (let dz = -r; dz <= r + VASA_SIZE; dz++) {
                    const t = { x: v.x + dx, z: v.z + dz };
                    if (edgeDistance(v, VASA_SIZE, t) === r && this.hooks.walkable(t)) options.push(t);
                }
            if (options.length) return this.fx.random.pick(options);
        }
        return null;
    }

    private explode(players: readonly SimPlayer[]) {
        let pool = 0;
        for (const hp of this.grabbed.values()) pool += Math.max(0, hp - SOLO_SPARE);
        const beside = players.filter((p) => edgeDistance(this.vasa.tile, VASA_SIZE, p.tile) <= 1 && !covers(this.vasa.tile, VASA_SIZE, p.tile));
        const share = beside.length ? Math.ceil(pool / beside.length) : 0;
        for (const p of beside) {
            this.fx.projectile(this.vasa, p, BLAST_TRAVEL, 1, VASA_LOB);
            this.fx.spot(BLAST_IMPACT, p);
            if (!this.grabbed.has(p) && p.protects("magic")) continue;
            this.fx.hazard(p, share, 0, "Teleport blast", "magic");
        }
        this.grabbed.clear();
        this.last = null;
        this.chooseCrystal();
    }

    private chooseCrystal() {
        const choices = this.crystals.filter((c) => c !== this.last);
        const crystal = this.fx.random.pick(choices.length ? choices : this.crystals);
        crystal.npc.hp = crystal.npc.maxHp;
        this.setActive(crystal, true);
        this.target = crystal;
        this.siphoned = 0;
        this.defenceSiphoned = 0;
        this.mode = "to-crystal";
        this.ticks = 0;
    }

    private crystalBroken(crystal: VasaCrystal) {
        this.setActive(crystal, false);
        this.last = crystal;
        this.fx.anim(this.vasa, VASA_SEQ.healed);
        this.chooseCrystal();
    }

    private finishSiphon() {
        if (this.mode === "siphon") {
            this.vasa.heal(this.siphoned);
            this.hooks.restoreDefence(this.defenceSiphoned);
        }
        if (this.target) {
            this.setActive(this.target, false);
            this.last = this.target;
        }
        this.fx.anim(this.vasa, VASA_SEQ.healed);
        this.walkToCentre();
    }

    private walkToCentre() {
        this.target = null;
        this.siphoned = 0;
        this.defenceSiphoned = 0;
        this.siphonTimer = -1;
        this.mode = "to-centre";
        this.ticks = 0;
    }

    private setActive(crystal: VasaCrystal, active: boolean) {
        crystal.active = active;
        this.fx.delLoc(crystal.loc);
        crystal.loc = this.fx.addLoc(active ? CRYSTAL_ON : CRYSTAL_OFF, crystal.npc.tile);
    }

    /** The flame across the entrance burns anyone who steps into it. */
    private burnFlame(players: readonly SimPlayer[]) {
        if (!this.flame) return;
        const f = this.flame.tile;
        for (const p of players) {
            const inFlame = p.tile.x >= f.x && p.tile.x <= f.x + 1 && p.tile.z >= f.z && p.tile.z <= f.z + 1;
            if (inFlame && !this.onFlame.has(p)) this.fx.hazard(p, this.fx.roll(FLAME_DAMAGE), 0, "Flame barrier");
            if (inFlame) this.onFlame.add(p);
            else this.onFlame.delete(p);
        }
    }

    private boulders(players: readonly SimPlayer[]) {
        const targets = players.filter(
            (p) => !covers(this.vasa.tile, VASA_SIZE, p.tile) && edgeDistance(this.vasa.tile, VASA_SIZE, p.tile) <= BOULDER_RANGE,
        );
        if (!targets.length) return;
        this.fx.anim(this.vasa, VASA_SEQ.attack);
        for (const target of targets) {
            const t = target.tile;
            this.fx.projectile(this.vasa, t, BOULDER_TRAVEL, BOULDER_FLIGHT, VASA_LOB);
            this.fx.later(BOULDER_FLIGHT, () => {
                this.fx.spot(BOULDER_IMPACT, t);
                for (const victim of players) if (victim.alive && chebyshev(victim.tile, t) <= 1) this.hooks.boulderHit(victim);
            });
        }
    }
}
