import { MagicWeapon, MeleeWeapon, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Loadout, UnitBonuses } from "osrs-sdk";
import { EGG_SEQS, KEPHRI_SCARAB_SEQS, KEPHRI_SEQS, SWARM_SEQS } from "../../assets";
import { SimNpc } from "../../core/actors";
import { Tile } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside, fixedMax, stepMob } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { BLAST_PENETRATION, GUARDIAN_SIZE, Guardian, KEPHRI_SIZE, KephriFight, PLAYER_START, SCARAB_SHOT } from "../rooms/kephri";
import { Invocations } from "../invocations";
import { ToaScaling } from "../scaling";
import { toaSettings } from "./ToaSettings";

export const kephriLoadout: Loadout = { ...olmLoadout, name: "Kephri / Max" };

const START_DELAY = 3;
const SOLDIER_MAX = 17;
const AGILE_MAX = 5;
const AGILE_REACH = 7;
const AGILE_FLIGHT = 2;

const NO_BONUSES: UnitBonuses = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};
/** Swarms and eggs: -100 defence in every style (Mod Ash), and any hit kills them anyway. */
const BRITTLE: UnitBonuses = {
    ...NO_BONUSES,
    defence: { stab: -100, slash: -100, crush: -100, magic: -100, range: -100 },
};
/** Wiki scarab stats; their Defence no longer scales with raid level (June 2025). */
const SCARAB_DEFENCE = { stab: 15, slash: 250, crush: 30, range: 350 };
const GUARDIAN_MAGIC_DEFENCE: Record<Guardian["kind"], number> = { spitting: 250, soldier: -15, arcane: 75 };
const GUARDIAN_NAMES: Record<Guardian["kind"], string> = { spitting: "Spitting Scarab", soldier: "Soldier Scarab", arcane: "Arcane Scarab" };

class KephriController extends MonsterRoomController {
    readonly fight: KephriFight;
    private readonly kephriMob: MonsterMob;
    private readonly dungMobs = new Map<number, UseMob>();
    private readonly soldierClaws: MeleeWeapon;
    private readonly agileShots: RangedWeapon;
    private restores = 0;

    constructor(
        region: RoomRegion,
        player: Player,
        seed: number,
        readonly scaling: ToaScaling,
        invocations: Invocations,
    ) {
        super(region, player, seed, "Kephri");
        const floor = (t: Tile) => !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new KephriFight(this.fx, scaling, (key) => invocations.has(key), floor, this.bridge.sim, {
            blast: (max) => this.bridge.npcHit(this.kephriMob, fixedMax(new MagicWeapon(), max), "magic", "magic", BLAST_PENETRATION, 1),
        });
        const fight = this.fight;
        this.soldierClaws = fixedMax(new MeleeWeapon(), scaling.maxHit(SOLDIER_MAX));
        this.agileShots = fixedMax(new RangedWeapon(), AGILE_MAX);
        this.kephriMob = new MonsterMob(region, toTrainer(fight.kephri.tile), fight.kephri, {
            name: "Kephri",
            height: 3.5,
            npc: "npc.toa_kephri_boss_shielded",
            seqs: KEPHRI_SEQS,
            size: KEPHRI_SIZE,
            stats: { attack: 1, strength: 1, defence: 80, range: 1, magic: scaling.attackLevel(125) },
            bonuses: {
                attack: { stab: 0, slash: 0, crush: 0, magic: 125, range: 0 },
                defence: { stab: 60, slash: 300, crush: 100, magic: 200, range: 300 },
                other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1.5, prayer: 0 },
            },
            attackSpeed: 6,
            reach: 30,
            idle: () => (fight.dead ? "seq.npc_kephri_dead" : fight.stunned ? "seq.npc_kephri_stunned_idle" : "seq.npc_kephri_idle"),
            walk: "seq.npc_kephri_walk01",
            death: "seq.npc_kephri_death",
            regenTicks: 1000,
            stationary: true,
            model: () => fight.form,
            targetable: () => fight.attackable,
            attack: () => false,
            hit: (rolled) => fight.hitKephri(rolled),
        });
        this.add(this.kephriMob);
        region.setBoss(this.kephriMob);
    }

    protected get cleared() {
        return this.fight.dead;
    }

    protected step() {
        if (this.ticks === START_DELAY) this.fight.start();
        this.fight.tick();
        this.kephriMob.stats.hitpoint = this.fight.hitpointsMax;
        if (this.fight.defenceRestores !== this.restores) {
            this.restores = this.fight.defenceRestores;
            this.kephriMob.currentStats.defence = this.kephriMob.stats.defence;
        }
        this.syncSwarms();
        this.syncEggs();
        this.syncAgile();
        this.syncGuardians();
        this.dropGone();
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add" && e.loc.type === "loc.kephri_dung") {
                const pile = new UseMob(this.region, toTrainer(e.loc.tile), {
                    name: "Dung",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.kephri_dung",
                    rotation: (-this.fx.random.nextInt(4) * Math.PI) / 2,
                    noOutline: true,
                });
                this.dungMobs.set(e.loc.id, pile);
                this.region.addMob(pile);
            } else if (e.kind === "loc-del") {
                const pile = this.dungMobs.get(e.loc.id);
                if (pile) this.region.removeMob(pile);
                this.dungMobs.delete(e.loc.id);
            }
        }
    }

    /** Takes off the board every mob the fight no longer has, unless a player's hit is killing it. */
    private dropGone() {
        const live = new Set<SimNpc>([
            this.fight.kephri,
            ...this.fight.swarms.map((s) => s.npc),
            ...this.fight.eggs.map((e) => e.npc),
            ...this.fight.agile.map((a) => a.npc),
            ...this.fight.guardians.map((g) => g.npc),
        ]);
        for (const [npc, mob] of [...this.mobs]) {
            if (live.has(npc)) continue;
            this.mobs.delete(npc);
            if (mob.dying < 0 && mob.currentStats.hitpoint > 0) this.region.removeMob(mob);
        }
    }

    /** Moves a mob the fight ran two tiles this tick as two drawn steps. */
    private runAlong(npc: SimNpc, path: Tile[]) {
        const mob = this.mobs.get(npc);
        if (!mob || path.length === 0) return;
        this.region.clearTileCollisionFlags(mob.location.x, mob.location.y, mob.size);
        for (const t of path) stepMob(mob, toTrainer(t));
        this.region.setTileCollisionFlags(mob.location.x, mob.location.y, mob.size);
    }

    private spec(name: string, npc: Gameval, seqs: readonly Gameval[], size: number, rest: Partial<MonsterSpec>): MonsterSpec {
        return {
            name,
            npc,
            seqs,
            size,
            stats: { attack: 1, strength: 1, defence: 0, range: 1, magic: 1 },
            bonuses: BRITTLE,
            attackSpeed: 6,
            reach: 1,
            idle: seqs[0],
            walk: seqs[0],
            death: seqs[seqs.length - 1],
            regenTicks: 1000,
            stationary: true,
            attack: () => false,
            ...rest,
        };
    }

    private syncSwarms() {
        for (const swarm of this.fight.swarms) {
            if (!this.mobs.has(swarm.npc)) {
                this.add(
                    new MonsterMob(
                        this.region,
                        toTrainer(swarm.npc.tile),
                        swarm.npc,
                        this.spec("Scarab Swarm", "npc.toa_kephri_shield_scarab", SWARM_SEQS, 1, {
                            stats: { attack: 1, strength: 1, defence: 30, range: 1, magic: 1 },
                            death: "seq.npc_swarm01_scarab01_death01",
                            targetable: () => this.fight.swarmTargetable(swarm),
                            noHealthBar: true,
                            hit: () => this.fight.hitSwarm(swarm.npc),
                        }),
                    ),
                );
                continue;
            }
            this.runAlong(swarm.npc, swarm.path);
        }
    }

    private syncEggs() {
        for (const egg of this.fight.eggs) {
            if (this.mobs.has(egg.npc)) continue;
            this.add(
                new MonsterMob(
                    this.region,
                    toTrainer(egg.npc.tile),
                    egg.npc,
                    this.spec("Egg", egg.npc.type as Gameval, EGG_SEQS, 1, {
                        noHealthBar: true,
                        hit: () => this.fight.hitEgg(egg.npc),
                    }),
                ),
            );
        }
    }

    private syncAgile() {
        for (const scarab of this.fight.agile) {
            if (!this.mobs.has(scarab.npc)) {
                this.add(
                    new MonsterMob(
                        this.region,
                        toTrainer(scarab.npc.tile),
                        scarab.npc,
                        this.spec("Agile Scarab", "npc.toa_kephri_scarab_rangekite", KEPHRI_SCARAB_SEQS, 1, {
                            stats: { attack: 60, strength: 20, defence: 5, range: 40, magic: 30 },
                            bonuses: { ...NO_BONUSES, attack: { ...NO_BONUSES.attack, range: 150, magic: 150 }, other: { ...NO_BONUSES.other, rangedStrength: 5 } },
                            attackSpeed: 4,
                            reach: AGILE_REACH,
                            idle: "seq.npc_scarab_flying_idle",
                            walk: "seq.npc_scarab_flying_idle",
                            death: "seq.npc_scarab_flying_death",
                            attack: (mob) => this.agileShot(mob),
                            hit: (rolled) => this.fight.hitAgile(scarab.npc, rolled),
                        }),
                    ),
                );
                continue;
            }
            this.runAlong(scarab.npc, scarab.path);
        }
    }

    private agileShot(mob: MonsterMob): boolean {
        mob.play("seq.npc_scarab_flying_attack");
        this.fx.projectile(mob.npc, this.bridge.sim, "spotanim.toa_scarab_ranged_projectile01", AGILE_FLIGHT, SCARAB_SHOT);
        this.bridge.npcHit(mob, this.agileShots, "range", "missiles", 0, AGILE_FLIGHT);
        this.bridge.apply(this.fx.drain());
        return true;
    }

    private syncGuardians() {
        for (const guardian of this.fight.guardians) {
            if (this.mobs.has(guardian.npc)) continue;
            const soldier = guardian.kind === "soldier";
            const flying = guardian.kind === "arcane";
            const mob = new MonsterMob(
                this.region,
                toTrainer(guardian.npc.tile),
                guardian.npc,
                this.spec(GUARDIAN_NAMES[guardian.kind], guardian.npc.type as Gameval, KEPHRI_SCARAB_SEQS, GUARDIAN_SIZE, {
                    stats: { attack: this.scaling.attackLevel(soldier ? 75 : 1), strength: 80, defence: 80, range: this.scaling.attackLevel(95), magic: this.scaling.attackLevel(100) },
                    bonuses: {
                        attack: { stab: 0, slash: soldier ? 100 : 0, crush: 0, magic: 250, range: 350 },
                        defence: { ...SCARAB_DEFENCE, magic: GUARDIAN_MAGIC_DEFENCE[guardian.kind] },
                        other: { meleeStrength: 55, rangedStrength: 0, magicDamage: 1.65, prayer: 0 },
                    },
                    attackSpeed: 7,
                    reach: 1,
                    idle: flying ? "seq.npc_scarab_flying_idle" : "seq.npc_scarab_idle",
                    walk: flying ? "seq.npc_scarab_flying_idle" : "seq.npc_scarab_walk",
                    death: flying ? "seq.npc_scarab_flying_death" : "seq.npc_scarab_death",
                    stationary: !soldier,
                    targetable: () => !guardian.relocating,
                    attack: (m) => soldier && this.soldierSwing(m),
                    hit: (rolled) => this.fight.hitGuardian(guardian.npc, rolled),
                }),
            );
            this.add(mob);
        }
    }

    private soldierSwing(mob: MonsterMob): boolean {
        if (!beside(mob, this.player)) return false;
        mob.play("seq.npc_scarab_attack");
        this.bridge.npcHit(mob, this.soldierClaws, "slash", "melee", 0, 1);
        return true;
    }
}

/** Kephri's lecture hall at the end of the Path of Scabaras (region 14164, plane 0). */
export class KephriRegion extends RoomRegion {
    controller: KephriController | null = null;

    constructor(
        loadouts: Loadout[] = [kephriLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "kephri", "Tombs of Amascut: Kephri");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        const { scaling, invocations } = this.settings;
        this.controller = new KephriController(this, player, this.seed, scaling, invocations);
        this.addEntity(this.controller);
        this.controller.fx.message(
            `Raid level ${scaling.raidLevel} (${scaling.mode}), path level ${scaling.pathLevel}: Kephri's shield has ${this.controller.fight.kephri.maxHp} hitpoints.`,
            "ff981f",
        );
    }
}
