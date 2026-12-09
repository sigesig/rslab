import { CardinalDirection, MagicWeapon, Player, RangedWeapon } from "osrs-sdk";
import type { Loadout, UnitBonuses } from "osrs-sdk";
import { AMASCUT_SEQS, PHANTOM_SEQS, SIPHON_SEQS, WARDEN_SEQS, gv } from "../../assets";
import { Tile } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { toSim, toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { Carry, restore } from "../../cox/sdk/RaidCarry";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { Invocations } from "../invocations";
import { ToaScaling } from "../scaling";
import type { God } from "../rooms/wardens";
import { AMASCUT_TILE, CRYSTAL_TILE, PLAYER_START, Phantom, Siphon, WARDEN_SIZE, WardensFinalFight } from "../rooms/wardensFinal";
import { toaSettings } from "./ToaSettings";
import { WARDENS_CARRY_KEY, WARDENS_GOD_KEY } from "./WardensRegion";

export const wardensFinalLoadout: Loadout = { ...olmLoadout, name: "Wardens P3 / Max" };

const ENRAGED_DEFENCE = 180;
const AMASCUT_SIZE = 8;
const PHANTOM_SIZE = 5;
const facing = (ori: number) => (-ori * Math.PI) / 2;
/** Engine rotations: 0 faces east, PI/2 north. The warden, its phantoms and Amascut look over the floor to the north. */
const FACE_NORTH = Math.PI / 2;

const NO_BONUSES: UnitBonuses = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};

class WardensFinalController extends MonsterRoomController {
    readonly fight: WardensFinalFight;
    private readonly wardenMob: MonsterMob;
    private readonly phantomMobs = new Map<Phantom, MonsterMob>();
    private readonly siphonMobs = new Map<Siphon, MonsterMob>();
    private brokenDrawn = 0;
    private enragedStats = false;
    private crystalDrawn = false;

    constructor(
        region: RoomRegion,
        player: Player,
        seed: number,
        readonly scaling: ToaScaling,
        invocations: Invocations,
        god: God,
    ) {
        super(region, player, seed, "The Wardens");
        const fight = (this.fight = new WardensFinalFight(this.fx, scaling, (key) => invocations.has(key), this.bridge.sim, god, {
            zebakMissile: (style, max) => {
                const from = [...this.phantomMobs.values()][0] ?? this.wardenMob;
                if (style === "magic") this.bridge.npcHit(from, fixedMax(new MagicWeapon(), max), "magic", "magic", 0, 0);
                else this.bridge.npcHit(from, fixedMax(new RangedWeapon(), max), "range", "missiles", 0, 0);
            },
            knock: () => {
                player.interruptCombat();
                player.playAnimation(gv("seq.agilityarena_player_spikedback"));
            },
            splat: (damage) => this.wardenMob.splat(damage),
        }));
        this.wardenMob = new MonsterMob(region, toTrainer(fight.warden.tile), fight.warden, {
            ...this.spec(god === "tumeken" ? "Tumeken's Warden" : "Elidinis' Warden", fight.form as Gameval, WARDEN_SEQS, WARDEN_SIZE),
            stats: { attack: 150, strength: 150, defence: 150, range: 150, magic: 150 },
            bonuses: {
                attack: { stab: 0, slash: 0, crush: 0, magic: 230, range: 300 },
                defence: { stab: 40, slash: 40, crush: 20, magic: 20, range: 20 },
                other: { meleeStrength: 40, rangedStrength: 40, magicDamage: 1, prayer: 0 },
            },
            model: () => fight.form as Gameval,
            idle: () => (fight.siphonsActive ? "seq.npc_wardens_charging01" : fight.enraged ? "seq.npc_wardens_enraged01" : "seq.npc_wardens_idle05"),
            walk: "seq.npc_wardens_idle05",
            death: "seq.npc_wardens_death01",
            targetable: () => fight.canAttack,
            noHealthBar: false,
            hit: (rolled) => fight.hitWarden(rolled),
        });
        this.wardenMob.setRotationImmediate(FACE_NORTH);
        this.add(this.wardenMob);
        region.setBoss(this.wardenMob);
        const amascut = new MonsterMob(region, toTrainer(AMASCUT_TILE), fight.amascut, {
            ...this.spec("Phantom", "npc.toa_amascut_p3", AMASCUT_SEQS, AMASCUT_SIZE),
            model: () => fight.amascutForm as Gameval,
            idle: "seq.npc_amascut_giant01_idle01",
        });
        amascut.setRotationImmediate(FACE_NORTH);
        this.add(amascut);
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

    protected override awake(): boolean {
        return false;
    }

    protected step() {
        this.bridge.sim.tile = toSim(this.player.location);
        this.fight.tick();
        if (this.fight.enraged && !this.enragedStats) {
            this.enragedStats = true;
            this.wardenMob.stats.defence = ENRAGED_DEFENCE;
            this.wardenMob.currentStats.defence = ENRAGED_DEFENCE;
        }
        this.syncSiphons();
        this.syncPhantoms();
        this.syncBroken();
        if (this.fight.crystal && !this.crystalDrawn) {
            this.crystalDrawn = true;
            this.region.addMob(
                new UseMob(this.region, toTrainer(CRYSTAL_TILE), {
                    name: "Teleport crystal",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.toa_teleport_crystal_continue_wardens",
                }),
            );
        }
        this.bridge.apply(this.fx.drain());
    }

    private syncSiphons() {
        const live = new Set(this.fight.siphons);
        for (const [siphon, mob] of this.siphonMobs) {
            if (live.has(siphon)) continue;
            this.siphonMobs.delete(siphon);
            this.remove(mob.npc);
        }
        for (const siphon of this.fight.siphons) {
            if (this.siphonMobs.has(siphon)) continue;
            const mob = new MonsterMob(this.region, toTrainer(siphon.npc.tile), siphon.npc, {
                ...this.spec("Energy Siphon", "npc.wardens_p3_orb_blue", SIPHON_SEQS, 1),
                model: () => (siphon.reversed ? "npc.wardens_p3_orb_red" : "npc.wardens_p3_orb_blue"),
                targetable: () => !siphon.reversed,
                weakTo: "melee",
                hit: (_, style) => {
                    const dealt = this.fight.hitSiphon(siphon, style);
                    if (dealt > 0) this.player.attackDelay = 0;
                    return dealt;
                },
            });
            this.siphonMobs.set(siphon, mob);
            this.add(mob);
        }
    }

    private syncPhantoms() {
        for (const phantom of this.fight.phantoms) {
            if (this.phantomMobs.has(phantom)) continue;
            const seqs = PHANTOM_SEQS[phantom.kind];
            const mob = new MonsterMob(this.region, toTrainer(phantom.npc.tile), phantom.npc, {
                ...this.spec(`${phantom.kind[0].toUpperCase()}${phantom.kind.slice(1)}'s Phantom`.replace("Baba's", "Ba-Ba's"), phantom.npc.type as Gameval, seqs, PHANTOM_SIZE),
                idle: seqs[0],
                walk: seqs[0],
                death: seqs[0],
            });
            this.phantomMobs.set(phantom, mob);
            mob.setRotationImmediate(FACE_NORTH);
            this.add(mob);
        }
    }

    private syncBroken() {
        const broken = this.fight.broken;
        for (; this.brokenDrawn < broken.length; this.brokenDrawn++) {
            const piece = broken[this.brokenDrawn];
            this.region.addMob(
                new UseMob(this.region, toTrainer(piece.tile), {
                    name: "Void",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => piece.loc as Gameval,
                    rotation: facing(piece.rotation),
                    noOutline: true,
                }),
            );
        }
    }
}

function chosenGod(params: URLSearchParams): string | null {
    return params.get("god") ?? (params.has("toa") ? sessionStorage.getItem(WARDENS_GOD_KEY) : null);
}

/** The Wardens' final room (region 15696, plane 1): the restored warden's slams, siphons, phantoms and enrage. */
export class WardensFinalRegion extends RoomRegion {
    controller: WardensFinalController | null = null;

    constructor(
        loadouts: Loadout[] = [wardensFinalLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "wardensFinal", "Tombs of Amascut: The Wardens (phase 3)");
    }

    override get initialFacing() {
        return CardinalDirection.SOUTH;
    }

    protected get start(): Tile {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        const { scaling, invocations } = this.settings;
        const asked = typeof location === "undefined" ? null : chosenGod(new URLSearchParams(location.search));
        const god: God = asked === "elidinis" ? "elidinis" : "tumeken";
        this.controller = new WardensFinalController(this, player, this.seed, scaling, invocations, god);
        this.addEntity(this.controller);
        const carried = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(WARDENS_CARRY_KEY);
        if (carried) {
            sessionStorage.removeItem(WARDENS_CARRY_KEY);
            void restore(player, JSON.parse(carried) as Carry);
        }
        const name = god === "tumeken" ? "Tumeken's Warden" : "Elidinis' Warden";
        this.controller.fx.message(`Raid level ${scaling.raidLevel} (${scaling.mode}): ${name} has ${this.controller.fight.warden.maxHp} hitpoints.`, "ff981f");
        if (!carried) chat.push("Practising phase three on its own: add &god=elidinis for Elidinis' Warden.", "ffff00");
    }
}
