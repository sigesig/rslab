import { CacheRenderModel, CacheRenderReferences, CardinalDirection, CollisionType, Entity, LineOfSightMask, MagicWeapon, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Loadout, Location, Weapon } from "osrs-sdk";
import { Tile, translate } from "../../core/tile";
import { locFacing, toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { PropMob } from "../../boss-kit/PropMob";
import { KitPlayer } from "../../boss-kit/BaseKit";
import { Carry, restore } from "../../cox/sdk/RaidCarry";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { FLOOR_LOCS, HUNLLEF_SEQS, TORNADO_SEQS } from "./assets";
import { CrystalStaff, armourTier } from "./GauntletItems";
import { ARENA, HunllefFight, MODES, Mode, PLAYER_START, Protection, SIZE, Tornado, fromArena, toArena } from "./hunllef";

type Slot = keyof Loadout["equipment"];

/** A Gauntlet kit: armour tier, the weapon worn, the other weapon carried, paddlefish and egniol potions. */
function kit(mode: Mode, name: string, gear: { armour: 1 | 2 | 3; wield: string; carry: string }): Loadout {
    const hm = mode === "corrupted" ? "_hm" : "";
    const obj = (base: string) => gv(`obj.gauntlet_${base}${hm}` as Gameval);
    const equipment: Record<Slot, number | null> = {
        weapon: obj(gear.wield),
        offhand: null,
        helmet: obj(`helmet_t${gear.armour}`),
        necklace: null,
        cape: null,
        ammo: null,
        chest: obj(`chestplate_t${gear.armour}`),
        legs: obj(`platelegs_t${gear.armour}`),
        feet: null,
        gloves: null,
        ring: null,
    };
    const combo = gv(mode === "corrupted" ? "obj.gauntlet_combo_food_hm" : "obj.gauntlet_combo_food");
    return {
        name: `${MODES[mode].name} / ${name}`,
        equipment,
        inventory: [
            obj(gear.carry),
            gv("obj.gauntlet_potion_4"),
            gv("obj.gauntlet_potion_4"),
            gv("obj.gauntlet_potion_4"),
            ...Array.from({ length: 20 }, () => gv("obj.gauntlet_food")),
            ...Array.from({ length: 4 }, () => combo),
        ],
    };
}

/**
 * Wiki (The Gauntlet/Strategies, Corrupted Hunllef/Strategies): a perfected staff with an attuned or
 * perfected bow is the common kill kit, tier 2 armour the usual prep; the weaker kits show what a
 * short prep leaves you with.
 */
export function hunllefLoadouts(mode: Mode): Loadout[] {
    return [
        kit(mode, "Perfected staff + attuned bow, T2 armour", { armour: 2, wield: "magic_t3", carry: "ranged_t2" }),
        kit(mode, "Perfected staff + perfected bow, T3 armour", { armour: 3, wield: "magic_t3", carry: "ranged_t3" }),
        kit(mode, "Perfected staff + attuned halberd, T1 armour", { armour: 1, wield: "magic_t3", carry: "melee_t2" }),
        kit(mode, "Attuned staff + basic bow, T1 armour", { armour: 1, wield: "magic_t2", carry: "ranged_t1" }),
    ];
}

const PRAYER_NAMES = { melee: "Protect from Melee", ranged: "Protect from Range", magic: "Protect from Magic" } as const satisfies Record<Protection, string>;

/** Infobox: 240 in every combat stat; attack and strength bonuses by mode; +20 defence in every style. */
function bossStats(mode: Mode) {
    const [attack, strength] = mode === "corrupted" ? [90, 112] : [76, 64];
    return {
        levels: { attack: 240, strength: 240, defence: 240, range: 240, magic: 240 },
        bonuses: {
            attack: { stab: attack, slash: attack, crush: attack, magic: attack, range: attack },
            defence: { stab: 20, slash: 20, crush: 20, magic: 20, range: 20 },
            other: { meleeStrength: strength, rangedStrength: strength, magicDamage: 1, prayer: 0 },
        },
    };
}

/** Seconds the Hunllef lies dead for: its two death animations (server: b starts 3 ticks after a). */
const DEATH_TICKS = 7;

class HunllefMob extends MonsterMob {
    override get deathAnimationLength() {
        return DEATH_TICKS;
    }
}

type FloorState = "plain" | "warning" | "hit";

/** One arena floor tile, drawn from the cache loc for its state (the map's own tiles are taken out). */
class FloorTile extends Entity {
    state: FloorState = "plain";

    constructor(
        region: Region,
        location: Location,
        private readonly locs: readonly [Gameval, Gameval, Gameval],
    ) {
        super(region, location);
    }

    set(state: FloorState) {
        if (state === this.state) return;
        this.state = state;
        this.invalidateModel();
    }

    override get size() {
        return 1;
    }

    override get collisionType() {
        return CollisionType.NONE;
    }

    override get lineOfSight() {
        return LineOfSightMask.NONE;
    }

    override get drawOutline() {
        return false;
    }

    override get color() {
        return this.state === "hit" ? "#c02010" : this.state === "warning" ? "#40c0c0" : "#202838";
    }

    get animationIndex() {
        return 0;
    }

    /** The map lays every tile at orientation 0. */
    override getPerceivedRotation() {
        return locFacing(0);
    }

    override create3dModel() {
        const loc = this.locs[this.state === "plain" ? 0 : this.state === "warning" ? 1 : 2];
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.asset(`loc-${gv(loc)}`));
    }
}

class HunllefController extends MonsterRoomController {
    readonly fight: HunllefFight;
    private readonly boss: HunllefMob;
    private readonly weapons = { ranged: new RangedWeapon(), magic: new MagicWeapon() } satisfies Record<string, Weapon>;
    private readonly floor = new Map<string, FloorTile>();
    private readonly tornadoMobs = new Map<Tornado, PropMob>();
    private startedAt = 0;

    constructor(region: RoomRegion, player: Player, seed: number, mode: Mode) {
        super(region, player, seed, MODES[mode].name);
        this.fight = new HunllefFight(this.fx, mode, this.bridge.sim, () => this.armourTiers(), (style, max) => this.roll(style, max));
        const fight = this.fight;
        const suffix = fight.rules.suffix;
        const { levels, bonuses } = bossStats(mode);
        this.boss = new HunllefMob(region, toTrainer(fight.boss.tile), fight.boss, {
            name: fight.rules.name,
            npc: `npc.crystal_hunllef_melee${suffix}` as Gameval,
            seqs: HUNLLEF_SEQS,
            size: SIZE,
            stats: levels,
            bonuses,
            attackSpeed: 1,
            reach: ARENA,
            idle: "seq.hunllef_ready",
            walk: "seq.hunllef_walk",
            death: "seq.hunllef_death_part_a",
            regenTicks: 1_000_000,
            stationary: true,
            model: () => (fight.dead ? `npc.crystal_hunllef_death${suffix}` : `npc.crystal_hunllef_melee${suffix}`) as Gameval,
            overheads: () => (fight.dead ? [] : [PRAYER_NAMES[fight.protect]]),
            attack: () => false,
            hit: (rolled, style) => {
                if (this.startedAt === 0) this.startedAt = this.ticks;
                if (style === "magic" && this.player.equipment.weapon instanceof CrystalStaff) {
                    this.fx.spot(`spotanim.crystal_staff_impact${suffix}`, translate(fight.boss.tile, 2, 2), 160);
                }
                return fight.hitBoss(rolled, style);
            },
        } satisfies MonsterSpec);
        this.add(this.boss);
        region.setBoss(this.boss);
        const locs = FLOOR_LOCS[mode];
        for (let x = 0; x < ARENA; x++)
            for (let z = 0; z < ARENA; z++) {
                const at = fromArena(`${x},${z}`);
                const tile = new FloorTile(region, toTrainer(at), locs);
                this.floor.set(toArena(at), tile);
                region.addEntity(tile);
            }
    }

    protected get cleared() {
        return this.fight.dead;
    }

    /** Crystal armour tiers worn (0-9): what its damage tables go by. */
    private armourTiers(): number {
        const { helmet, chest, legs } = this.player.equipment;
        return armourTier(helmet) + armourTier(chest) + armourTier(legs);
    }

    /** Its ranged or magic attack through the engine's accuracy for 0..[max]; a trample always lands its roll. */
    private roll(style: "ranged" | "magic" | "typeless", max: number): number {
        if (style === "typeless") return this.fx.random.nextInt(max + 1);
        const weapon = this.weapons[style];
        weapon._maxHit = () => max;
        const bonuses = {
            attackStyle: style === "ranged" ? "range" : "magic",
            styleBonus: 0,
            voidMultiplier: 1,
            gearMeleeMultiplier: 1,
            gearMageMultiplier: 1,
            gearRangeMultiplier: 1,
            overallMultiplier: 1,
        };
        weapon._calculatePrayerEffects(this.boss, this.player, bonuses);
        weapon.rollDamage(this.boss, this.player, bonuses);
        return Math.max(0, weapon.damage);
    }

    protected step() {
        this.fight.tick();
        this.fight.attack();
        this.syncFloor();
        this.syncTornadoes();
    }

    private syncFloor() {
        const floor = this.fight.floor;
        const lit = new Set(floor?.tiles ?? []);
        for (const [key, tile] of this.floor) tile.set(!lit.has(key) ? "plain" : floor!.state);
    }

    private syncTornadoes() {
        const suffix = this.fight.rules.suffix;
        for (const tornado of this.fight.tornadoes) {
            const at = toTrainer(tornado.tile);
            const mob = this.tornadoMobs.get(tornado);
            if (!mob) {
                const made = new PropMob(this.region, at, {
                    name: "Crystal tornado",
                    npc: `npc.crystal_hunllef_crystals${suffix}` as Gameval,
                    seqs: TORNADO_SEQS,
                    size: 1,
                    idle: "seq.hunllef_tornado_proj",
                });
                this.tornadoMobs.set(tornado, made);
                this.region.addMob(made);
            } else if (mob.location.x !== at.x || mob.location.y !== at.y) mob.glide(at);
        }
        for (const [tornado, mob] of [...this.tornadoMobs]) {
            if (this.fight.tornadoes.includes(tornado)) continue;
            this.tornadoMobs.delete(tornado);
            this.region.removeMob(mob);
        }
    }

    /** Seconds from the first hit, for the kill time. */
    get killSeconds(): number {
        return this.startedAt === 0 ? 0 : (this.ticks - this.startedAt) * 0.6;
    }
}

/** The Gauntlet's boss room: the Hunllef in the middle of the 12x12 arena, the player in from the north. */
export class HunllefRegion extends RoomRegion {
    controller: HunllefController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly mode: Mode,
        private readonly carry: Carry | null = null,
    ) {
        super(loadouts, mode === "corrupted" ? "hunllefCorrupted" : "hunllef", MODES[mode].name);
    }

    /** Whether the player brings the kit a prep run made rather than a preset one. */
    get prepped(): boolean {
        return this.carry !== null;
    }

    protected get start(): Tile {
        return PLAYER_START;
    }

    protected override makePlayer(location: Location): Player {
        return new KitPlayer(this, location);
    }

    override get initialFacing() {
        return CardinalDirection.SOUTH;
    }

    protected setup(player: Player) {
        this.controller = new HunllefController(this, player, this.seed, this.mode);
        this.addEntity(this.controller);
        const rules = this.controller.fight.rules;
        this.controller.fx.message(`${rules.name}: ${rules.hitpoints} hitpoints. It starts with ranged and prays against melee.`, "ff981f");
        if (this.carry) void restore(player, this.carry);
    }
}
