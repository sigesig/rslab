import { ImageLoader, Item, MagicWeapon, MeleeWeapon, Pathing, Player } from "osrs-sdk";
import type { ItemName, Loadout, Weapon } from "osrs-sdk";
import { FxEvent } from "../../core/fx";
import { Tile, tile } from "../../core/tile";
import { toTrainer } from "../../cox/sdk/coords";
import { Errands } from "../../cox/sdk/Errand";
import { MonsterMob, MonsterSpec } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { PropMob } from "../../boss-kit/PropMob";
import "../../boss-kit/food";
import { gearOf, loadoutOf } from "../../site/gearCatalog";
import { HET_ORB_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { CONE_NPCS, DUKE_LOCS, DUKE_SEQS, EYE_LOCS, EYE_MODEL, EYE_SEQS, PLAYER_SEQ } from "./assets";
import {
    BOSS_SW,
    CLUSTER_TILES,
    DukeFight,
    DukeMode,
    EYES,
    Ingredient,
    MODES,
    Mushroom,
    PESTLE_TILE,
    PICKAXE_TILE,
    PLAYER_START,
    Phase,
    PickaxeTier,
    SALT_TILES,
    SEQ,
    SIZE,
    VAT_TILES,
    Side,
    eyePart,
} from "./duke";

const FULL = "Your inventory is too full to hold any more.";

/** The asylum's ingredients as the game's stackable items, by the fight's stock key. */
const PREP: { key: Ingredient; obj: Gameval; name: string }[] = [
    { key: "arder", obj: "obj.duke_sucellus_mushroom_3", name: "Arder mushroom" },
    { key: "musca", obj: "obj.duke_sucellus_mushroom_1", name: "Musca mushroom" },
    { key: "arderPowder", obj: "obj.duke_sucellus_mushroom_3_ground", name: "Arder powder" },
    { key: "muscaPowder", obj: "obj.duke_sucellus_mushroom_1_ground", name: "Musca powder" },
    { key: "salt", obj: "obj.duke_sucellus_salt", name: "Salax salt" },
    { key: "poison", obj: "obj.duke_sucellus_potion_1_3", name: "Arder-musca poison" },
];

const TOOLS = {
    pestle: { obj: "obj.pestle_and_mortar", name: "Pestle and mortar" },
    pickaxe: { obj: "obj.iron_pickaxe", name: "Iron pickaxe" },
} as const satisfies Record<string, { obj: Gameval; name: string }>;

type PrepKey = Ingredient | keyof typeof TOOLS;

/** What a prep item does on a left click; the controller sets it (grinding a mushroom). */
const prepUse: { use: ((key: PrepKey) => void) | null } = { use: null };

/** An asylum ingredient or tool: stacks by the fight's stock, can't be dropped (the fight owns the count). */
class PrepItem extends Item {
    constructor(
        readonly key: PrepKey,
        private readonly obj: Gameval,
        private readonly name: string,
        action: string | null,
    ) {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.defaultAction = action ?? "Use";
        this.leftClick = action !== null;
    }

    private readonly leftClick: boolean;

    override get itemName(): ItemName {
        return this.name as ItemName;
    }

    override get cacheItemId() {
        return gv(this.obj);
    }

    override get inventoryImage() {
        return `item-icons/${gv(this.obj)}.png`;
    }

    override get hasInventoryLeftClick() {
        return this.leftClick;
    }

    override inventoryLeftClick() {
        prepUse.use?.(this.key);
    }

    override contextActions(player: Player) {
        return super.contextActions(player).filter((option) => option.text[0].text !== "Drop ");
    }
}

function simKit(): Loadout {
    const setup = gearOf("duke").find((s) => s.key === "max-scythe");
    if (!setup) throw new Error("duke gear.ts has no max-scythe setup");
    return { ...loadoutOf(setup), name: "Scythe of vitur + Torva" };
}

export const DUKE_LOADOUTS = (): Loadout[] => [simKit()];

const BONUSES: Record<DukeMode, MonsterSpec["bonuses"]> = {
    normal: {
        attack: { stab: 200, slash: 200, crush: 200, magic: 150, range: 0 },
        defence: { stab: 255, slash: 45, crush: 190, magic: 440, range: 320 },
        other: { meleeStrength: 38, rangedStrength: 0, magicDamage: 32, prayer: 0 },
    },
    awakened: {
        attack: { stab: 200, slash: 200, crush: 200, magic: 150, range: 0 },
        defence: { stab: 255, slash: 65, crush: 190, magic: 440, range: 320 },
        other: { meleeStrength: 38, rangedStrength: 0, magicDamage: 32, prayer: 0 },
    },
};

/** The game transforms him between three npcs that share his body; each holds the sequences it plays (DUKE_GROUPS). */
const SHOWN: Record<Phase, Gameval> = {
    asleep: "npc.duke_sucellus_asleep",
    waking: "npc.duke_sucellus_asleep",
    fight: "npc.duke_sucellus_awake",
    dying: "npc.duke_sucellus_dead",
};

const ROT = (orientation: number) => (-orientation * Math.PI) / 2;
/** His npcs have turnspeed 0 (cache): he keeps his spawn's south facing in every phase, whoever he hits. */
const FACE_SOUTH = -Math.PI / 2;
/** A 3x2 extremity turned to the wall (r3 west, r1 east) covers 2x3: its model sits half a tile north of a 2x2. */
const EYE_SHIFT = { x: 0, y: -0.5 };
/** The extremity model drawn alone sits a quarter turn off its cache angle; this lines it up with the map's own placement (face into the corridor). */
const EYE_TURN = -Math.PI / 2;
const CONE_SIZE = 5;
/** Where a skipped prep leaves the player: the tile behind the west pillar, diagonal to him, where the wiki says to wait. */
const SKIP_PREP_START = tile(27, 51);
/** Where an extremity cone looks (server: 12 east or 8 west, 2 north of its south-west tile). */
const CONE_FACE: Record<Side, { dx: number; dz: number }> = { west: { dx: 12, dz: 2 }, east: { dx: -8, dz: 2 } };
const CONE_X: Record<Side, number> = { west: 20, east: 38 };

function facing(at: { x: number; y: number }, size: number, target: Tile): number {
    const t = toTrainer(target);
    return -Pathing.angle(at.x + size / 2, at.y - size / 2, t.x + 0.5, t.y - 0.5);
}

/** Duke himself: never removed (he resets to sleep after a kill), drawn as whichever npc the fight shows. */
class DukeMob extends MonsterMob {
    readonly isDemon = true;
    /** Demonbane weapons hit him at 70% of their bonus (wiki). */
    readonly demonbaneShare = 0.7;

    constructor(
        region: RoomRegion,
        location: { x: number; y: number },
        private readonly fight: DukeFight,
        spec: MonsterSpec,
    ) {
        super(region, location, fight.boss, spec);
        this.setRotationImmediate(FACE_SOUTH);
    }

    override clientTick(tickPercent: number, tickTimestamp?: number) {
        super.clientTick(tickPercent, tickTimestamp);
        if (this.getPerceivedRotation(0) !== FACE_SOUTH) this.setRotationImmediate(FACE_SOUTH);
    }

    override detectDeath() {}

    override freeze() {}

    override canMove() {
        return false;
    }
}

class DukeController extends MonsterRoomController {
    readonly fight: DukeFight;
    readonly boss: DukeMob;
    private readonly weapons: Record<"melee" | "magic", Weapon> = { melee: new MeleeWeapon(), magic: new MagicWeapon() };
    private readonly errands: Errands;
    private readonly eyes = new Map<string, UseMob>();
    private readonly cones = new Map<string, PropMob>();
    private readonly orbs = new Map<object, PropMob>();
    private readonly pools = new Map<string, UseMob>();
    private gazeEye: UseMob | null = null;
    private bossBar = false;
    private wasDead = false;

    constructor(region: RoomRegion, player: Player, seed: number, mode: DukeMode) {
        super(region, player, seed, "Duke Sucellus");
        this.errands = new Errands(region, player);
        const open = (t: Tile) => !region.isMapBlocked(t.x, 63 - t.z, 1);
        this.fight = new DukeFight(this.fx, mode, open, this.bridge.sim, {
            roll: (style, max) => this.roll(style, max),
            bossSpot: (spot) => this.boss?.addSpotAnim({ id: gv(spot as Gameval), channel: "lure" }),
            eye: (opened) => this.showGazeEye(opened),
            frozen: () => player.frozen > 0,
        });
        const fight = this.fight;
        const rules = MODES[mode];
        this.boss = new DukeMob(region, toTrainer(BOSS_SW), fight, {
            name: mode === "awakened" ? "Duke Sucellus (awakened)" : "Duke Sucellus",
            npc: "npc.duke_sucellus_awake",
            model: () => SHOWN[fight.phase],
            seqs: DUKE_SEQS,
            size: SIZE,
            stats: { ...rules.levels, range: 1 },
            bonuses: BONUSES[mode],
            attackSpeed: 5,
            reach: 30,
            idle: () => (fight.phase === "asleep" ? SEQ.asleep : fight.phase === "dying" ? "seq.npc_duke_sucellus01_death_singleframe_01" : SEQ.idle),
            walk: SEQ.idle,
            death: SEQ.reset,
            regenTicks: 1_000_000,
            stationary: true,
            targetable: () => fight.phase === "fight",
            meter: () =>
                fight.phase === "asleep" ? { now: rules.meter - fight.meter, max: rules.meter } : fight.phase === "fight" ? { now: fight.boss.hp, max: fight.boss.maxHp } : null,
            options: () => (fight.phase === "asleep" ? [{ option: "Feed", use: () => this.feed() }] : []),
            attack: () => false,
            hit: (rolled) => fight.hitBoss(rolled),
        });
        this.add(this.boss);
        this.addScenery();
        prepUse.use = (key) => {
            if (key === "arder" || key === "musca") this.grind(key);
        };
    }

    protected override awake(mob: MonsterMob) {
        return mob === this.boss && this.fight.started;
    }

    /** He resets to sleep after a kill, so the room is never done. */
    protected get cleared() {
        return false;
    }

    private roll(style: "melee" | "magic", max: number): number {
        const weapon = this.weapons[style];
        weapon._maxHit = () => max;
        const bonuses = {
            attackStyle: style === "melee" ? "crush" : "magic",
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

    // ---- the asylum's scenery ----

    private addScenery() {
        const fight = this.fight;
        for (const kind of ["arder", "musca"] as const) {
            const cluster = fight.clusters[kind];
            this.place(CLUSTER_TILES[kind], {
                name: kind === "arder" ? "Arder mushrooms" : "Musca mushrooms",
                size: 1,
                option: () => (cluster.left > 0 ? "Pick" : null),
                use: () => this.errand(CLUSTER_TILES[kind], 1, () => this.pick(kind)),
                model: () => (cluster.left > 0 ? DUKE_LOCS[kind] : DUKE_LOCS[kind === "arder" ? "arderDepleted" : "muscaDepleted"]),
            });
        }
        SALT_TILES.forEach((sw, i) => {
            const middle = tile(sw.x + 1, sw.z);
            this.place(middle, {
                name: "Salt Deposit",
                size: 1,
                option: () => "Mine",
                use: () => this.mine(middle),
                model: () => DUKE_LOCS.salt,
                rotation: ROT(i === 0 ? 2 : 0),
            });
        });
        for (const [tool, at] of [
            ["pestle", PESTLE_TILE],
            ["pickaxe", PICKAXE_TILE],
        ] as const) {
            this.place(at, {
                name: tool === "pestle" ? "Pestle and mortar" : "Pickaxe",
                size: 1,
                option: () => "Take",
                use: () => this.errand(at, 1, () => this.takeTool(tool)),
                model: () => DUKE_LOCS[tool],
                rotation: ROT(1),
            });
        }
        VAT_TILES.forEach((at, i) => {
            const vat = fight.vats[i];
            this.place(at, {
                name: "Fermentation Vat",
                size: 2,
                option: () => null,
                use: () => {},
                options: () =>
                    vat.stage === "ready"
                        ? [{ option: "Collect-from", use: () => this.errand(at, 2, () => this.collect(i)) }]
                        : [
                              { option: "Fill", use: () => this.errand(at, 2, () => this.fill(i)) },
                              { option: "Check", use: () => this.errand(at, 2, () => (this.fx.message(fight.checkVat(i)), 0)) },
                          ],
                model: () => (vat.stage === "ready" ? DUKE_LOCS.vatReady : DUKE_LOCS.vat),
                rotation: ROT(i === 0 ? 3 : 1),
                bar: () => (vat.stage === "fermenting" ? { now: 7 - fight.fermentLeft(i), max: 7 } : null),
            });
        });
        for (const eye of EYES) {
            const mob = new UseMob(this.region, toTrainer(tile(eye.x, eye.z)), {
                name: "Extremity",
                size: 2,
                option: () => null,
                use: () => {},
                model: () => EYE_LOCS[eye.eye - 1],
                pose: () => (fight.phase === "fight" ? 1 + EYE_SEQS.indexOf(SEQ.eyeAwake) : fight.phase === "dying" ? 1 + EYE_SEQS.indexOf("seq.duke_door_eye_01_dead_01") : 0),
                rotation: ROT(eye.side === "west" ? 3 : 1) + EYE_TURN,
                shift: EYE_SHIFT,
                noOutline: true,
            });
            this.eyes.set(eyePart(eye.side, eye.z), mob);
            this.region.addMob(mob);
        }
    }

    private place(at: Tile, spec: ConstructorParameters<typeof UseMob>[2]) {
        const mob = new UseMob(this.region, toTrainer(at), spec);
        this.region.addMob(mob);
        return mob;
    }

    /** Walks beside a size-[size] thing at [at] (south-west tile) and does [act] there. */
    private errand(at: Tile, size: number, act: () => number) {
        this.errands.start({ at: toTrainer(at), size, act });
    }

    private anim(seq: Gameval) {
        this.player.playAnimation(gv(seq));
    }

    // ---- the inventory ----

    private get inventory(): (Item | null)[] {
        return this.player.inventory as (Item | null)[];
    }

    private slotOf(key: PrepKey): number {
        return this.inventory.findIndex((item) => item instanceof PrepItem && item.key === key);
    }

    /** Room for [key]: its stack is already there, or a slot is free (or [freeing] empties one). */
    private hasRoom(key: PrepKey, freeing?: Ingredient): boolean {
        if (this.slotOf(key) >= 0 || this.inventory.some((item) => !item)) return true;
        return freeing !== undefined && this.fight.stock[freeing] === 1;
    }

    private full(): number {
        this.fx.message(FULL);
        return 0;
    }

    /** Keeps the ingredient stacks in step with the fight's stock. */
    private syncInventory() {
        const inventory = this.inventory;
        for (const prep of PREP) {
            const count = this.fight.stock[prep.key];
            let slot = this.slotOf(prep.key);
            if (count <= 0) {
                if (slot >= 0) inventory[slot] = null;
                continue;
            }
            if (slot < 0) {
                slot = inventory.findIndex((item) => !item);
                if (slot < 0) continue;
                const action = prep.key === "arder" || prep.key === "musca" ? "Grind" : null;
                inventory[slot] = new PrepItem(prep.key, prep.obj, prep.name, action);
            }
            (inventory[slot] as PrepItem).quantity = count;
        }
        this.fight.pestle = this.slotOf("pestle") >= 0;
        this.fight.wallPickaxe = this.slotOf("pickaxe") >= 0;
    }

    private pickaxe(): PickaxeTier {
        const names = [...this.inventory, ...Object.values(this.player.equipment ?? {})].map((item) => String((item as Item | null)?.itemName ?? "").toLowerCase());
        if (names.some((n) => n.startsWith("crystal pickaxe"))) return "crystal";
        if (names.some((n) => /^(dragon|infernal|3rd age|corrupted) pickaxe/.test(n))) return "dragon";
        if (names.some((n) => n.startsWith("rune pickaxe"))) return "rune";
        if (names.some((n) => n.endsWith("pickaxe"))) return "iron";
        return "none";
    }

    // ---- brewing ----

    private pick(kind: Mushroom): number {
        if (!this.hasRoom(kind)) return this.full();
        this.anim("seq.human_pickupfloor");
        return this.fight.pick(kind);
    }

    private grind(kind: Mushroom) {
        const powder = kind === "arder" ? "arderPowder" : "muscaPowder";
        if (!this.hasRoom(powder, kind)) {
            this.full();
            return;
        }
        if (this.fight.grind(kind)) this.anim(PLAYER_SEQ.grind);
        this.syncInventory();
    }

    private takeTool(tool: keyof typeof TOOLS): number {
        if (this.slotOf(tool) >= 0) return 0;
        const slot = this.inventory.findIndex((item) => !item);
        if (slot < 0) return this.full();
        this.inventory[slot] = new PrepItem(tool, TOOLS[tool].obj, TOOLS[tool].name, null);
        this.anim("seq.human_pickuptable");
        this.fight.takeTool(tool);
        return 0;
    }

    private mine(middle: Tile) {
        let first = true;
        this.errand(middle, 1, () => {
            if (!this.hasRoom("salt")) return this.full();
            if (first) this.fight.startMining();
            first = false;
            const tier = this.pickaxe();
            if (tier !== "none") this.anim(PLAYER_SEQ.mine[tier]);
            return this.fight.mine(tier);
        });
    }

    private fill(i: number): number {
        const before = this.fight.vats[i].arderPowder + this.fight.vats[i].muscaPowder + this.fight.vats[i].salt;
        this.fight.fillVat(i);
        const vat = this.fight.vats[i];
        if (vat.arderPowder + vat.muscaPowder + vat.salt > before || vat.stage === "fermenting") this.anim(PLAYER_SEQ.fill);
        return 0;
    }

    private collect(i: number): number {
        if (!this.hasRoom("poison")) return this.full();
        this.anim("seq.human_pickuptable");
        this.fight.collectVat(i);
        return 0;
    }

    private feed() {
        this.errands.start({
            at: toTrainer(BOSS_SW),
            size: SIZE,
            act: () => {
                if (this.fight.phase !== "asleep") return 0;
                this.anim("seq.human_pickuptable");
                this.fight.feed();
                return 0;
            },
        });
    }

    // ---- each tick ----

    protected step() {
        this.errands.tick();
        if (this.fight.started && !this.bossBar) {
            this.region.setBoss(this.boss);
            this.bossBar = true;
        }
        this.fight.tick();
        if (this.fight.dead && !this.wasDead) this.player.interruptCombat();
        this.wasDead = this.fight.dead;
        this.syncInventory();
        this.syncCones();
        this.syncOrbs();
        this.syncPools();
        for (const e of this.bridge.apply(this.fx.drain())) this.handle(e);
    }

    private handle(e: FxEvent) {
        if (e.kind !== "loc-anim") return;
        const index = EYE_SEQS.indexOf(e.seq as (typeof EYE_SEQS)[number]);
        if (index >= 0) void this.eyes.get(e.part)?.playAnimation(1 + index);
    }

    private showGazeEye(opened: boolean) {
        if (opened && !this.gazeEye) {
            this.gazeEye = new UseMob(this.region, toTrainer(BOSS_SW), {
                name: "Duke Sucellus",
                size: SIZE,
                option: () => null,
                use: () => {},
                model: () => `model:${EYE_MODEL}`,
                pose: () => 0,
                rotation: FACE_SOUTH,
                noOutline: true,
                passable: true,
            });
            this.region.addMob(this.gazeEye);
        } else if (!opened && this.gazeEye) {
            this.region.removeMob(this.gazeEye);
            this.gazeEye = null;
        }
    }

    /** The extremities' gaze: a cone npc on the corridor wall for its few ticks. */
    private syncCones() {
        const live = new Set<string>();
        for (const cone of this.fight.cones) {
            const key = `${cone.side}:${cone.base}:${cone.spawned}`;
            live.add(key);
            if (this.cones.has(key)) continue;
            const at = toTrainer(tile(CONE_X[cone.side], cone.base));
            const mob = new PropMob(this.region, at, { name: "Extremity", npc: CONE_NPCS[cone.cone - 1], seqs: [], size: CONE_SIZE });
            const face = CONE_FACE[cone.side];
            mob.setRotationImmediate(facing(at, CONE_SIZE, tile(CONE_X[cone.side] + face.dx, cone.base + face.dz)));
            this.cones.set(key, mob);
            this.region.addMob(mob);
        }
        for (const [key, mob] of [...this.cones]) {
            if (live.has(key)) continue;
            this.region.removeMob(mob);
            this.cones.delete(key);
        }
    }

    private syncOrbs() {
        for (const orb of this.fight.orbs) {
            const at = toTrainer(orb.at);
            const mob = this.orbs.get(orb);
            if (mob) {
                if (mob.location.x !== at.x || mob.location.y !== at.y) mob.glide(at);
                continue;
            }
            const created = new PropMob(this.region, at, { name: "Orb", npc: "npc.toa_het_orb", seqs: HET_ORB_SEQS, size: 1, idle: HET_ORB_SEQS[0] });
            this.orbs.set(orb, created);
            this.region.addMob(created);
        }
        for (const [orb, mob] of [...this.orbs]) {
            if (this.fight.orbs.includes(orb as never)) continue;
            this.region.removeMob(mob);
            this.orbs.delete(orb);
        }
    }

    private syncPools() {
        for (const key of this.fight.pools.keys()) {
            if (this.pools.has(key)) continue;
            const [x, z] = key.split(",").map(Number);
            const mob = new UseMob(this.region, toTrainer(tile(x, z)), {
                name: "Bile",
                size: 1,
                option: () => null,
                use: () => {},
                model: () => "loc.olm_acid_pool",
                noOutline: true,
                passable: true,
            });
            this.pools.set(key, mob);
            this.region.addMob(mob);
        }
        for (const [key, mob] of [...this.pools]) {
            if (this.fight.pools.has(key)) continue;
            this.region.removeMob(mob);
            this.pools.delete(key);
        }
    }

    /** Seconds since he woke, for the kill time; the last kill's while he lies dead. */
    get killSeconds(): number {
        if (this.fight.dead) return this.fight.lastKillTicks * 0.6;
        return this.fight.started ? (this.fight.ticks - this.fight.startedAt) * 0.6 : 0;
    }
}

/**
 * The Ghorrock Prison asylum (region 12132): brew arder-musca poison past the extremities, falling ice and
 * venting floor while Duke sleeps, feed it to him, then fight him at his alcove between the pillars.
 */
export class DukeRegion extends RoomRegion {
    controller: DukeController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly mode: DukeMode = "normal",
        /** Starts him awake, for practising the fight alone. */
        readonly skipPrep = false,
    ) {
        super(loadouts, "duke", mode === "awakened" ? "Duke Sucellus (awakened)" : "Duke Sucellus");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new DukeController(this, player, this.seed, this.mode);
        this.addEntity(this.controller);
        const rules = MODES[this.mode];
        if (this.skipPrep) {
            const fight = this.controller.fight;
            fight.meter = rules.meter - rules.poisonFill;
            fight.stock.poison = 1;
            fight.feed();
            player.setLocation(toTrainer(SKIP_PREP_START));
            return;
        }
        this.controller.fx.message(
            `${this.mode === "awakened" ? "Awakened Duke Sucellus" : "Duke Sucellus"}: ${rules.hitpoints} hitpoints, needs ${Math.ceil(rules.meter / rules.poisonFill)} arder-musca poisons to wake. Drop a few supplies first: mushrooms, salt, powder, the pestle and the poison need room.`,
            "ff981f",
        );
    }
}

