import { MeleeWeapon, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Unit } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Tile, tile } from "../../core/tile";
import { faceUnit } from "../../site/faceBoss";
import { locFacing, toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, fixedHit, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController, thrownDelay } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { showNow } from "../../cox/sdk/showNow";
import { UseMob } from "../../cox/sdk/UseMob";
import { Errands } from "../../cox/sdk/Errand";
import { PropMob } from "../../boss-kit/PropMob";
import { DAWN_SEQS, DUSK_SEQS, ENRAGED_SEQS } from "./assets";
import {
    BELL_TILE,
    DAWN_MELEE_MAX,
    DAWN_PLINTH,
    DAWN_RANGED_MAX,
    DAWN_RANGED_PRAYED,
    DUSK_MELEE_MAX,
    DUSK_PLINTH,
    ENRAGED_MELEE_MAX,
    ENRAGED_RANGED_BASE,
    ENRAGED_SIZE,
    GuardiansFight,
    MELEE_PRAYED,
    ORB_PRAYED,
    ORB_SHARE,
    PLAYER_START,
    SIZE,
    edgeDistance,
} from "./fight";

/** Infobox (Dusk first form, Dusk second form, Dawn): every attack and defence bonus is 0 but Dawn's +80 magic defence. */
const ZERO = { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 };
const BONUSES = { attack: ZERO, defence: ZERO, other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 } };
const DAWN_BONUSES = { ...BONUSES, defence: { ...ZERO, magic: 80 } };
const DUSK_STATS = { attack: 200, strength: 140, defence: 100, range: 140, magic: 140 };
const ENRAGED_STATS = { attack: 300, strength: 250, defence: 150, range: 250, magic: 250 };
const DAWN_STATS = { attack: 140, strength: 140, defence: 100, range: 140, magic: 100 };

/** Dawn's two orbs: thrown from high on her body, landing on your chest (guess: no capture exists). */
const DAWN_ORB = { start: 240, end: 40, delay: 30, angle: 16 };
const ENRAGED_ORB = { start: 260, end: 40, delay: 30, angle: 12 };

const HALBERD = /halberd/i;

/** What the player looks at before the bell is rung: the roof, south of the bell (as you walk in to ring it). */
const ARENA_MIDDLE = { location: toTrainer(tile(31, 32)), size: 2 } as unknown as Unit;

/**
 * The map's own multilocs, as the cache places them: guardian_dusk_statue (21,29) orientation 3, guardian_dawn_statue
 * (41,29) orientation 1, slayer_roof_bell (31,39) orientation 3, all 4x4. Their visible forms are drawn here
 * (the map leaves multilocs out) so the statues can go when they wake.
 */
const DUSK_STATUE_ORI = 3;
const DAWN_STATUE_ORI = 1;
const BELL_ORI = 3;
const BELL_SIZE = 4;

type Which = "dusk" | "dawn";

class GuardianMob extends MonsterMob {
    constructor(
        region: Region,
        npc: SimNpc,
        readonly which: Which,
        readonly fight: GuardiansFight,
        spec: MonsterSpec,
    ) {
        super(region, toTrainer(npc.tile), npc, spec);
    }

    override canMove() {
        if (!super.canMove()) return false;
        return this.which === "dusk" ? this.fight.duskMoves() : false;
    }
}

/** A wall of the prison: the flames stand where the player can't walk until it ends. */
class FlameMob extends UseMob {
    override get blocksPlayers() {
        return true;
    }
}

export class GuardiansController extends MonsterRoomController {
    readonly fight: GuardiansFight;
    private readonly duskMelee = fixedMax(new MeleeWeapon(), DUSK_MELEE_MAX);
    private readonly dawnMelee = fixedMax(new MeleeWeapon(), DAWN_MELEE_MAX);
    private readonly dawnRanged = fixedMax(new RangedWeapon(), DAWN_RANGED_MAX);
    private readonly enragedMelee = fixedMax(new MeleeWeapon(), ENRAGED_MELEE_MAX);
    /** Mod Ash's orbs: the first lands 60% of his max outright, the second rolls under a roll. */
    private readonly firstOrb = fixedHit(new RangedWeapon(), Math.floor(ENRAGED_RANGED_BASE * ORB_SHARE));
    private readonly secondOrb = new RangedWeapon();
    private dusk: GuardianMob | null = null;
    private enraged: GuardianMob | null = null;
    private dawn: GuardianMob | null = null;
    private bell: UseMob;
    private statues: UseMob[] = [];
    private corpse: PropMob | null = null;
    private readonly spheres = new Map<number, UseMob>();
    private flames: FlameMob[] = [];
    private readonly errands: Errands;
    private bellSwingUntil = -1;
    /** Ticks of the blinding flash left, for the page overlay. */
    blindUntil = -1;
    startedAt = -1;
    killSeconds: number | null = null;
    prayed = 0;
    attacks = 0;

    constructor(
        region: GuardiansRegion,
        player: Player,
        seed: number,
        readonly opening: string,
        readonly smasher: boolean,
    ) {
        super(region, player, seed, "Grotesque Guardians");
        this.errands = new Errands(region, player);
        const walkable = (t: Tile) => t.x >= 0 && t.z >= 0 && t.x < 64 && t.z < 64 && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new GuardiansFight(
            this.fx,
            this.bridge.sim,
            {
                walkable,
                stun: (ticks) => {
                    player.stunned = Math.max(player.stunned, ticks);
                    player.freeze(ticks);
                    player.interruptCombat();
                },
                blind: (ticks) => {
                    this.blindUntil = this.ticks + ticks;
                },
            },
            smasher,
        );
        const second = this.secondOrb as unknown as { _calculateHitDamage: () => number; lastHitHit: boolean };
        second._calculateHitDamage = () => {
            second.lastHitHit = true;
            const first = this.fx.random.nextInt(Math.floor(ENRAGED_RANGED_BASE * ORB_SHARE) + 1);
            return this.fx.random.nextInt(first + 1);
        };
        this.bell = new UseMob(region, toTrainer(BELL_TILE), {
            name: "The Cloister Bell",
            size: BELL_SIZE,
            option: () => "Ring",
            use: () => this.walkToBell(),
            options: () => [
                { option: "Ring", use: () => this.walkToBell() },
                { option: "Quick-start", use: () => this.walkToBell() },
            ],
            model: () => "loc.slayer_roof_bell_quickstart",
            pose: () => (this.ticks < this.bellSwingUntil ? 1 : 0),
            rotation: locFacing(BELL_ORI),
        });
        region.addMob(this.bell);
    }

    get fightTicks() {
        return this.ticks;
    }

    get skipped() {
        return this.opening !== "" && this.opening !== "start";
    }

    protected get cleared() {
        return this.fight.dead && this.ticks > this.fight.killedAt + 4;
    }

    protected override get won() {
        return this.fight.dead;
    }

    protected override awake(mob: MonsterMob) {
        return !this.fight.dead && mob.npc.alive && ["dawn", "dusk", "spheres", "enraged"].includes(this.fight.phase);
    }

    private walkToBell() {
        this.errands.start({
            at: toTrainer(BELL_TILE),
            size: BELL_SIZE,
            act: () => {
                this.ring();
                return 0;
            },
        });
    }

    private ring() {
        if (!this.fight.ring()) return;
        this.bellSwingUntil = this.ticks + Math.ceil(279 / 30);
        for (const statue of this.statues) this.region.removeMob(statue);
        this.statues = [];
        this.syncMobs();
    }

    protected step() {
        const fight = this.fight;
        if (this.ticks === 2 && fight.phase === "asleep" && !this.skipped) this.placeStatues();
        if (this.ticks === 2) {
            const start = toTrainer(PLAYER_START);
            const boss = this.skipped ? this.mobOf("dusk") : ARENA_MIDDLE;
            if (boss && this.player.location.x === start.x && this.player.location.y === start.y && !this.player.aggro) faceUnit(this.player, boss);
        }
        if (this.ticks === 1 && this.skipped) {
            if (this.opening === "dawn") this.ring();
            else {
                fight.skipTo(this.opening as "dusk" | "lightning" | "enraged");
                this.startedAt = this.ticks;
            }
        }
        this.errands.tick();
        const attacks = fight.tick();
        fight.moves.length = 0;
        this.syncMobs();
        for (const attack of attacks) this.run(attack);
        for (const { npc, amount } of fight.npcHeals.splice(0)) if (amount > 0) this.mobs.get(npc)?.splat(-amount);
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add") this.addSphere(e.loc.id, e.loc.tile, e.loc.type);
            else if (e.kind === "loc-del") {
                const mob = this.spheres.get(e.loc.id);
                if (mob) this.region.removeMob(mob);
                this.spheres.delete(e.loc.id);
            }
        }
        this.syncFlames();
        if (fight.phase === "dawn" && this.startedAt < 0) this.startedAt = this.ticks;
        if (fight.dead && this.killSeconds === null) {
            this.killSeconds = (this.ticks - Math.max(0, this.startedAt)) * 0.6;
            this.fx.message(`Kill time: ${formatSeconds(this.killSeconds)}.`, "00ff00");
            this.bridge.apply(this.fx.drain());
        }
    }

    private placeStatues() {
        const statue = (name: string, at: Tile, model: "loc.guardian_dusk_statue_visible" | "loc.guardian_dawn_statue_visible", ori: number) =>
            new UseMob(this.region, toTrainer(at), {
                name,
                size: SIZE,
                option: () => null,
                use: () => {},
                model: () => model,
                rotation: locFacing(ori),
                noOutline: true,
            });
        this.statues = [statue("Dusk", DUSK_PLINTH, "loc.guardian_dusk_statue_visible", DUSK_STATUE_ORI), statue("Dawn", DAWN_PLINTH, "loc.guardian_dawn_statue_visible", DAWN_STATUE_ORI)];
        for (const s of this.statues) this.region.addMob(s);
    }

    /** Keeps one engine mob per guardian form the fight has out, swapping Dusk's body when he rises. */
    private syncMobs() {
        const fight = this.fight;
        const out = fight.phase !== "asleep";
        if (out && !fight.dead && fight.phase !== "enraged" && !this.dusk) {
            this.dusk = this.add(this.makeDusk());
            showNow(this.region, this.dusk);
            if (fight.phase === "waking") this.dusk.play("seq.gg_dusk_spawn");
        }
        if ((fight.phase === "enraged" || fight.phase === "dead") && !this.enraged) {
            if (this.dusk) {
                this.remove(fight.dusk);
                this.dusk = null;
            }
            this.enraged = this.add(this.makeEnraged());
            showNow(this.region, this.enraged);
            this.enraged.play("seq.gg_dusk_enrage_spawn");
        }
        const dawnOut = out && (fight.phase === "waking" || fight.dawnHere) && fight.dawn.hp > 0;
        if (dawnOut && !this.dawn) {
            this.dawn = this.add(this.makeDawn());
            showNow(this.region, this.dawn);
            if (fight.phase === "waking") this.dawn.play("seq.gg_dawn_spawn");
        } else if (!dawnOut && this.dawn && (fight.dawn.hp <= 0 || fight.phase === "dusk")) {
            this.remove(fight.dawn);
            this.dawn = null;
        }
        if (fight.dead && this.enraged && !this.corpse && this.ticks > fight.killedAt + 3) {
            this.corpse = new PropMob(this.region, { ...this.enraged.location }, { name: "Dusk", npc: "npc.gargboss_dusk_death", seqs: [], size: ENRAGED_SIZE });
            this.remove(fight.dusk);
            this.enraged = null;
            this.region.addMob(this.corpse);
            showNow(this.region, this.corpse);
        }
    }

    private makeDusk(): GuardianMob {
        const fight = this.fight;
        const guarded = () => fight.phase !== "dusk";
        return new GuardianMob(this.region, fight.dusk, "dusk", fight, {
            name: "Dusk",
            npc: "npc.gargboss_dusk_phase1_defensive",
            model: () => (guarded() ? "npc.gargboss_dusk_phase1_defensive" : "npc.gargboss_dusk_phase2_attacking"),
            seqs: DUSK_SEQS,
            size: SIZE,
            stats: DUSK_STATS,
            bonuses: BONUSES,
            attackSpeed: 6,
            reach: 1,
            idle: () => (guarded() ? "seq.gg_dusk_idle_defensive" : "seq.gg_dusk_idle"),
            walk: () => (guarded() ? "seq.gg_dusk_walk_defensive" : "seq.gg_dusk_walk"),
            death: "seq.gg_dusk_defend",
            regenTicks: 1_000_000,
            attack: () => false,
            targetable: () => ["dawn", "dusk", "spheres"].includes(fight.phase),
            hit: (rolled, style) => fight.hit("dusk", rolled, style, false),
        });
    }

    private makeEnraged(): GuardianMob {
        const fight = this.fight;
        return new GuardianMob(this.region, fight.dusk, "dusk", fight, {
            name: "Dusk",
            npc: "npc.gargboss_dusk_phase4",
            seqs: ENRAGED_SEQS,
            size: ENRAGED_SIZE,
            stats: ENRAGED_STATS,
            bonuses: BONUSES,
            attackSpeed: 6,
            reach: () => (fight.enragedStyle === "ranged" ? 10 : 1),
            idle: "seq.gg_dusk_enrage_idle",
            walk: "seq.gg_dusk_enrage_walk",
            death: "seq.gg_dusk_death_smash",
            regenTicks: 1_000_000,
            attack: () => false,
            targetable: () => fight.phase === "enraged",
            hit: (rolled, style) => fight.hit("dusk", rolled, style, false),
        });
    }

    private makeDawn(): GuardianMob {
        const fight = this.fight;
        const player = this.player;
        const mob = new GuardianMob(this.region, fight.dawn, "dawn", fight, {
            name: "Dawn",
            npc: "npc.gargboss_dawn_phase1",
            seqs: DAWN_SEQS,
            size: SIZE,
            stats: DAWN_STATS,
            bonuses: DAWN_BONUSES,
            attackSpeed: 6,
            reach: 10,
            idle: "seq.gg_dawn_fly",
            walk: "seq.gg_dawn_fly",
            death: "seq.gg_dawn_death_smash",
            regenTicks: 1_000_000,
            attack: () => false,
            targetable: () => fight.dawnHere && ["dawn", "spheres"].includes(fight.phase),
            hit: (rolled, style) => fight.hit("dawn", rolled, style, HALBERD.test(String(player.equipment.weapon?.itemName ?? ""))),
            options: () => (!this.smasher && fight.phase === "spheres" && fight.dawn.hp < 10 ? [{ option: "Smash", use: () => fight.smash("dawn") }] : []),
        });
        return mob;
    }

    private addSphere(id: number, at: Tile, type: string) {
        const sphere = new UseMob(this.region, toTrainer(at), {
            name: "Energy Sphere",
            size: 1,
            option: () => "Absorb",
            use: () => {
                const loc = toTrainer(at);
                this.player.moveTo(loc.x, loc.y);
            },
            model: () => type as "loc.gargboss_healsphere_small",
            passable: true,
            noOutline: true,
        });
        this.spheres.set(id, sphere);
        this.region.addMob(sphere);
        showNow(this.region, sphere);
    }

    private syncFlames() {
        const prison = this.fight.prison;
        const want = prison && this.fight.ticks < prison.over ? prison.flames : [];
        if (want.length === this.flames.length) return;
        for (const f of this.flames) this.region.removeMob(f);
        this.flames = want.map((t) => {
            const flame = new FlameMob(this.region, toTrainer(t), {
                name: "Flames",
                size: 1,
                option: () => null,
                use: () => {},
                model: () => null,
                noOutline: true,
            });
            flame.currentStats.hitpoint = 1;
            flame.stats.hitpoint = 1;
            this.region.addMob(flame);
            return flame;
        });
    }

    private mobOf(which: Which): GuardianMob | null {
        return which === "dawn" ? this.dawn : this.enraged ?? this.dusk;
    }

    private run(attack: ReturnType<GuardiansFight["tick"]>[number]) {
        const bridge = this.bridge;
        switch (attack.kind) {
            case "dusk-melee": {
                const mob = this.mobOf("dusk");
                if (mob) {
                    bridge.npcHit(mob, this.duskMelee, "slash", "melee", MELEE_PRAYED, 0);
                    this.count("melee");
                }
                break;
            }
            case "dawn-melee": {
                if (this.dawn) {
                    bridge.npcHit(this.dawn, this.dawnMelee, "slash", "melee", MELEE_PRAYED, 0);
                    this.count("melee");
                }
                break;
            }
            case "dawn-ranged": {
                const mob = this.dawn;
                if (!mob) break;
                const delay = thrownDelay(this.distanceTo(mob));
                for (let orb = 0; orb < 2; orb++) {
                    this.fx.projectile(this.fight.dawn, this.bridge.sim, "spotanim.gargboss_standard_ranged_projectile", delay, { ...DAWN_ORB, delay: DAWN_ORB.delay + orb * 8 });
                    bridge.npcHit(mob, this.dawnRanged, "range", "missiles", DAWN_RANGED_PRAYED, delay);
                }
                this.count("ranged");
                break;
            }
            case "enraged-melee": {
                const mob = this.mobOf("dusk");
                if (mob) bridge.npcHit(mob, this.enragedMelee, "slash", "melee", MELEE_PRAYED, 0);
                this.count("melee");
                break;
            }
            case "enraged-ranged": {
                const mob = this.mobOf("dusk");
                if (!mob) break;
                const delay = thrownDelay(this.distanceTo(mob));
                this.fx.projectile(this.fight.dusk, this.bridge.sim, "spotanim.gargboss_standard_ranged_projectile", delay, ENRAGED_ORB);
                this.fx.projectile(this.fight.dusk, this.bridge.sim, "spotanim.gargboss_standard_ranged_projectile", delay, { ...ENRAGED_ORB, delay: ENRAGED_ORB.delay + 8 });
                bridge.npcHit(mob, this.firstOrb, "range", "missiles", ORB_PRAYED, delay);
                bridge.npcHit(mob, this.secondOrb, "range", "missiles", ORB_PRAYED, delay);
                this.count("ranged");
                break;
            }
        }
    }

    /** Prayer score: whether the attack just thrown met the right overhead. */
    private count(kind: "melee" | "ranged") {
        this.attacks++;
        const on = this.bridge.sim.overhead;
        if ((kind === "melee" && on === "melee") || (kind === "ranged" && on === "missiles")) this.prayed++;
    }

    /** Where Dusk stands for the page (the live card's pray hint). */
    duskDistance(): number {
        const mob = this.mobOf("dusk");
        if (!mob) return 99;
        return edgeDistance(this.fight.dusk.tile, mob.size, this.bridge.sim.tile);
    }
}

export function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

/** The Slayer Tower roof: you stand by the Cloister Bell; ring it and the two statues wake. */
export class GuardiansRegion extends RoomRegion {
    controller: GuardiansController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly opening = "",
        readonly smasher = true,
    ) {
        super(loadouts, "grotesqueGuardians", "Grotesque Guardians");
    }

    protected get start(): Tile {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new GuardiansController(this, player, this.seed, this.opening, this.smasher);
        this.addEntity(this.controller);
    }
}
