import { MagicWeapon, MeleeWeapon, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { AKKHA_GLOWS, AKKHA_PILLARS, AKKHA_SEQS } from "../../assets";
import { SimNpc } from "../../core/actors";
import { Tile } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, beside, fixedMax, stepMob } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import {
    AKKHA_BASE_HP,
    AKKHA_SIZE,
    AkkhaFight,
    LIGHT_TILES,
    MELEE_MAX,
    MELEE_PENETRATION,
    PLAYER_START,
    QUADRANTS,
    Quadrant,
    RANGED_MAGIC_MAX,
    RANGED_MAGIC_PENETRATION,
    WATCH_TILES,
    inChallenge,
} from "../rooms/akkha";
import { Invocations } from "../invocations";
import { ToaScaling } from "../scaling";
import { toaSettings } from "./ToaSettings";

export const akkhaLoadout: Loadout = { ...olmLoadout, name: "Akkha / Max" };

/** Akkha's projectiles: 6 (arrows) or 10 (spell) client cycles a tile, at least 30, rounded up to ticks. */
const flightTicks = (distance: number, perTile: number) => Math.ceil(Math.max(30, distance * perTile) / 30);
const RANGED_PER_TILE = 6;
const MAGIC_PER_TILE = 10;
const RANGED_REACH = 10;
/** The game's flight: let go 404 units up just in front of him, landing 138 up (AkkhaBoss projectile config). */
const FLIGHT = { start: 404, end: 138, forward: 0.25 } as const;
const START_DELAY = 3;
/** The glass's top in tiles: the model's own top is the tip of the pole above it, twice as high. */
const HOURGLASS_TOP = 3.6;

const PRAYERS = { melee: "Protect from Melee", ranged: "Protect from Range", magic: "Protect from Magic" } as const;

const STATS = { attack: 100, strength: 140, defence: 80, range: 100, magic: 100 };

class AkkhaController extends MonsterRoomController {
    readonly fight: AkkhaFight;
    private readonly akkhaMob: MonsterMob;
    private readonly shadowMobs = new Map<SimNpc, MonsterMob>();
    private readonly orbMobs = new Map<SimNpc, UseMob>();
    private readonly glows = new Map<number, UseMob>();
    private readonly melee: MeleeWeapon;
    private readonly arrows: RangedWeapon;
    private readonly spell: MagicWeapon;
    private shownHidden = false;
    private readonly keepBack: boolean;

    constructor(
        region: RoomRegion,
        player: Player,
        seed: number,
        readonly scaling: ToaScaling,
        invocations: Invocations,
    ) {
        super(region, player, seed, "Akkha");
        const open = (t: Tile) => inChallenge(t) && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new AkkhaFight(this.fx, scaling, (key) => invocations.has(key), open, this.bridge.sim);
        const fight = this.fight;
        this.keepBack = invocations.has("keep_back");
        this.melee = fixedMax(new MeleeWeapon(), scaling.maxHit(MELEE_MAX));
        this.arrows = fixedMax(new RangedWeapon(), scaling.maxHit(RANGED_MAGIC_MAX));
        this.spell = fixedMax(new MagicWeapon(), scaling.maxHit(RANGED_MAGIC_MAX));
        this.akkhaMob = new MonsterMob(region, toTrainer(fight.akkha.tile), fight.akkha, {
            name: "Akkha",
            npc: "npc.akkha_spawn",
            seqs: AKKHA_SEQS,
            size: AKKHA_SIZE,
            stats: {
                attack: scaling.attackLevel(STATS.attack),
                strength: STATS.strength,
                defence: STATS.defence,
                range: scaling.attackLevel(STATS.range),
                magic: scaling.attackLevel(STATS.magic),
            },
            bonuses: {
                attack: { stab: 115, slash: 115, crush: 115, magic: 115, range: 115 },
                defence: { stab: 60, slash: 120, crush: 120, magic: 10, range: 60 },
                other: { meleeStrength: 30, rangedStrength: 40, magicDamage: 1.4, prayer: 0 },
            },
            attackSpeed: 6,
            reach: () => (fight.style === "melee" ? 1 : RANGED_REACH),
            idle: "seq.npc_akkha_idle_spear",
            walk: "seq.npc_akkha_walk_02_spear",
            death: "seq.npc_akkha_death_spear",
            regenTicks: 100,
            stationary: () => fight.finalPhase !== "none",
            targetable: () => fight.attackable,
            overheads: () =>
                fight.praying === "final" ? [PRAYERS.ranged, PRAYERS.magic] : fight.finalPhase === "none" ? [PRAYERS[fight.praying]] : [],
            attack: (mob) => this.attack(mob),
            hitsUnder: true,
            hit: (rolled, style, by) => {
                if (fight.frozen && by === player) player.attackDelay += 1;
                return fight.hitAkkha(rolled, style);
            },
        });
        this.add(this.akkhaMob);
        region.setBoss(this.akkhaMob);
        for (const q of QUADRANTS) this.addPillar(q);
    }

    protected get cleared() {
        return this.fight.dead;
    }

    private addPillar(q: Quadrant) {
        const shadow = this.fight.shadows[QUADRANTS.indexOf(q)];
        const [base, dead, alive, full] = AKKHA_PILLARS[q];
        let seen = false;
        this.region.addMob(
            new UseMob(this.region, toTrainer(WATCH_TILES[q]), {
                name: "Hourglass",
                size: 2,
                option: () => null,
                use: () => {},
                model: () => {
                    if (shadow.npc) seen = true;
                    if (!seen || this.fight.finalPhase !== "none") return seen ? dead : base;
                    if (!shadow.alive) return dead;
                    return this.fight.slamFill >= 100 ? full : alive;
                },
                bar: () => (shadow.alive && this.fight.finalPhase === "none" ? { now: this.fight.slamFill, max: 100 } : null),
                barHeight: HOURGLASS_TOP,
                noOutline: true,
            }),
        );
    }

    protected step() {
        if (this.ticks === START_DELAY) this.fight.start();
        this.fight.tick();
        this.syncHidden();
        this.syncShadows();
        this.syncFakes();
        this.syncOrbs();
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add" && e.loc.type.startsWith("light:")) {
                const q = e.loc.type.slice("light:".length) as Quadrant;
                const glow = new UseMob(this.region, toTrainer(LIGHT_TILES[q]), {
                    name: "Symbol",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => AKKHA_GLOWS[q],
                    pose: () => 1,
                    noOutline: true,
                    passable: true,
                });
                this.glows.set(e.loc.id, glow);
                this.showNow(glow);
            } else if (e.kind === "loc-del") {
                const glow = this.glows.get(e.loc.id);
                if (glow) this.region.removeMob(glow);
                this.glows.delete(e.loc.id);
            }
        }
    }

    /**
     * Adds a light or orb so it draws from this tick on. The engine holds mobs added mid-tick until
     * the next one, which cut each two-tick memory light down to one tick on screen.
     */
    private showNow(mob: UseMob) {
        this.region.addMob(mob);
        const waiting = this.region.newMobs.indexOf(mob);
        if (waiting < 0) return;
        this.region.newMobs.splice(waiting, 1);
        this.region.mobs.unshift(mob);
    }

    /** Akkha leaves the arena while the memory lights play, and comes back at his spawn. */
    private syncHidden() {
        if (this.fight.hidden === this.shownHidden) return;
        this.shownHidden = this.fight.hidden;
        if (this.fight.hidden) {
            this.region.removeMob(this.akkhaMob);
            if (this.player.aggro === this.akkhaMob) this.player.setAggro(null as never);
        } else {
            this.akkhaMob.setLocation(toTrainer(this.fight.akkha.tile));
            this.region.addMob(this.akkhaMob);
        }
    }

    private syncShadows() {
        const live = new Set(this.fight.shadows.map((s) => s.npc).filter((n): n is SimNpc => n !== null));
        for (const [npc, mob] of this.shadowMobs) {
            if (live.has(npc)) continue;
            this.shadowMobs.delete(npc);
            this.mobs.delete(npc);
            if (npc.alive) this.region.removeMob(mob);
        }
        for (const shadow of this.fight.shadows) {
            const npc = shadow.npc;
            if (!npc || this.shadowMobs.has(npc) || !shadow.alive) continue;
            const mob = new MonsterMob(this.region, toTrainer(npc.tile), npc, {
                name: "Akkha's Shadow",
                npc: "npc.akkha_shadow",
                seqs: AKKHA_SEQS,
                size: AKKHA_SIZE,
                stats: { attack: 100, strength: 140, defence: 30, range: 100, magic: 100 },
                bonuses: {
                    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                    defence: { stab: 60, slash: 120, crush: 120, magic: 10, range: 60 },
                    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                },
                attackSpeed: 6,
                reach: 1,
                idle: "seq.npc_akkha_idle_spear",
                walk: "seq.npc_akkha_walk_02_spear",
                death: "seq.npc_akkha_death_spear",
                regenTicks: 1000,
                stationary: true,
                noHealthBar: () => shadow.immune,
                attack: () => false,
                hit: (rolled) => this.fight.hitShadow(npc, rolled),
            });
            this.shadowMobs.set(npc, mob);
            this.add(mob);
            mob.play("seq.npc_akkha_spawn_spear");
        }
    }

    private syncFakes() {
        for (const fake of this.fight.fakes) {
            if (this.mobs.has(fake) || !fake.alive) continue;
            this.add(
                new MonsterMob(this.region, toTrainer(fake.tile), fake, {
                    name: "Akkha's Shadow",
                    npc: "npc.akkha_shadow_enrage",
                    seqs: AKKHA_SEQS,
                    size: AKKHA_SIZE,
                    stats: { attack: 1, strength: 1, defence: 1, range: 1, magic: 1 },
                    bonuses: {
                        attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                        defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                        other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                    },
                    attackSpeed: 6,
                    reach: 1,
                    idle: "seq.npc_akkha_idle_spear",
                    walk: "seq.npc_akkha_walk_02_spear",
                    death: "seq.npc_akkha_death_spear",
                    regenTicks: 1000,
                    stationary: true,
                    targetable: false,
                    noHealthBar: true,
                    attack: () => false,
                }),
            );
        }
    }

    private syncOrbs() {
        const orbs = new Map<SimNpc, { model: Gameval; rotation?: number }>();
        for (const orb of this.fight.trailOrbs) orbs.set(orb.npc, { model: orb.npc.type as Gameval });
        for (const orb of this.fight.unstableOrbs) orbs.set(orb.npc, { model: "npc.akkha_enrage_orb", rotation: Math.atan2(orb.dz, orb.dx) });
        for (const [npc, mob] of this.orbMobs) {
            if (orbs.has(npc)) continue;
            this.region.removeMob(mob);
            this.orbMobs.delete(npc);
        }
        for (const [npc, { model, rotation }] of orbs) {
            const mob = this.orbMobs.get(npc);
            const at = toTrainer(npc.tile);
            if (!mob) {
                const added = new UseMob(this.region, at, {
                    name: "Orb",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => model,
                    pose: () => 2,
                    rotation,
                    noOutline: true,
                    passable: true,
                });
                this.orbMobs.set(npc, added);
                this.showNow(added);
            } else if (mob.location.x !== at.x || mob.location.y !== at.y) stepMob(mob, at);
        }
    }

    private attack(mob: MonsterMob): boolean {
        const plan = this.fight.nextAttack();
        if (plan === null) return false;
        if (plan === "special") {
            this.bridge.apply(this.fx.drain());
            return true;
        }
        const sim = this.bridge.sim;
        if (plan === "melee" || mob.covers(this.player)) {
            if (!beside(mob, this.player) && !mob.covers(this.player)) return false;
            mob.play("seq.npc_akkha_attack_melee_spear");
            this.bridge.npcHit(mob, this.melee, "slash", "melee", MELEE_PENETRATION);
            return true;
        }
        if (this.keepBack && beside(mob, this.player))
            this.bridge.npcHit(mob, this.melee, "slash", "melee", MELEE_PENETRATION);
        const magic = plan === "magic";
        const delay = flightTicks(this.distanceTo(mob), magic ? MAGIC_PER_TILE : RANGED_PER_TILE);
        mob.play(magic ? "seq.npc_akkha_attack_magic_spear" : "seq.npc_akkha_attack_ranged_spear");
        this.fx.projectile(mob.npc, sim, magic ? "spotanim.akkha_magic_travel" : "spotanim.akkha_ranged_travel", delay, FLIGHT);
        if (magic) this.fx.later(delay, () => this.fx.spot("spotanim.akkha_magic_impact", sim));
        if (magic) this.bridge.npcHit(mob, this.spell, "magic", "magic", RANGED_MAGIC_PENETRATION, delay);
        else this.bridge.npcHit(mob, this.arrows, "range", "missiles", RANGED_MAGIC_PENETRATION, delay);
        this.bridge.apply(this.fx.drain());
        return true;
    }
}

/** Akkha's arena at the end of the Path of Het (region 14676, plane 1). */
export class AkkhaRegion extends RoomRegion {
    controller: AkkhaController | null = null;

    constructor(
        loadouts: Loadout[] = [akkhaLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "akkha", "Tombs of Amascut: Akkha");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        const { scaling, invocations } = this.settings;
        this.controller = new AkkhaController(this, player, this.seed, scaling, invocations);
        this.addEntity(this.controller);
        const hp = scaling.hitpoints(AKKHA_BASE_HP);
        this.controller.fx.message(
            `Raid level ${scaling.raidLevel} (${scaling.mode}), path level ${scaling.pathLevel}: Akkha has ${hp} hitpoints.`,
            "ff981f",
        );
    }
}
