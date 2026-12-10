import { MagicWeapon, MeleeWeapon, Player, RangedWeapon, Region } from "osrs-sdk";
import type { ProjectileHeights } from "../../core/fx";
import type { Loadout, UnitBonuses } from "osrs-sdk";
import { BABOON_SEQS, gv } from "../../assets";
import { SimNpc } from "../../core/actors";
import { Tile, tile } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { toSim, toTrainer } from "../../cox/sdk/coords";
import { Errands } from "../../cox/sdk/Errand";
import { MonsterMob, beside, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController, magicDelay, thrownDelay } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { ApmekenPuzzle, Baboon, BaboonKind, SUPPORTS, WEAK_TO } from "../rooms/apmeken";
import { apmekenPack, potionPouring } from "./ToaItems";
import { BABOON_FLIGHT } from "../rooms/baba";
import { toaSettings } from "./ToaSettings";

export const apmekenLoadout: Loadout = { ...olmLoadout, name: "Path of Apmeken / Max" };

/** A baboon mage's spell. */
const BABOON_MAGIC_FLIGHT: ProjectileHeights = { start: 80, end: 136, delay: 30, angle: 15, progress: 50 };
const PLAYER_START = tile(18, 32);
const ENTRANCE = [tile(20, 31), tile(20, 32), tile(20, 33)];
const EXIT = [tile(44, 31), tile(44, 32), tile(44, 33)];
const INSIDE = tile(21, 32);
const OUTSIDE = tile(45, 32);
const HAMMER_CRATES = [tile(17, 36), tile(22, 39), tile(42, 25)];
const HAMMER_ORI = [0, 0, 2];
const POTION_CRATES = [tile(19, 37), tile(22, 25), tile(42, 39)];
const POTION_ORI = [1, 2, 0];
const SUPPORT_SIZE = 3;
const SUPPORT_ORI = 3;

/** Kinds whose stats come from the small (level 56) cache rows; the rest are level 60s. */
const SMALL = new Set<BaboonKind>(["brawler", "thrower", "mage", "thrall"]);

const facing = (ori: number) => (-ori * Math.PI) / 2;

/** Wiki defence bonuses: 900 everywhere but the weak style. */
const DEFENCE: Record<BaboonKind, UnitBonuses["defence"]> = {
    brawler: { stab: 900, slash: 900, crush: 900, magic: -60, range: 900 },
    thrower: { stab: -50, slash: -50, crush: -50, magic: 900, range: 900 },
    mage: { stab: 900, slash: 900, crush: 900, magic: 900, range: -50 },
    shaman: { stab: 900, slash: 900, crush: 900, magic: 900, range: -50 },
    volatile: { stab: 900, slash: 900, crush: 900, magic: -60, range: -50 },
    cursed: { stab: 900, slash: 900, crush: 900, magic: -60, range: -50 },
    thrall: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
};

/** Reach and attack speed from the server's npc configs (apmeken.toml). */
const REACH: Record<BaboonKind, number> = { brawler: 1, thrower: 5, mage: 5, shaman: 10, volatile: 1, cursed: 1, thrall: 1 };
const NAMES: Record<BaboonKind, string> = {
    brawler: "Baboon Brawler",
    thrower: "Baboon Thrower",
    mage: "Baboon Mage",
    shaman: "Baboon Shaman",
    volatile: "Volatile Baboon",
    cursed: "Cursed Baboon",
    thrall: "Baboon Thrall",
};

class ApmekenController extends MonsterRoomController {
    readonly puzzle: ApmekenPuzzle;
    private readonly errands: Errands;
    private readonly poolMobs = new Map<number, UseMob>();
    private readonly baboonOf = new Map<SimNpc, Baboon>();

    constructor(region: RoomRegion, player: Player, seed: number, settings = toaSettings()) {
        super(region, player, seed, "Path of Apmeken");
        this.errands = new Errands(region, player);
        const floor = (t: Tile) => !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        const puzzle = (this.puzzle = new ApmekenPuzzle(this.fx, settings.scaling, this.bridge.sim, floor, apmekenPack(player)));
        potionPouring.pour = (who) => {
            this.bridge.sim.tile = toSim(who.location);
            if (puzzle.pour()) who.playAnimation(gv("seq.farming_ingredient_sprinkle"));
            this.bridge.apply(this.fx.drain());
        };
        for (const at of ENTRANCE)
            this.addLoc("Barrier", at, 1, "loc.toa_path_barrier", SUPPORT_ORI, () => (puzzle.started ? null : "Pass"), () => this.enter());
        for (const at of EXIT)
            this.addLoc("Barrier", at, 1, "loc.toa_path_barrier", 1, () => (puzzle.complete ? "Pass" : null), () => this.leave(at));
        HAMMER_CRATES.forEach((at, i) => this.addLoc("Hammers", at, 1, "loc.toa_path_apmeken_hammers", HAMMER_ORI[i], () => "Take", () => this.take(at, () => puzzle.takeHammer())));
        POTION_CRATES.forEach((at, i) => this.addLoc("Potions", at, 1, "loc.toa_path_apmeken_potions", POTION_ORI[i], () => "Take", () => this.take(at, () => puzzle.takePotions())));
        SUPPORTS.forEach((at, i) =>
            this.addLoc(
                "Roof support",
                at,
                SUPPORT_SIZE,
                () => ((puzzle.shaking.get(i) ?? -1) > puzzle.ticks ? "loc.toa_path_apmeken_pillar_shaking" : "loc.toa_path_apmeken_pillar"),
                SUPPORT_ORI,
                () => "Repair",
                () => this.repair(at, i),
            ),
        );
    }

    protected get cleared() {
        return this.puzzle.complete;
    }

    private addLoc(name: string, at: Tile, size: number, model: Gameval | (() => Gameval), ori: number, option: () => string | null, use: () => void): UseMob {
        const mob = new UseMob(this.region, toTrainer(at), {
            name,
            size,
            option,
            use,
            model: typeof model === "function" ? model : () => model,
            rotation: facing(ori),
            noOutline: true,
        });
        this.region.addMob(mob);
        return mob;
    }

    private enter() {
        this.errands.start({
            at: toTrainer(ENTRANCE[1]),
            size: 1,
            act: () => {
                this.player.setLocation(toTrainer(INSIDE));
                this.puzzle.start();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    private leave(at: Tile) {
        this.errands.start({
            at: toTrainer(at),
            size: 1,
            act: () => {
                this.player.setLocation(toTrainer(OUTSIDE));
                return 0;
            },
        });
    }

    private take(at: Tile, act: () => void) {
        this.errands.start({
            at: toTrainer(at),
            size: 1,
            act: () => {
                this.player.playAnimation(gv("seq.human_pickupfloor"));
                act();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    private repair(at: Tile, index: number) {
        this.errands.start({
            at: toTrainer(at),
            size: SUPPORT_SIZE,
            act: () => {
                this.bridge.sim.tile = toSim(this.player.location);
                if (this.puzzle.repair(index)) this.player.playAnimation(gv("seq.human_poh_build"));
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    protected override awake(mob: MonsterMob): boolean {
        const baboon = this.baboonOf.get(mob.npc);
        if (!baboon || baboon.type.kind === "cursed") return false;
        return this.puzzle.ticks >= baboon.activeAt;
    }

    protected step() {
        this.errands.tick();
        this.bridge.sim.tile = toSim(this.player.location);
        this.puzzle.tick();
        this.syncBaboons();
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add" && e.loc.type === "loc.toa_path_apmeken_venom_pool") {
                const pool = new UseMob(this.region, toTrainer(e.loc.tile), {
                    name: "Venom pool",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.toa_path_apmeken_venom_pool",
                    noOutline: true,
                    passable: true,
                });
                this.poolMobs.set(e.loc.id, pool);
                this.region.addMob(pool);
            } else if (e.kind === "loc-del") {
                const pool = this.poolMobs.get(e.loc.id);
                if (pool) this.region.removeMob(pool);
                this.poolMobs.delete(e.loc.id);
            }
        }
    }

    private syncBaboons() {
        const live = new Set(this.puzzle.baboons.map((b) => b.npc));
        for (const [npc, mob] of [...this.mobs]) {
            if (live.has(npc)) continue;
            this.mobs.delete(npc);
            this.baboonOf.delete(npc);
            if (mob.dying < 0 && mob.currentStats.hitpoint > 0) this.region.removeMob(mob);
        }
        for (const baboon of this.puzzle.baboons) {
            if (this.mobs.has(baboon.npc) || !baboon.npc.alive) continue;
            this.baboonOf.set(baboon.npc, baboon);
            this.add(this.baboonMob(baboon));
        }
    }

    private baboonMob(b: Baboon): MonsterMob {
        const { kind, large } = b.type;
        const small = !large && SMALL.has(kind);
        const level = small ? 40 : 60;
        const accuracy = small ? 20 : 25;
        const max = this.puzzle.maxHit(b);
        return new MonsterMob(this.region, toTrainer(b.npc.tile), b.npc, {
            name: NAMES[kind],
            npc: b.type.npc as Gameval,
            seqs: BABOON_SEQS,
            size: 1,
            stats: { attack: level, strength: level, defence: small ? 12 : 20, range: level, magic: level },
            bonuses: {
                attack: { stab: accuracy, slash: accuracy, crush: accuracy, magic: accuracy, range: accuracy },
                defence: DEFENCE[kind],
                other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
            },
            attackSpeed: kind === "shaman" ? 8 : 4,
            reach: REACH[kind],
            idle: "seq.npc_mandrill_idle",
            walk: "seq.npc_mandrill_walk02",
            death: "seq.npc_mandrill_despawn02",
            regenTicks: 1000,
            stationary: kind === "cursed",
            weakTo: WEAK_TO[kind] ?? undefined,
            attack: (mob) => this.attack(mob, b, max),
            hit: (rolled) => this.puzzle.hitBaboon(b.npc, rolled),
        });
    }

    private attack(mob: MonsterMob, b: Baboon, max: number): boolean {
        const kind = b.type.kind;
        if (kind === "volatile" || kind === "cursed") return false;
        if (kind === "brawler" || kind === "thrall") {
            if (!beside(mob, this.player)) return false;
            mob.play("seq.npc_mandrill_attack_melee");
            const damage = this.bridge.npcHit(mob, fixedMax(new MeleeWeapon(), max), "crush", "melee", 0, 1);
            if (kind === "thrall") this.fx.later(1, () => this.puzzle.drainOnHit(b, damage));
            return true;
        }
        if (this.puzzle.shamanSummons(b)) {
            this.bridge.apply(this.fx.drain());
            return true;
        }
        const distance = this.distanceTo(mob);
        if (kind === "thrower") {
            const delay = thrownDelay(distance);
            mob.play("seq.npc_mandrill_attack_ranged_02");
            this.fx.projectile(b.npc, this.bridge.sim, b.type.large ? "spotanim.toa_baboon_ranged_travel_2" : "spotanim.toa_baboon_ranged_travel_1", delay, BABOON_FLIGHT);
            this.bridge.npcHit(mob, fixedMax(new RangedWeapon(), max), "range", "missiles", 0, delay);
        } else {
            const delay = magicDelay(distance);
            mob.play("seq.npc_mandrill_attack_magic");
            this.fx.projectile(b.npc, this.bridge.sim, "spotanim.toa_baboon_magic_travel_1", delay, BABOON_MAGIC_FLIGHT);
            const damage = this.bridge.npcHit(mob, fixedMax(new MagicWeapon(), max), "magic", "magic", 0, delay);
            if (kind === "shaman") this.fx.later(delay, () => this.puzzle.drainOnHit(b, damage));
        }
        this.bridge.apply(this.fx.drain());
        return true;
    }
}

/** The Path of Apmeken (region 15186, plane 0). */
export class ApmekenRegion extends RoomRegion {
    controller: ApmekenController | null = null;

    constructor(
        loadouts: Loadout[] = [apmekenLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "apmeken", "Tombs of Amascut: Path of Apmeken");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new ApmekenController(this, player, this.seed, this.settings);
        this.addEntity(this.controller);
        this.controller.fx.message("Take a hammer and some potions, then pass the barrier. Apmeken's Sight warns of a support or vent to fix.", "ff981f");
    }
}
