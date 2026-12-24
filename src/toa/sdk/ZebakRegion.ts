import { MagicWeapon, MeleeWeapon, Player, RangedWeapon } from "osrs-sdk";
import type { Loadout, UnitBonuses } from "osrs-sdk";
import { BLOOD_CLOUD_SEQS, WATER_CROC_SEQS, WAVE_SEQS, ZEBAK_SEQS, ZEBAK_TAIL_SEQS, gv } from "../../assets";
import { SimNpc } from "../../core/actors";
import { Tile, tile } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { toSim, toTrainer } from "../../cox/sdk/coords";
import { Errands } from "../../cox/sdk/Errand";
import { MonsterMob, MonsterSpec, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { Invocations } from "../invocations";
import { ToaScaling } from "../scaling";
import { BloodCloud, Jug, PLAYER_START, POISON_LOCS, ROCK_STEPS, SWIM_TEXT, WATER_CROCS, Wave, ZEBAK_SIZE, ZebakFight } from "../rooms/zebak";
import { toaSettings } from "./ToaSettings";

export const zebakLoadout: Loadout = { ...olmLoadout, name: "Zebak / Max" };

const START_DELAY = 3;
const MELEE_PENETRATION = 0.5;
const CROC_MAX = 8;
const CROC_HUNT = 16;
/** Protect from Melee only partly blocks a bite (wiki); how much isn't documented. */
const CROC_PROTECTED = 0.5;
const SWIM_ANIM_TICKS = 2;
const STEP_WIDTH = 2;

const NO_BONUSES: UnitBonuses = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};

class ZebakController extends MonsterRoomController {
    readonly fight: ZebakFight;
    private readonly zebakMob: MonsterMob;
    private readonly errands: Errands;
    private readonly crocs: MonsterMob[] = [];
    private readonly locMobs = new Map<number, UseMob>();
    private wasRunning = true;
    private swimAnim = 0;

    constructor(
        region: RoomRegion,
        player: Player,
        seed: number,
        readonly scaling: ToaScaling,
        invocations: Invocations,
    ) {
        super(region, player, seed, "Zebak");
        this.errands = new Errands(region, player);
        const flags = (t: Tile) => region.mapFlags(t.x, 63 - t.z);
        const fight = (this.fight = new ZebakFight(this.fx, scaling, (key) => invocations.has(key), flags, this.bridge.sim, {
            melee: (max, delay) => this.bridge.npcHit(this.zebakMob, fixedMax(new MeleeWeapon(), max), "slash", "melee", MELEE_PENETRATION, delay),
            missile: (style, max) =>
                style === "magic"
                    ? this.bridge.npcHit(this.zebakMob, fixedMax(new MagicWeapon(), max), "magic", "magic", 0, 0)
                    : this.bridge.npcHit(this.zebakMob, fixedMax(new RangedWeapon(), max), "range", "missiles", 0, 0),
            knock: (seq) => {
                player.interruptCombat();
                this.errands.cancel();
                if (seq) player.playAnimation(gv(seq as Gameval));
            },
            swim: (on) => this.swim(on),
        }));
        this.zebakMob = new MonsterMob(region, toTrainer(fight.zebak.tile), fight.zebak, {
            ...this.spec("Zebak", "npc.toa_zebak", ZEBAK_SEQS, ZEBAK_SIZE),
            stats: { attack: scaling.attackLevel(250), strength: 140, defence: 70, range: 120, magic: 100 },
            bonuses: {
                attack: { stab: 160, slash: 160, crush: 160, magic: 215, range: 220 },
                defence: { stab: 160, slash: 160, crush: 260, magic: 200, range: 110 },
                other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
            },
            idle: "seq.npc_zebak01_idle",
            walk: "seq.npc_zebak01_idle",
            death: "seq.npc_zebak01_death",
            targetable: () => !fight.dead && fight.canAttack,
            noHealthBar: false,
            hit: (rolled) => fight.hitZebak(rolled),
        });
        this.add(this.zebakMob);
        region.setBoss(this.zebakMob);
        this.add(
            new MonsterMob(region, toTrainer(fight.tail.tile), fight.tail, {
                ...this.spec("Zebak's Tail", "npc.toa_zebak_tail", ZEBAK_TAIL_SEQS, ZEBAK_SIZE),
                idle: "seq.npc_zebak02_idle",
                walk: "seq.npc_zebak02_idle",
                death: "seq.npc_zebak02_death",
            }),
        );
        for (const at of WATER_CROCS) {
            const croc = new MonsterMob(region, toTrainer(at), new SimNpc("npc.toa_zebak_watercroc", at, 100), {
                ...this.spec("Crocodile", "npc.toa_zebak_watercroc", WATER_CROC_SEQS, 1),
                stats: { attack: scaling.attackLevel(250), strength: 70, defence: 1, range: 1, magic: 1 },
                attackSpeed: 2,
                stationary: false,
                attack: (mob) => {
                    if (!fight.crocodilesHunt) return false;
                    this.bridge.npcHit(mob, fixedMax(new MeleeWeapon(), CROC_MAX), "crush", "melee", CROC_PROTECTED);
                    return true;
                },
            });
            this.crocs.push(croc);
            this.add(croc);
        }
        ROCK_STEPS.forEach((steps, i) => {
            for (let dx = 0; dx < STEP_WIDTH; dx++) {
                const at = tile(steps.at.x + dx, steps.at.z);
                region.addMob(
                    new UseMob(region, toTrainer(at), {
                        name: "Rock steps",
                        size: 1,
                        option: () => "Climb-up",
                        use: () => this.act(at, () => fight.climb(i)),
                        model: () => null,
                        clickHeight: 0.5,
                        noOutline: true,
                    }),
                );
            }
        });
    }

    protected get cleared() {
        return this.fight.dead;
    }

    private spec(name: string, npc: Gameval, seqs: readonly Gameval[], size: number): MonsterSpec {
        return {
            name,
            npc,
            seqs,
            size,
            stats: { attack: 1, strength: 1, defence: 1, range: 1, magic: 1 },
            bonuses: NO_BONUSES,
            attackSpeed: 4,
            reach: 1,
            idle: seqs[0],
            walk: seqs[0],
            death: seqs[seqs.length - 1],
            regenTicks: 1000,
            stationary: true,
            targetable: false,
            noHealthBar: true,
            attack: () => false,
        };
    }

    private act(at: Tile, act: () => void) {
        this.errands.start({
            at: toTrainer(at),
            size: 1,
            act: () => {
                this.bridge.sim.tile = toSim(this.player.location);
                act();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    private swim(on: boolean) {
        const p = this.player;
        if (on) {
            this.wasRunning = p.running;
            p.running = false;
            p.interruptCombat();
            this.errands.cancel();
            this.swimAnim = 0;
            chat.push("You fall into the water! Swim to the rock steps and climb back up.", "ff3045");
        } else {
            p.running = this.wasRunning;
            p.playAnimation(gv("seq.human_swim_ready"));
        }
    }

    /** Only the water crocodiles move on their own, and only at a swimmer. */
    protected override awake(mob: MonsterMob): boolean {
        if (!this.crocs.includes(mob) || !this.fight.crocodilesHunt) return false;
        return this.distanceTo(mob) < CROC_HUNT;
    }

    protected step() {
        this.errands.tick();
        const p = this.player;
        this.bridge.sim.tile = toSim(p.location);
        if (this.ticks === START_DELAY) this.fight.start();
        if (this.fight.swimming) {
            p.running = false;
            if (p.aggro) {
                p.interruptCombat();
                chat.push(SWIM_TEXT);
            }
            if (--this.swimAnim <= 0) {
                p.playAnimation(gv("seq.human_swim"));
                this.swimAnim = SWIM_ANIM_TICKS;
            }
        }
        this.fight.tick();
        this.syncJugs();
        this.syncBoulders();
        this.syncWaves();
        this.syncClouds();
        this.dropGone();
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add") {
                const mob = new UseMob(this.region, toTrainer(e.loc.tile), {
                    name: (POISON_LOCS as readonly string[]).includes(e.loc.type) ? "Acid" : "Blood",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => e.loc.type as Gameval,
                    rotation: (this.fx.random.nextInt(4) * Math.PI) / 2,
                    noOutline: true,
                    passable: true,
                });
                this.locMobs.set(e.loc.id, mob);
                this.region.addMob(mob);
            } else if (e.kind === "loc-del") {
                const mob = this.locMobs.get(e.loc.id);
                if (mob) this.region.removeMob(mob);
                this.locMobs.delete(e.loc.id);
            }
        }
    }

    private dropGone() {
        const f = this.fight;
        const live = new Set<SimNpc>([
            f.zebak,
            f.tail,
            ...this.crocs.map((c) => c.npc),
            ...f.jugs.map((j) => j.npc),
            ...f.boulders,
            ...f.waves.map((w) => w.npc),
            ...f.clouds.map((c) => c.npc),
        ]);
        for (const [npc, mob] of [...this.mobs]) {
            if (live.has(npc)) continue;
            this.mobs.delete(npc);
            if (mob.dying < 0) this.region.removeMob(mob);
        }
    }

    private syncJugs() {
        for (const jug of this.fight.jugs) if (!this.mobs.has(jug.npc)) this.add(this.jugMob(jug));
    }

    private jugMob(jug: Jug): MonsterMob {
        const fight = this.fight;
        return new MonsterMob(this.region, toTrainer(jug.npc.tile), jug.npc, {
            ...this.spec("Jug", "npc.toa_zebak_jug", [], 1),
            idle: "seq.npc_zebak01_idle",
            walk: "seq.npc_zebak01_idle",
            death: "seq.npc_zebak01_idle",
            model: () => (fight.rolling(jug) ? "npc.toa_zebak_jug_rolling" : "npc.toa_zebak_jug"),
            targetable: () => !fight.swimming && !jug.shattering,
            options: () =>
                fight.swimming || fight.rolling(jug)
                    ? []
                    : [
                          { option: "Push", use: () => this.moveJug(jug, true) },
                          { option: "Pull", use: () => this.moveJug(jug, false) },
                      ],
            hit: () => {
                fight.hitJug(jug);
                return 0;
            },
        });
    }

    private moveJug(jug: Jug, push: boolean) {
        this.errands.start({
            at: toTrainer(jug.npc.tile),
            size: 1,
            act: () => {
                this.bridge.sim.tile = toSim(this.player.location);
                if (this.fight.moveJug(jug, push)) this.player.playAnimation(gv("seq.human_pickuptable"));
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    private syncBoulders() {
        for (const boulder of this.fight.boulders) {
            if (this.mobs.has(boulder)) continue;
            this.add(
                new MonsterMob(this.region, toTrainer(boulder.tile), boulder, {
                    ...this.spec("Boulder", "npc.toa_zebak_safespot", [], 1),
                    idle: "seq.npc_zebak01_idle",
                    walk: "seq.npc_zebak01_idle",
                    death: "seq.npc_zebak01_idle",
                    noHealthBar: () => boulder.hp >= boulder.maxHp,
                }),
            );
        }
    }

    private syncWaves() {
        for (const wave of this.fight.waves) if (!this.mobs.has(wave.npc)) this.add(this.waveMob(wave));
    }

    private waveMob(wave: Wave): MonsterMob {
        return new MonsterMob(this.region, toTrainer(wave.npc.tile), wave.npc, {
            ...this.spec("Wave", "npc.toa_zebak_wave", WAVE_SEQS, 1),
            idle: "seq.ds2_tidal_proj",
            walk: "seq.ds2_tidal_proj",
            death: "seq.ds2_tidal_despawn",
            model: () => (wave.bloody ? "npc.toa_zebak_wave_bloody" : "npc.toa_zebak_wave"),
        });
    }

    private syncClouds() {
        for (const cloud of this.fight.clouds) if (!this.mobs.has(cloud.npc)) this.add(this.cloudMob(cloud));
    }

    private cloudMob(cloud: BloodCloud): MonsterMob {
        return new MonsterMob(this.region, toTrainer(cloud.npc.tile), cloud.npc, {
            ...this.spec("Blood Cloud", cloud.npc.type as Gameval, BLOOD_CLOUD_SEQS, cloud.size),
            idle: "seq.tob_blood_spawn_idle",
            walk: "seq.tob_blood_spawn_walk",
            death: "seq.tob_blood_spawn_death",
            noHealthBar: false,
        });
    }
}

/** Zebak's lair at the end of the Path of Crondis (region 15700, plane 0). */
export class ZebakRegion extends RoomRegion {
    controller: ZebakController | null = null;

    constructor(
        loadouts: Loadout[] = [zebakLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "zebak", "Tombs of Amascut: Zebak");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        const { scaling, invocations } = this.settings;
        this.controller = new ZebakController(this, player, this.seed, scaling, invocations);
        this.addEntity(this.controller);
        this.controller.fx.message(`Raid level ${scaling.raidLevel} (${scaling.mode}), path level ${scaling.pathLevel}: Zebak has ${this.controller.fight.zebak.maxHp} hitpoints.`, "ff981f");
    }
}
