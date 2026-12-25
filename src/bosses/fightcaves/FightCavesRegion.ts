import { MagicWeapon, MeleeWeapon, Player, RangedWeapon } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { chat } from "../../app/chat";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController, magicDelay, thrownDelay } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import type { Gameval } from "../../generated/gamevals";
import { CAVE_NPCS, JAD_SEQS, KEK_SEQS, KETZEK_SEQS, KIH_SEQS, MEJKOT_SEQS, XIL_SEQS } from "./assets";
import {
    CaveRun,
    HEALER_HEAL,
    HEALER_LEASH,
    HEALER_POINTS,
    HEALER_REACH_TAGGED,
    JAD_HEALER_HP,
    JAD_MELEE_SPEED,
    JAD_PRAYER_TICKS,
    JAD_ROCK_TICKS,
    JadHealers,
    JadStyle,
    KEK_RECOIL,
    KIH_PRAYER_DRAIN,
    KINDS,
    Kind,
    MEJKOT_HEAL,
    PLAYER_START,
    ROTATIONS,
    SPAWN_TILES,
    Spawn,
    SpawnPoint,
    jadFireFlight,
    jadFireTicks,
    jadStyle,
    mejkotHealTarget,
    tokkul,
} from "./caves";
import { caveLoadouts } from "./loadouts";

interface Look {
    seqs: readonly Gameval[];
    idle: Gameval;
    walk: Gameval;
    death: Gameval;
}

const LOOKS: Record<Kind, Look> = {
    kih: { seqs: KIH_SEQS, idle: "seq.firebat_ready", walk: "seq.firebat_walk", death: "seq.firebat_death" },
    kek: { seqs: KEK_SEQS, idle: "seq.lavabeast_ready", walk: "seq.lavabeast_walk", death: "seq.lavabeast_death" },
    kekSmall: { seqs: KEK_SEQS, idle: "seq.lavabeast_ready", walk: "seq.lavabeast_walk", death: "seq.lavabeast_death" },
    xil: { seqs: XIL_SEQS, idle: "seq.magmaquris_ready", walk: "seq.magmaquris_walk", death: "seq.magmaquris_death" },
    mejkot: { seqs: MEJKOT_SEQS, idle: "seq.lizard_cleric_ready", walk: "seq.lizard_cleric_walk", death: "seq.lizard_cleric_death" },
    ketzek: { seqs: KETZEK_SEQS, idle: "seq.igniferum_ready", walk: "seq.igniferum_walk", death: "seq.igniferum_death" },
    jad: { seqs: JAD_SEQS, idle: "seq.lordmagmus_ready", walk: "seq.lordmagmus_walk", death: "seq.lordmagmus_death" },
    hurkot: { seqs: MEJKOT_SEQS, idle: "seq.lizard_cleric_ready", walk: "seq.lizard_cleric_walk", death: "seq.lizard_cleric_death" },
};

/** Jad's mouth, cache units above the floor: the launch flash sits there. */
const JAD_MOUTH = 400;

const NO_DEFENCE = { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 };

/** Healers' magic and ranged defence +100 (wiki infobox); everything else in the cave has none. */
const DEFENCE: Partial<Record<Kind, typeof NO_DEFENCE>> = {
    hurkot: { stab: 0, slash: 0, crush: 0, magic: 100, range: 100 },
};

/** A cave monster: walks the engine's way (so rocks and other monsters trap it) and stops once it can hit. */
class CaveMob extends MonsterMob {
    /** The style of Jad's last attack: a bite comes round again in 4 ticks, the rest in 8. */
    lastStyle: JadStyle | null = null;
    tagged = false;
    /** Where a healer came out, so a respawned set refills the empty points. */
    home: SpawnPoint | null = null;

    constructor(
        region: RoomRegion,
        location: { x: number; y: number },
        npc: SimNpc,
        spec: MonsterSpec,
        readonly kind: Kind,
    ) {
        super(region, location, npc, spec);
    }

    override canMove() {
        return super.canMove() && !this.hasLOS && !this.isFrozen();
    }

    override get attackSpeed() {
        return this.lastStyle === "melee" ? JAD_MELEE_SPEED : super.attackSpeed;
    }

    override get combatLevel() {
        return KINDS[this.kind]?.level ?? 0;
    }
}

class CavesController extends MonsterRoomController {
    readonly run: CaveRun;
    readonly rng: Rng;
    readonly healing = new JadHealers();
    private readonly wave = new Set<SimNpc>();
    private readonly healers = new Set<CaveMob>();
    jad: CaveMob | null = null;
    /** The Jad prayer drill keeps his healers away. */
    healersOn = true;
    private readonly weapons = {
        stab: new MeleeWeapon(),
        crush: new MeleeWeapon(),
        ranged: new RangedWeapon(),
        magic: new MagicWeapon(),
    };
    private ended = false;

    constructor(
        region: RoomRegion,
        player: Player,
        seed: number,
        rotation: number,
        startWave: number,
        /** Jad comes out already below his healer threshold, healers and all (practice). */
        private readonly atHealers = false,
    ) {
        super(region, player, seed, "TzHaar Fight Cave");
        this.rng = this.fx.random;
        this.run = new CaveRun(rotation, startWave);
        chat.push("You're on your own now JalYt, prepare to fight for your life!", "ff981f");
    }

    protected get cleared() {
        return false;
    }

    protected override get won() {
        return this.run.won;
    }

    get alive(): number {
        let n = 0;
        for (const npc of this.wave) if (npc.alive) n++;
        return n;
    }

    get healersUp(): number {
        let n = 0;
        for (const mob of this.healers) if (mob.npc.alive) n++;
        return n;
    }

    protected step() {
        if (this.ended) return;
        const spawns = this.run.tick(this.alive);
        if (spawns) this.startWave(spawns);
        this.tickHealers();
        this.prune();
        if (this.run.won && !this.ended) this.finish();
    }

    private startWave(spawns: Spawn[]) {
        this.wave.clear();
        chat.push(`Wave: ${this.run.wave}`, "ef1020");
        for (const spawn of spawns) {
            const at = SPAWN_TILES[spawn.point];
            const mob = this.spawn(spawn.kind, at, spawn.marked);
            this.wave.add(mob.npc);
            if (spawn.kind === "jad") this.jad = mob;
        }
        if (this.jad && this.atHealers) {
            this.jad.npc.hp = JAD_HEALER_HP - 1;
            this.callHealers();
        }
    }

    private spawn(kind: Kind, at: Tile, marked = false): CaveMob {
        const spec = KINDS[kind];
        const npc = new SimNpc(kind, at, spec.hp);
        const look = LOOKS[kind];
        const mob = new CaveMob(
            this.region as RoomRegion,
            toTrainer(at),
            npc,
            {
                name: spec.name,
                npc: CAVE_NPCS[kind][marked ? 1 : 0],
                seqs: look.seqs,
                size: spec.size,
                stats: spec.stats,
                bonuses: {
                    attack: { ...NO_DEFENCE, magic: spec.magicAttack },
                    defence: DEFENCE[kind] ?? NO_DEFENCE,
                    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                },
                attackSpeed: spec.attackSpeed,
                reach: spec.reach,
                idle: look.idle,
                walk: look.walk,
                death: look.death,
                regenTicks: 100,
                attack: (m) => this.attack(m as CaveMob),
                hit: (rolled, style, by) => this.onHit(mob, rolled, style, by === this.player),
            },
            kind,
        );
        this.add(mob);
        if (kind !== "hurkot") mob.aggro = this.player;
        return mob;
    }

    private onHit(mob: CaveMob, rolled: number, style: string, byPlayer: boolean): number {
        const npc = mob.npc;
        const dealt = Math.min(npc.hp, rolled);
        npc.hp -= dealt;
        if (mob.kind === "kek" && style === "melee" && byPlayer) this.fx.hazard(this.bridge.sim, KEK_RECOIL, 0, "Tz-Kek recoil");
        if (mob.kind === "hurkot" && byPlayer) this.tag(mob);
        if (npc.hp <= 0) this.died(mob);
        else if (mob === this.jad) this.callHealers();
        return dealt;
    }

    private died(mob: CaveMob) {
        if (mob.kind === "kek") {
            const { x, z } = mob.npc.tile;
            for (const dx of [0, 1]) {
                const small = this.spawn("kekSmall", { x: x + dx, z });
                this.wave.add(small.npc);
            }
        }
        if (mob === this.jad) {
            for (const healer of this.healers) this.dismiss(healer.npc);
        }
    }

    private callHealers() {
        const jad = this.jad;
        if (!jad || !this.healersOn) return;
        const count = this.healing.update(jad.npc, this.healersUp);
        if (count <= 0) return;
        const free = HEALER_POINTS.filter((point) => ![...this.healers].some((h) => h.npc.alive && h.home === point));
        for (const point of free.slice(0, count)) {
            const healer = this.spawn("hurkot", SPAWN_TILES[point]);
            healer.home = point;
            healer.aggro = jad;
            this.healers.add(healer);
        }
    }

    private tag(healer: CaveMob) {
        healer.tagged = true;
        healer.aggro = this.player;
    }

    /** Healers walk to Jad and heal him; a tagged one fights the player and still heals from close by. */
    private tickHealers() {
        const jad = this.jad;
        for (const healer of this.healers) {
            if (!healer.npc.alive) continue;
            if (this.player.aggro === healer && !healer.tagged) this.tag(healer);
            if (!jad || !jad.npc.alive) continue;
            if (healer.tagged && this.distanceTo(healer) > HEALER_LEASH) {
                healer.tagged = false;
                healer.aggro = jad;
            }
            if (healer.tagged && (this.ticks % 4 === 0) && this.healerReach(healer, jad) <= HEALER_REACH_TAGGED) this.heal(healer, jad.npc, HEALER_HEAL);
        }
    }

    private healerReach(healer: CaveMob, jad: CaveMob): number {
        const h = healer.location;
        const { x, y } = jad.location;
        const dx = Math.max(0, x - h.x, h.x - (x + jad.size - 1));
        const dy = Math.max(0, h.y - y, y - jad.size + 1 - h.y);
        return Math.max(dx, dy);
    }

    private heal(by: CaveMob, target: SimNpc, amount: number) {
        const before = target.hp;
        target.heal(amount);
        by.play("seq.lizard_cleric_heal");
        const mob = this.mobs.get(target);
        if (mob) {
            mob.syncHitpoints();
            this.fx.spot("spotanim.tzhaar_heal", { x: target.tile.x, z: target.tile.z }, 128);
        }
        if (target === this.jad?.npc && before < target.maxHp) this.callHealers();
    }

    private prune() {
        for (const [npc, mob] of this.mobs) {
            if (npc.alive || this.region.mobs.includes(mob)) continue;
            this.mobs.delete(npc);
            this.healers.delete(mob as CaveMob);
        }
    }

    private finish() {
        this.ended = true;
        const seconds = (this.ticks * 0.6).toFixed(1);
        chat.push(`You have defeated TzTok-Jad, I am most impressed! Run time ${seconds}s.`, "00ff00");
        chat.push(`Reward: a fire cape and ${tokkul(this.run.wavesDone, true).toLocaleString()} Tokkul.`, "00ff00");
    }

    private attack(mob: CaveMob): boolean {
        const close = beside(mob, this.player);
        const distance = this.distanceTo(mob);
        const sim = this.bridge.sim;
        switch (mob.kind) {
            case "kih":
                if (!close) return false;
                mob.play("seq.firebat_attack");
                this.melee(mob, "stab");
                sim.drain("prayer", KIH_PRAYER_DRAIN);
                break;
            case "kek":
            case "kekSmall":
                if (!close) return false;
                mob.play("seq.lavabeast_attack");
                this.melee(mob, "crush");
                break;
            case "xil":
                if (close && this.rng.bool()) {
                    mob.play("seq.magmaquris_punch");
                    this.melee(mob, "crush");
                    break;
                }
                mob.play("seq.magmaquris_spine_attack");
                this.shot(mob, "ranged", "spotanim.tzhaar_spine_attack", thrownDelay(distance), null);
                break;
            case "mejkot": {
                if (!close) return false;
                const beside = [...this.mobs.keys()].filter((npc) => npc !== mob.npc && npc.alive && this.adjacent(mob, this.mobs.get(npc)!));
                const target = mejkotHealTarget(mob.npc, beside);
                if (target) {
                    this.heal(mob, target, this.rng.roll(MEJKOT_HEAL));
                    break;
                }
                mob.play("seq.lizard_cleric_attack");
                this.melee(mob, "crush");
                break;
            }
            case "ketzek":
                if (this.adjacent(mob, this.player as unknown as MonsterMob) && this.rng.bool()) {
                    mob.play("seq.igniferum_attack");
                    this.melee(mob, "stab");
                    break;
                }
                mob.play("seq.igniferum_ranged");
                this.shot(mob, "magic", "spotanim.tzhaar_fire_launch_travel", magicDelay(distance), "spotanim.tzhaar_fire_launch_impact");
                break;
            case "jad":
                this.jadAttack(mob, close);
                break;
            case "hurkot":
                if (mob.aggro !== this.player) {
                    if (mob.aggro === this.jad && this.jad) this.heal(mob, this.jad.npc, HEALER_HEAL);
                    break;
                }
                if (!close) return false;
                mob.play("seq.lizard_cleric_attack");
                this.melee(mob, "crush");
                break;
        }
        this.bridge.apply(this.fx.drain());
        return true;
    }

    private adjacent(a: MonsterMob, b: MonsterMob): boolean {
        const ax = a.location.x, ay = a.location.y, bx = b.location.x, by = b.location.y;
        const gapX = Math.max(0, bx - (ax + a.size - 1), ax - (bx + b.size - 1));
        const gapY = Math.max(0, (ay - a.size + 1) - by, (by - b.size + 1) - ay);
        return Math.max(gapX, gapY) <= 1;
    }

    private melee(mob: CaveMob, style: "stab" | "crush") {
        const weapon = fixedMax(style === "stab" ? this.weapons.stab : this.weapons.crush, KINDS[mob.kind].maxHit.melee ?? 0);
        this.bridge.npcHit(mob, weapon, style, "melee", 0);
    }

    private shot(mob: CaveMob, style: "ranged" | "magic", travel: Gameval, delay: number, impact: Gameval | null) {
        const max = KINDS[mob.kind].maxHit[style] ?? 0;
        const weapon = fixedMax(style === "ranged" ? this.weapons.ranged : this.weapons.magic, max);
        this.fx.projectile(mob.npc, this.bridge.sim, travel, delay);
        if (impact) this.fx.later(delay, () => this.fx.spot(impact, this.bridge.sim));
        this.bridge.npcHit(mob, weapon, style === "ranged" ? "range" : "magic", style === "ranged" ? "missiles" : "magic", 0, delay);
    }

    /** Jad's wind-up shows the style; the prayer counts [JAD_PRAYER_TICKS] later, when the fire or the rock is on its way. */
    private jadAttack(mob: CaveMob, close: boolean) {
        const style = jadStyle(this.rng, close);
        mob.lastStyle = style;
        if (style === "melee") {
            mob.play("seq.lordmagmus_attack");
            this.melee(mob, "stab");
            return;
        }
        const max = KINDS.jad.maxHit[style] ?? 0;
        if (style === "magic") {
            mob.play("seq.lordmagmus_fire");
            const corner = mob.npc.tile;
            this.fx.spot("spotanim.tzhaar_fire_spit_launch", { x: corner.x + 2, z: corner.z + 2 }, JAD_MOUTH);
        } else mob.play("seq.lordmagmus_smash");
        this.fx.later(JAD_PRAYER_TICKS, () => {
            if (!mob.npc.alive) return;
            const distance = this.distanceTo(mob);
            const flight = style === "magic" ? jadFireTicks(distance) : JAD_ROCK_TICKS;
            const { start, end } = jadFireFlight(distance);
            const underATick = flight === 0 ? { delay: start, travel: end - start } : undefined;
            if (style === "magic")
                for (const spot of ["spotanim.tzhaar_fire_spit_travel", "spotanim.tzhaar_fire_spit_follow_travel", "spotanim.tzhaar_fire_spit_end_travel"] as const)
                    this.fx.projectile(mob.npc, this.bridge.sim, spot, Math.max(1, flight), underATick);
            else this.fx.spot("spotanim.tzhaar_rock_smash", this.bridge.sim);
            const weapon = fixedMax(style === "magic" ? this.weapons.magic : this.weapons.ranged, max);
            this.bridge.npcHit(mob, weapon, style === "magic" ? "magic" : "range", style === "magic" ? "magic" : "missiles", 0, flight);
        });
    }
}

/** The whole Fight Cave run: [startWave] to Jad in [rotation] (1-15, random from the seed by default). */
export class FightCavesRegion extends RoomRegion {
    controller: CavesController | null = null;

    constructor(
        loadouts: Loadout[] = [caveLoadouts[0]],
        readonly startWave = 1,
        private readonly fixedRotation?: number,
        seed?: number,
        /** Start at Jad below half health with his healers out (practice "Jad healers"). */
        readonly atHealers = false,
    ) {
        super(loadouts, "fightcaves", "TzHaar Fight Cave");
        if (seed !== undefined) this.seed = seed >>> 0;
    }

    /** The rotation asked for, or one picked by the seed (so New seed also rolls a new rotation). */
    get rotation(): number {
        return this.fixedRotation ?? 1 + new Rng(this.seed ^ 0x5eed).nextInt(ROTATIONS);
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new CavesController(this, player, this.seed, this.rotation, this.startWave, this.atHealers);
        this.addEntity(this.controller);
    }
}
