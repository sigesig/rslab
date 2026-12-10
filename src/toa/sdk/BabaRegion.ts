import { MeleeWeapon, Player, Region } from "osrs-sdk";
import type { Loadout, UnitBonuses } from "osrs-sdk";
import { BABA_BABOON_SEQS, BABA_SEQS, BOULDER_SEQS, gv } from "../../assets";
import { SimNpc } from "../../core/actors";
import { Tile } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { toSim, toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { BABA_SIZE, BabaFight, LANE_SIZE, PLAYER_START, RUBBLE_SIZE } from "../rooms/baba";
import { Invocations } from "../invocations";
import { ToaScaling } from "../scaling";
import { toaSettings } from "./ToaSettings";

export const babaLoadout: Loadout = { ...olmLoadout, name: "Ba-Ba / Max" };

const START_DELAY = 3;
const THROW_REACH = 30;
const BABOON_REACH = 7;

const NO_BONUSES: UnitBonuses = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};

const facing = (ori: number) => (-ori * Math.PI) / 2;

class BabaController extends MonsterRoomController {
    readonly fight: BabaFight;
    private readonly babaMob: MonsterMob;
    private readonly rubbleMobs = new Map<SimNpc, UseMob>();
    private readonly peelMobs = new Map<number, UseMob>();

    constructor(
        region: RoomRegion,
        player: Player,
        seed: number,
        readonly scaling: ToaScaling,
        invocations: Invocations,
    ) {
        super(region, player, seed, "Ba-Ba");
        const floor = (t: Tile) => !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new BabaFight(this.fx, scaling, (key) => invocations.has(key), floor, this.bridge.sim, {
            melee: (max) => this.bridge.npcHit(this.babaMob, fixedMax(new MeleeWeapon(), max), "crush", "melee", 0, 1),
            knock: (seq) => {
                player.interruptCombat();
                player.playAnimation(gv(seq as Gameval));
            },
        });
        const fight = this.fight;
        this.babaMob = new MonsterMob(region, toTrainer(fight.baba.tile), fight.baba, {
            name: "Ba-Ba",
            npc: "npc.toa_baba",
            seqs: BABA_SEQS,
            size: BABA_SIZE,
            stats: { attack: scaling.attackLevel(150), strength: 160, defence: 80, range: 1, magic: 100 },
            bonuses: {
                attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                defence: { stab: 80, slash: 160, crush: 240, magic: 280, range: 200 },
                other: { meleeStrength: 26, rangedStrength: 0, magicDamage: 1, prayer: 0 },
            },
            attackSpeed: 1,
            reach: () => (fight.throwDue ? THROW_REACH : 1),
            idle: () => (fight.form === "npc.toa_baba_digging" ? "seq.npc_mandrill_attack_special_idle01" : "seq.npc_mandrill_idle"),
            walk: "seq.npc_mandrill_walk01",
            death: "seq.npc_mandrill_despawn01",
            regenTicks: 1000,
            stationary: () => !fight.canMove,
            model: () => fight.form,
            attack: (mob) => this.drained(fight.attackTurn(beside(mob, this.player)) !== null),
            hit: (rolled, style, by) => fight.hitBaba(rolled, style, toSim(by.location)),
        });
        this.add(this.babaMob);
        region.setBoss(this.babaMob);
        fight.sarcophagi.forEach((sarc) =>
            region.addMob(
                new UseMob(region, toTrainer(sarc.tile), {
                    name: "Sarcophagus",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => (sarc.openedAt >= 0 ? "loc.toa_baba_coffin_open" : "loc.toa_baba_coffin_closed"),
                    rotation: facing(sarc.south ? 3 : 1),
                    noOutline: true,
                    bar: () => (sarc.openedAt < 0 && sarc.npc.hp < sarc.npc.maxHp ? { now: sarc.npc.hp, max: sarc.npc.maxHp } : null),
                }),
            ),
        );
    }

    /** An attack's throw starts drawing on the tick it is thrown, so it lands with its hit. */
    private drained(attacked: boolean): boolean {
        if (attacked) this.bridge.apply(this.fx.drain());
        return attacked;
    }

    protected get cleared() {
        return this.fight.dead;
    }

    protected step() {
        if (this.ticks === START_DELAY) this.fight.start();
        this.fight.tick();
        if (this.fight.started && !this.fight.dead && !this.babaMob.aggro) this.babaMob.aggro = this.player;
        this.syncBaboons();
        this.syncBoulders();
        this.syncRubble();
        this.dropGone();
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add" && e.loc.type === "loc.toa_baba_banana_peel") {
                const peel = new UseMob(this.region, toTrainer(e.loc.tile), {
                    name: "Banana peel",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.toa_baba_banana_peel",
                    noOutline: true,
                    passable: true,
                });
                this.peelMobs.set(e.loc.id, peel);
                this.region.addMob(peel);
            } else if (e.kind === "loc-del") {
                const peel = this.peelMobs.get(e.loc.id);
                if (peel) this.region.removeMob(peel);
                this.peelMobs.delete(e.loc.id);
            }
        }
    }

    private dropGone() {
        const live = new Set<SimNpc>([this.fight.baba, ...this.fight.baboons.map((b) => b.npc), ...this.fight.boulders.map((b) => b.npc)]);
        for (const [npc, mob] of [...this.mobs]) {
            if (live.has(npc)) continue;
            this.mobs.delete(npc);
            if (mob.dying < 0 && mob.currentStats.hitpoint > 0) this.region.removeMob(mob);
        }
    }

    private spec(name: string, npc: Gameval, seqs: readonly Gameval[], size: number, rest: Partial<MonsterSpec>): MonsterSpec {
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
            attack: () => false,
            ...rest,
        };
    }

    private syncBaboons() {
        for (const b of this.fight.baboons) {
            if (this.mobs.has(b.npc) || !b.npc.alive) continue;
            this.add(
                new MonsterMob(
                    this.region,
                    toTrainer(b.npc.tile),
                    b.npc,
                    this.spec("Baboon", "npc.toa_baba_baboon", BABA_BABOON_SEQS, 1, {
                        stats: { attack: 1, strength: 1, defence: 50, range: this.scaling.attackLevel(80), magic: 50 },
                        bonuses: {
                            attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 80 },
                            defence: { stab: 10, slash: 50, crush: 50, magic: 50, range: 50 },
                            other: { meleeStrength: 0, rangedStrength: 20, magicDamage: 1, prayer: 0 },
                        },
                        reach: BABOON_REACH,
                        idle: "seq.npc_mandrill_idle",
                        walk: "seq.npc_mandrill_walk02",
                        death: "seq.npc_mandrill_despawn02",
                        stationary: () => this.fight.isRaiding(b.npc),
                        attack: () => this.drained(this.fight.baboonShot(b.npc)),
                        hit: () => this.fight.hitBaboon(b.npc),
                    }),
                ),
            );
        }
    }

    private syncBoulders() {
        for (const boulder of this.fight.boulders) {
            if (this.mobs.has(boulder.npc)) continue;
            this.add(
                new MonsterMob(
                    this.region,
                    toTrainer(boulder.npc.tile),
                    boulder.npc,
                    this.spec("Boulder", boulder.npc.type as Gameval, BOULDER_SEQS, LANE_SIZE, {
                        stats: { attack: 1, strength: 1, defence: 500, range: 1, magic: 1 },
                        death: "seq.toa_boulder_rolling",
                        hit: (rolled, style) => this.fight.hitBoulder(boulder.npc, rolled, style),
                    }),
                ),
            );
        }
    }

    private syncRubble() {
        const live = new Set(this.fight.rubble.map((r) => r.npc));
        for (const [npc, mob] of this.rubbleMobs) {
            if (live.has(npc)) continue;
            this.region.removeMob(mob);
            this.rubbleMobs.delete(npc);
        }
        for (const npc of live) {
            if (this.rubbleMobs.has(npc)) continue;
            const mob = new UseMob(this.region, toTrainer(npc.tile), {
                name: "Rubble",
                size: RUBBLE_SIZE,
                option: () => null,
                use: () => {},
                model: () => "npc.toa_baba_rubble",
                noOutline: true,
            });
            this.rubbleMobs.set(npc, mob);
            this.region.addMob(mob);
        }
    }
}

/** Ba-Ba's tomb at the end of the Path of Apmeken (region 15188, plane 0). */
export class BabaRegion extends RoomRegion {
    controller: BabaController | null = null;

    constructor(
        loadouts: Loadout[] = [babaLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "baba", "Tombs of Amascut: Ba-Ba");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        const { scaling, invocations } = this.settings;
        this.controller = new BabaController(this, player, this.seed, scaling, invocations);
        this.addEntity(this.controller);
        this.controller.fx.message(`Raid level ${scaling.raidLevel} (${scaling.mode}), path level ${scaling.pathLevel}: Ba-Ba has ${this.controller.fight.baba.maxHp} hitpoints.`, "ff981f");
    }
}
