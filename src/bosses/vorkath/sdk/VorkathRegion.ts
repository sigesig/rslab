import { MagicWeapon, MeleeWeapon, Player, Projectile, RangedWeapon, Random, Region, Weapon } from "osrs-sdk";
import type { AttackBonuses, Loadout, Location, UnitBonuses } from "osrs-sdk";
import type { Protection } from "../../../core/actors";
import { SimNpc } from "../../../core/actors";
import { Tile } from "../../../core/tile";
import { chat } from "../../../app/chat";
import { toSim, toTrainer } from "../../../cox/sdk/coords";
import { Errands } from "../../../cox/sdk/Errand";
import { MonsterMob, MonsterSpec, fixedMax } from "../../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../../cox/sdk/RoomRegion";
import { UseMob } from "../../../cox/sdk/UseMob";
import { SPAWN_SEQS, VORKATH_SEQS } from "../assets";
import { DEATH_TICKS, DragonfireProtection, MAGIC_MAX, MELEE_MAX, PLAYER_START, RANGED_MAX, STANDARD_BEFORE_SPECIAL, VORKATH_SIZE, Venom, VorkathFight } from "../fight";
import { useVorkathSpellbook } from "./VorkathSpellbook";
import { AntiDragonShield, CrumbleUndead, DRACONIC, DragonfireWard, PLAYER_ANTIFIRE, PLAYER_VENOM, UNDEAD } from "./VorkathItems";
import { VORKATH_LOADOUTS } from "./VorkathLoadout";

/** Ticks before an antifire runs out that the game warns about it (15 seconds). */
const ANTIFIRE_WARNING = 25;
/** Long enough to outlast any spawn: the freeze ends when the spawn does. */
const SPAWN_FREEZE = 1000;

/** Wiki stats, post-quest Vorkath. Magic damage is unused: every attack's max hit is fixed. */
const VORKATH_BONUSES: UnitBonuses = {
    attack: { stab: 16, slash: 16, crush: 16, magic: 150, range: 78 },
    defence: { stab: 26, slash: 108, crush: 108, magic: 240, range: 26 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};

const SPAWN_BONUSES: UnitBonuses = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 3, slash: 3, crush: 3, magic: -100, range: 3 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};

const DEFAULTS: AttackBonuses = {
    styleBonus: 0,
    voidMultiplier: 1,
    gearMeleeMultiplier: 1,
    gearMageMultiplier: 1,
    gearRangeMultiplier: 1,
    overallMultiplier: 1,
};

/** Vorkath: lies asleep until poked, is put back to sleep by his own death. */
class VorkathMob extends MonsterMob {
    /** Read by the site's generic dragonbane weapons. */
    readonly isDragon = true;

    override get deathAnimationLength() {
        return DEATH_TICKS;
    }
}

/** A zombified spawn; remembers whether it blew up (its attack plays instead of its death). */
class SpawnMob extends MonsterMob {
    exploded = false;
    /** The weapon of the hit landing now, so Crumble Undead can kill it outright. */
    landing: Weapon | null = null;

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            this.landing = projectile.weapon;
            beforeHit();
        };
        super.addProjectile(projectile);
    }

    override get deathAnimationId() {
        return this.exploded ? 2 + SPAWN_SEQS.indexOf("seq.ds2_spawn_attack") : super.deathAnimationId;
    }
}

export class VorkathController extends MonsterRoomController {
    readonly fight: VorkathFight;
    readonly venom = new Venom();
    private vorkathMob: VorkathMob;
    private spawnMob: SpawnMob | null = null;
    private readonly acid = new Map<number, UseMob>();
    private readonly errands: Errands;
    private readonly weapons: Record<"melee" | "ranged" | "magic", { weapon: Weapon; style: string; protection: Protection }>;
    /** Tiles the player stepped on since the last tick (two when running), in trainer coordinates. */
    readonly stepped: Location[] = [];

    constructor(region: RoomRegion, player: Player, seed: number, wake: boolean) {
        super(region, player, seed, "Vorkath");
        PLAYER_VENOM.set(player, this.venom);
        PLAYER_ANTIFIRE.delete(player);
        this.errands = new Errands(region, player);
        this.weapons = {
            melee: { weapon: fixedMax(new MeleeWeapon(), MELEE_MAX), style: "slash", protection: "melee" },
            ranged: { weapon: fixedMax(new RangedWeapon(), RANGED_MAX), style: "range", protection: "missiles" },
            magic: { weapon: fixedMax(new MagicWeapon(), MAGIC_MAX), style: "magic", protection: "magic" },
        };
        const floor = (t: Tile) => !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new VorkathFight(
            this.fx,
            this.bridge.sim,
            {
                attack: (kind, max, delay) => {
                    const { weapon, style, protection } = this.weapons[kind];
                    return this.bridge.npcHit(this.vorkathMob, weapon, style, protection, 0, delay);
                },
                magicAccurate: () => this.magicAccurate(),
                protection: () => this.protection(),
                disablePrayers: () => {
                    for (const prayer of player.prayerController.activePrayers()) prayer.deactivate();
                    this.bridge.sim.overhead = null;
                },
                envenom: () => this.venom.apply(),
                freeze: (frozen) => {
                    if (frozen) {
                        player.freeze(SPAWN_FREEZE);
                    } else {
                        player.frozen = 0;
                    }
                },
            },
            floor,
        );
        this.vorkathMob = this.newVorkath();
        this.add(this.vorkathMob);
        if (wake) this.fight.poke();
    }

    protected get cleared() {
        return false;
    }

    protected override awake(mob: MonsterMob) {
        return mob === this.vorkathMob && this.fight.awake;
    }

    /** Standard attacks left before Vorkath's next special, for the panel. */
    get attacksUntilSpecial(): number {
        return Math.max(0, STANDARD_BEFORE_SPECIAL - this.fight.standardsDone);
    }

    private newVorkath(): VorkathMob {
        const fight = this.fight;
        const spec: MonsterSpec = {
            name: "Vorkath",
            npc: "npc.vorkath",
            seqs: VORKATH_SEQS,
            size: VORKATH_SIZE,
            stats: { attack: 560, strength: 308, defence: 214, range: 308, magic: 150 },
            bonuses: VORKATH_BONUSES,
            attackSpeed: 5,
            reach: 30,
            idle: () => (fight.phase === "asleep" ? "seq.ds2_vorkath_sleeping" : "seq.ds2_vorkath_idle"),
            walk: "seq.ds2_vorkath_walk",
            death: "seq.ds2_vorkath_death",
            regenTicks: 100,
            stationary: true,
            targetable: () => fight.phase === "fighting",
            noHealthBar: () => fight.phase === "asleep",
            attack: () => false,
            hit: (rolled) => fight.hitVorkath(rolled),
            options: () => (fight.phase === "asleep" ? [{ option: "Poke", use: () => this.walkToPoke() }] : []),
        };
        const mob = new VorkathMob(this.region, toTrainer(fight.vorkath.tile), fight.vorkath, spec);
        DRACONIC.add(mob);
        UNDEAD.add(mob);
        return mob;
    }

    private newSpawn(npc: SimNpc): SpawnMob {
        const fight = this.fight;
        const mob: SpawnMob = new SpawnMob(this.region, toTrainer(npc.tile), npc, {
            name: "Zombified Spawn",
            npc: "npc.vorkath_spawn",
            seqs: SPAWN_SEQS,
            size: 1,
            stats: { attack: 1, strength: 82, defence: 6, range: 1, magic: 1 },
            bonuses: SPAWN_BONUSES,
            attackSpeed: 4,
            reach: 1,
            idle: "seq.ds2_spawn_ready",
            walk: "seq.ds2_spawn_walk",
            death: "seq.ds2_spawn_death",
            regenTicks: 100,
            stationary: true,
            attack: () => false,
            hit: (rolled) => fight.hitSpawn(rolled, mob.landing instanceof CrumbleUndead && rolled > 0),
        });
        UNDEAD.add(mob);
        return mob;
    }

    private walkToPoke() {
        const mob = this.vorkathMob;
        this.errands.start({
            at: mob.location,
            size: VORKATH_SIZE,
            act: () => {
                this.fight.poke();
                return 0;
            },
        });
    }

    private magicAccurate(): boolean {
        const weapon = this.weapons.magic.weapon as MagicWeapon;
        const bonuses: AttackBonuses = { ...DEFAULTS, attackStyle: "magic" };
        weapon._calculatePrayerEffects(this.vorkathMob, this.player, bonuses);
        return Random.get() < weapon._hitChance(this.vorkathMob, this.player, bonuses);
    }

    private protection(): DragonfireProtection {
        const antifire = PLAYER_ANTIFIRE.get(this.player);
        return {
            shield: this.player.equipment.offhand instanceof DragonfireWard || this.player.equipment.offhand instanceof AntiDragonShield ? "anti" : "none",
            potion: antifire && antifire.ticks > 0 ? antifire.kind : "none",
            prayer: this.bridge.sim.protects("magic"),
        };
    }

    protected step() {
        const fight = this.fight;
        this.errands.tick();
        this.tickAntifire();
        const venom = this.venom.tick();
        if (venom > 0) {
            this.player.addProjectile(new Projectile(null, venom, this.player, this.player, "typeless", { setDelay: 0 }));
            fight.venomHit(venom);
        }
        const passed = this.stepped.length > 0 ? this.stepped.map(toSim) : [toSim(this.player.location)];
        this.stepped.length = 0;
        fight.tick(passed);
        if (fight.phase === "dying") this.mobs.delete(fight.vorkath);
        this.syncVorkath();
        this.syncSpawn();
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add" && e.loc.type === "loc.vorkath_acid") {
                const pool = new UseMob(this.region, toTrainer(e.loc.tile), {
                    name: "Acid pool",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.vorkath_acid",
                    noOutline: true,
                    passable: true,
                });
                this.acid.set(e.loc.id, pool);
                this.region.addMob(pool);
            } else if (e.kind === "loc-del") {
                const pool = this.acid.get(e.loc.id);
                if (pool) this.region.removeMob(pool);
                this.acid.delete(e.loc.id);
            }
        }
    }

    /** Puts a fresh, sleeping Vorkath down once the dead one's body is gone. */
    private syncVorkath() {
        const fight = this.fight;
        if (fight.phase !== "asleep" || this.mobs.has(fight.vorkath)) return;
        if (this.region.mobs.includes(this.vorkathMob)) return;
        this.vorkathMob = this.newVorkath();
        this.add(this.vorkathMob);
    }

    private syncSpawn() {
        const npc = this.fight.spawn;
        if (npc && npc.alive && this.spawnMob?.npc !== npc) {
            this.spawnMob = this.newSpawn(npc);
            this.add(this.spawnMob);
        }
        const mob = this.spawnMob;
        if (!mob || mob.npc.alive) return;
        if (mob.dying < 0 && mob.currentStats.hitpoint > 0) {
            mob.exploded = true;
            mob.currentStats.hitpoint = 0;
        }
        this.mobs.delete(mob.npc);
        this.spawnMob = null;
    }

    private tickAntifire() {
        const antifire = PLAYER_ANTIFIRE.get(this.player);
        if (!antifire || antifire.ticks <= 0) return;
        antifire.ticks--;
        const name = antifire.kind === "super" ? "super antifire" : "antifire";
        if (antifire.ticks === ANTIFIRE_WARNING) chat.push(`Your ${name} potion is about to expire.`, "ff0000");
        if (antifire.ticks === 0) chat.push(`Your ${name} potion has expired.`, "ff0000");
    }
}

export class VorkathRegion extends RoomRegion {
    controller: VorkathController | null = null;

    constructor(
        loadouts: Loadout[] = VORKATH_LOADOUTS,
        private readonly params = new URLSearchParams(),
    ) {
        super(loadouts, "vorkath", "Vorkath");
        const seed = Number(params.get("seed"));
        if (Number.isFinite(seed) && seed > 0) this.seed = seed >>> 0;
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        const controller = new VorkathController(this, player, this.seed, this.params.get("poke") === "1");
        this.controller = controller;
        this.addEntity(controller);
        const move = player.moveTowardsDestination.bind(player);
        player.moveTowardsDestination = () => {
            const before = player.visualPath.length;
            move();
            for (const { x, y } of player.visualPath.slice(before)) controller.stepped.push({ x, y });
        };
        useVorkathSpellbook();
        controller.fx.message("Poke Vorkath to wake him. Drink your antifire first.", "ff981f");
    }
}
