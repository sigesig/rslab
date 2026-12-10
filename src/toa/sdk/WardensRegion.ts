import { CardinalDirection, MagicWeapon, MeleeWeapon, Player, RangedWeapon } from "osrs-sdk";
import type { Loadout, UnitBonuses } from "osrs-sdk";
import { CORE_SEQS, OBELISK_SEQS, WARDEN_SEQS, gv } from "../../assets";
import { Tile } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { toSim, toTrainer } from "../../cox/sdk/coords";
import { Errands } from "../../cox/sdk/Errand";
import { MonsterMob, MonsterSpec, fixedMax, stepMob } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { snapshot } from "../../cox/sdk/RaidCarry";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { Invocations } from "../invocations";
import { ToaScaling } from "../scaling";
import { GOD, GODS, God, MESSAGES, OBELISK_SIZE, OBELISK_TILE, OSMUMTEN_TILE, Orb, PLAYER_START, PRAYER_PENETRATION, PYRAMID_SIZE, Pyramid, WARDEN_SIZE, WardensFight } from "../rooms/wardens";
import { toaSettings } from "./ToaSettings";

export const wardensLoadout: Loadout = { ...olmLoadout, name: "Wardens / Max" };

/** Where the player's state waits while the page moves on to phase three. */
export const WARDENS_CARRY_KEY = "toa-wardens-carry";
/** Which warden phase three restores, for a chained raid's next page. */
export const WARDENS_GOD_KEY = "toa-wardens-god";

const ENTOMB_LOOP_TICKS = 2;
const NEXT_PAGE_MS = 3000;
const facing = (ori: number) => (-ori * Math.PI) / 2;
const PLATFORM_ORI: Record<God, number> = { elidinis: 3, tumeken: 1 };
const PYRAMID_POSE: Record<Pyramid["stage"], number> = { appear: 1, load: 2, attack: 3, leave: 4 };

const NO_BONUSES: UnitBonuses = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};

class WardensController extends MonsterRoomController {
    readonly fight: WardensFight;
    private readonly errands: Errands;
    private readonly wardenMobs = {} as Record<God, MonsterMob>;
    private readonly orbMobs = new Map<Orb, UseMob>();
    private readonly pyramidMobs = new Map<Pyramid, UseMob>();
    private coreMob: MonsterMob | null = null;
    private entombAnim = 0;
    private osmumten: UseMob | null = null;

    constructor(
        region: RoomRegion,
        player: Player,
        seed: number,
        readonly scaling: ToaScaling,
        invocations: Invocations,
    ) {
        super(region, player, seed, "The Wardens (phases 1-2)");
        this.errands = new Errands(region, player);
        const fight = (this.fight = new WardensFight(this.fx, scaling, (key) => invocations.has(key), this.bridge.sim, {
            missile: (style, max) => {
                const from = this.wardenMobs[fight.active ?? "elidinis"];
                if (style === "magic") this.bridge.npcHit(from, fixedMax(new MagicWeapon(), max), "magic", "magic", PRAYER_PENETRATION, 0);
                else this.bridge.npcHit(from, fixedMax(new RangedWeapon(), max), "range", "missiles", PRAYER_PENETRATION, 0);
            },
            melee: (max, delay) => this.bridge.npcHit(this.wardenMobs[fight.active ?? "tumeken"], fixedMax(new MeleeWeapon(), max), "slash", "melee", 0, delay),
            finished: (restored) => this.toPhaseThree(restored),
        }));
        this.add(
            new MonsterMob(region, toTrainer(OBELISK_TILE), fight.obelisk, {
                ...this.spec("Obelisk", "npc.toa_wardens_p1_obelisk_npc", OBELISK_SEQS, OBELISK_SIZE),
                stats: { attack: 1, strength: 1, defence: 100, range: 100, magic: 100 },
                bonuses: { ...NO_BONUSES, defence: { stab: 70, slash: 70, crush: 70, magic: 50, range: 20 } },
                model: () => fight.obeliskForm as Gameval,
                idle: () => (fight.obeliskForm === "npc.toa_wardens_p2_obelisk_npc" ? "seq.fx_obelisk_wardens01_charge" : "seq.fx_obelisk_wardens_phase01_idle01"),
                targetable: () => fight.canHitObelisk,
                noHealthBar: () => fight.phase !== "one",
                hit: (rolled) => fight.hitObelisk(rolled),
            }),
        );
        for (const god of GODS) {
            const mob = new MonsterMob(region, toTrainer(GOD[god].tile), fight.wardens[god], {
                ...this.spec(GOD[god].name, GOD[god].forms.inactive as Gameval, WARDEN_SEQS, WARDEN_SIZE),
                stats: { attack: scaling.attackLevel(300), strength: 150, defence: 100, range: scaling.attackLevel(190), magic: scaling.attackLevel(190) },
                bonuses: {
                    attack: { stab: 0, slash: 0, crush: 0, magic: 225, range: 225 },
                    defence: { stab: 70, slash: 70, crush: 70, magic: -30, range: 70 },
                    other: { meleeStrength: 10, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                },
                reach: 1,
                model: () => fight.form[god] as Gameval,
                idle: () => this.wardenIdle(god),
                walk: "seq.npc_wardens_walk01",
                death: "seq.npc_wardens_death01",
                stationary: () => god === "elidinis" || !fight.ready,
                targetable: () => fight.active === god && fight.canHitWarden,
                meter: () => this.wardenMeter(god),
                overheads: () => (fight.active === god && fight.phase === "two" && fight.coreState === "shield" ? ["Protect from Melee", fight.vulnerable === "magic" ? "Protect from Range" : "Protect from Magic"] : []),
                hit: (rolled, style) => (fight.active === god ? fight.hitWarden(rolled, style) : 0),
            });
            mob.setRotationImmediate(god === "tumeken" ? Math.PI : 0);
            this.wardenMobs[god] = mob;
            this.add(mob);
            region.addMob(
                new UseMob(region, toTrainer(GOD[god].tile), {
                    name: "Platform",
                    size: WARDEN_SIZE,
                    option: () => null,
                    use: () => {},
                    model: () => (fight.platform(god) > 0 && fight.phase === "one" ? (`loc.toa_wardens_default_charging_platform_${fight.platform(god)}` as Gameval) : null),
                    rotation: facing(PLATFORM_ORI[god]),
                    noOutline: true,
                    passable: true,
                }),
            );
        }
        this.osmumten = new UseMob(region, toTrainer(OSMUMTEN_TILE), {
            name: "Osmumten",
            size: 1,
            option: () => (fight.phase === "waiting" ? "Begin" : null),
            use: () => this.begin(),
            model: () => "npc.toa_osmumten_wardens_vis",
            pose: () => 2,
            rotation: Math.PI,
        });
        region.addMob(this.osmumten);
        chat.push("Osmumten is ready. Select 'Begin' to start the challenge.", "ff981f");
    }

    protected get cleared() {
        return this.fight.phase === "done";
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

    private wardenIdle(god: God): Gameval {
        const form = this.fight.form[god];
        const forms = GOD[god].forms;
        if (form === forms.inactive || form === forms.active) return "seq.npc_wardens_dormant01";
        if (form === forms.exposed) return "seq.npc_wardens_kneeling01";
        if (form === forms.destroyed) return "seq.npc_wardens_idle02";
        return "seq.npc_wardens_idle01";
    }

    private wardenMeter(god: God): { now: number; max: number } | null {
        const f = this.fight;
        if (f.phase === "one") return { now: f.charge[god], max: 100 };
        if (f.active !== god || (f.phase !== "two" && f.phase !== "restoring")) return null;
        if (f.coreState === "shield" || f.coreState === "kneeling") return { now: f.shieldHp, max: f.shieldMax };
        return { now: f.wardens[god].hp, max: f.realMax };
    }

    private begin() {
        const at = toTrainer(OSMUMTEN_TILE);
        this.errands.start({
            at,
            size: 1,
            act: () => {
                this.fight.begin();
                const ghost = this.osmumten;
                if (ghost) {
                    ghost.playAnimation(4);
                    setTimeout(() => this.region.removeMob(ghost), 1200);
                    this.osmumten = null;
                }
                return 0;
            },
        });
    }

    /** Only Tumeken's Warden chases, and only once it fights. */
    protected override awake(mob: MonsterMob): boolean {
        const f = this.fight;
        return mob === this.wardenMobs.tumeken && f.active === "tumeken" && f.ready && f.coreState === "shield";
    }

    protected step() {
        this.errands.tick();
        const p = this.player;
        this.bridge.sim.tile = toSim(p.location);
        this.fight.tick();
        if (this.fight.entombed) {
            if (p.aggro) {
                p.interruptCombat();
                chat.push(MESSAGES.entombedAttack);
            }
            if (--this.entombAnim <= 0) {
                p.playAnimation(gv("seq.toa_wardens_entomb_loop"));
                this.entombAnim = ENTOMB_LOOP_TICKS;
            }
        } else if (this.entombAnim > 0) {
            this.entombAnim = 0;
            p.playAnimation(gv("seq.toa_wardens_entomb_end"));
        }
        this.syncOrbs();
        this.syncPyramids();
        this.syncCore();
        this.bridge.apply(this.fx.drain());
    }

    private syncOrbs() {
        const live = new Set(this.fight.orbs);
        for (const [orb, mob] of this.orbMobs) {
            if (live.has(orb)) continue;
            this.region.removeMob(mob);
            this.orbMobs.delete(orb);
        }
        for (const orb of this.fight.orbs) {
            const at = toTrainer(orb.npc.tile);
            const mob = this.orbMobs.get(orb);
            if (!mob) {
                const created = new UseMob(this.region, at, {
                    name: "Energy",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "npc.toa_wardens_energy",
                    pose: () => (orb.dying || orb.ending ? 3 : 2),
                    noOutline: true,
                    passable: true,
                });
                this.orbMobs.set(orb, created);
                this.region.addMob(created);
            } else if (mob.location.x !== at.x || mob.location.y !== at.y) stepMob(mob, at);
        }
    }

    private syncPyramids() {
        const live = new Set(this.fight.pyramids);
        for (const [p, mob] of this.pyramidMobs) {
            if (live.has(p)) continue;
            this.region.removeMob(mob);
            this.pyramidMobs.delete(p);
        }
        for (const p of this.fight.pyramids) {
            if (this.pyramidMobs.has(p)) continue;
            const info = GOD[p.god];
            const mob = new UseMob(this.region, toTrainer(p.tile), {
                name: "Pyramid",
                size: PYRAMID_SIZE,
                option: () => null,
                use: () => {},
                model: () => (p.loaded ? info.pyramidLoad : info.pyramid) as Gameval,
                pose: () => PYRAMID_POSE[p.stage],
                noOutline: true,
                passable: true,
            });
            this.pyramidMobs.set(p, mob);
            this.region.addMob(mob);
        }
    }

    private syncCore() {
        const core = this.fight.core;
        if (core && !this.coreMob) {
            this.coreMob = new MonsterMob(this.region, toTrainer(core.tile), core, {
                ...this.spec("Core", core.type as Gameval, CORE_SEQS, 1),
                targetable: () => this.fight.canHitCore,
                noHealthBar: true,
                weakTo: "melee",
                hit: (rolled) => this.fight.hitCore(rolled),
            });
            this.add(this.coreMob);
        } else if (!core && this.coreMob) {
            this.remove(this.coreMob.npc);
            this.coreMob = null;
        }
    }

    private toPhaseThree(restored: God) {
        sessionStorage.setItem(WARDENS_GOD_KEY, restored);
        if (new URLSearchParams(location.search).has("toa")) return;
        sessionStorage.setItem(WARDENS_CARRY_KEY, JSON.stringify(snapshot(this.player, this.ticks)));
        chat.push("The floor gives way beneath you...", "ff981f");
        setTimeout(() => {
            const url = new URL(location.href);
            url.searchParams.set("room", "wardensFinal");
            url.searchParams.set("god", restored);
            location.href = url.href;
        }, NEXT_PAGE_MS);
    }
}

/** The Wardens' first room (region 15184, plane 1): the obelisk, both wardens, phases one and two. */
export class WardensRegion extends RoomRegion {
    controller: WardensController | null = null;

    constructor(
        loadouts: Loadout[] = [wardensLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "wardens", "Tombs of Amascut: The Wardens");
    }

    override get initialFacing() {
        return CardinalDirection.SOUTH;
    }

    protected get start(): Tile {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        const { scaling, invocations } = this.settings;
        this.controller = new WardensController(this, player, this.seed, scaling, invocations);
        this.addEntity(this.controller);
        this.seeObelisk();
        const f = this.controller.fight;
        this.controller.fx.message(`Raid level ${scaling.raidLevel} (${scaling.mode}): obelisk ${f.obelisk.maxHp} hitpoints, warden shield ${f.scaling.hitpoints(140, false)}, core health ${f.realMax}.`, "ff981f");
    }

    /** The map's obelisk loc blocks sight over its own tiles, so nothing could target the obelisk npc standing on them. */
    private seeObelisk() {
        const grid = this as unknown as { mapLos: Uint8Array | null; tileCollisionFlagIndex(x: number, y: number): number };
        for (let x = OBELISK_TILE.x; x < OBELISK_TILE.x + OBELISK_SIZE; x++)
            for (let z = OBELISK_TILE.z; z < OBELISK_TILE.z + OBELISK_SIZE; z++) {
                const i = grid.tileCollisionFlagIndex(x, 63 - z);
                if (grid.mapLos && i >= 0) grid.mapLos[i] = 0;
            }
    }
}
