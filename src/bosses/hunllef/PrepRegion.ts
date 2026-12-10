import { ControlPanelController, MagicWeapon, MeleeWeapon, Player, RangedWeapon, Region, Settings, Trainer } from "osrs-sdk";
import type { Item, Location } from "osrs-sdk";
import { Rng } from "../../core/rng";
import { SimNpc } from "../../core/actors";
import { chat } from "../../app/chat";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { COLLISION } from "../../generated/collision";
import { MAZE_LOCS, MazeLoc } from "../../generated/gauntlet";
import { Errands } from "../../cox/sdk/Errand";
import { MonsterMob, beside, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController, magicDelay, thrownDelay } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob, UseMobSpec } from "../../cox/sdk/UseMob";
import { locFacing, locFront } from "../../cox/sdk/coords";
import { snapshot } from "../../cox/sdk/RaidCarry";
import { Tile } from "../../core/tile";
import { KitPlayer } from "../../boss-kit/BaseKit";
import { MONSTERS, NODE_LOCS as RESOURCE_LOCS } from "./assets";
import { MODES, Mode } from "./hunllef";
import {
    BOSS_INDEX,
    EDGES,
    Edge,
    Layout,
    MAZE_TILES,
    MazeRoom,
    MonsterKind,
    ROOM_TILES,
    RESOURCE_SIZE,
    ResourceKind,
    RoomContents,
    CHARGES,
    edgeOf,
    generateContents,
    generateLayout,
    mazeTile,
    neighbour,
    rotate,
    roomAt,
    turnLoc,
    turnWalls,
} from "./maze";
import { BARRIER_MODEL, FURNITURE, Furniture, LIGHTS, NODE_LOCS } from "./mazeLocs";
import { GATHER, GATHER_CYCLE, PREP_TICKS, PrepItem, PrepLoot, STACKABLE, STARTING_KIT, TOOLS, cook, fillVials, timerWarning } from "./prep";
import { PrepThing, Sceptre, bagOf, holds, makePrepItem, prepItemOf, prepUse } from "./PrepItems";
import { templateRoom } from "./rooms";
import { MazeRoomScene } from "./MazeScene";
/** Where prepped gear waits for the boss page (sessionStorage), and the page address that reads it. */
export const GAUNTLET_CARRY_KEY = "gauntlet-carry";

const LAST = MAZE_TILES - 1;
/** Maze tiles (x east, z north from the maze's south-west corner) to trainer tiles (y south) and back. */
const toTrainer = (t: Tile): Location => ({ x: t.x, y: LAST - t.z });
const toMaze = (l: Location): Tile => ({ x: l.x, z: LAST - l.y });

/** The player enters at this template tile of the start room (server GauntletMode.ENTER_OFFSET). */
const ENTER_TILE: Tile = { x: 11, z: 10 };

type Style = "stab" | "slash" | "crush" | "magic" | "range";

interface MonsterStats {
    hp: number;
    /** Attack, strength, defence, ranged, magic. */
    levels: [number, number, number, number, number];
    /** The bonus of its one attack style (all defensive bonuses are 0). */
    bonus: number;
    max: number;
    style: Style;
    size: number;
}

const m = (hp: number, levels: MonsterStats["levels"], bonus: number, max: number, style: Style, size: number): MonsterStats => ({ hp, levels, bonus, max, style, size });

/**
 * Wiki infoboxes (July 2026 values; the rev 236 cache predates them). Sizes from the cache. All attack
 * every 4 ticks; protection prayers block them fully.
 */
const MONSTER_STATS: Record<Mode, Record<MonsterKind, MonsterStats>> = {
    normal: {
        rat: m(12, [28, 32, 4, 1, 6], 0, 4, "crush", 2),
        spider: m(12, [32, 26, 4, 1, 4], 0, 4, "stab", 1),
        bat: m(12, [24, 68, 4, 1, 2], 0, 8, "slash", 2),
        unicorn: m(38, [50, 48, 18, 1, 24], 0, 6, "stab", 2),
        scorpion: m(38, [48, 106, 18, 1, 18], 0, 11, "slash", 2),
        wolf: m(38, [106, 66, 18, 1, 22], 0, 8, "crush", 2),
        bear: m(100, [98, 98, 98, 98, 98], 54, 28, "slash", 3),
        dragon: m(100, [98, 98, 98, 98, 98], 54, 28, "magic", 4),
        dark_beast: m(100, [98, 98, 98, 98, 98], 54, 28, "range", 3),
    },
    corrupted: {
        rat: m(12, [42, 48, 4, 1, 6], 0, 14, "crush", 2),
        spider: m(12, [48, 39, 4, 1, 4], 0, 5, "stab", 1),
        bat: m(12, [36, 102, 4, 1, 2], 0, 11, "slash", 2),
        unicorn: m(38, [75, 72, 18, 1, 24], 0, 17, "stab", 2),
        scorpion: m(38, [72, 159, 18, 1, 18], 0, 17, "slash", 2),
        wolf: m(38, [159, 99, 18, 1, 22], 0, 19, "crush", 2),
        bear: m(100, [147, 147, 98, 147, 98], 81, 48, "slash", 3),
        dragon: m(100, [147, 147, 98, 147, 98], 146, 48, "magic", 4),
        dark_beast: m(100, [147, 147, 98, 147, 98], 81, 48, "range", 3),
    },
};

const NAMES: Record<MonsterKind, [string, string]> = {
    rat: ["Crystalline Rat", "Corrupted Rat"],
    spider: ["Crystalline Spider", "Corrupted Spider"],
    bat: ["Crystalline Bat", "Corrupted Bat"],
    unicorn: ["Crystalline Unicorn", "Corrupted Unicorn"],
    scorpion: ["Crystalline Scorpion", "Corrupted Scorpion"],
    wolf: ["Crystalline Wolf", "Corrupted Wolf"],
    bear: ["Crystalline Bear", "Corrupted Bear"],
    dragon: ["Crystalline Dragon", "Corrupted Dragon"],
    dark_beast: ["Crystalline Dark Beast", "Corrupted Dark Beast"],
};

/** Ranged demi-bosses attack from 10 tiles (server DEMI_AP_RANGE). */
const DEMI_REACH = 10;
const ATTACK_SPEED = 4;
/** Ticks per raw paddlefish on the range, and per vial at the pump (server delay 2). */
const COOK_TICKS = 4;
const PUMP_TICKS = 2;

const GATHER_SEQS: Record<ResourceKind, [Gameval, Gameval]> = {
    deposit: ["seq.human_mining_crystal_pickaxe", "seq.human_mining_gauntlet_pickaxe_hm"],
    phren: ["seq.human_woodcutting_crystal_axe", "seq.human_woodcutting_gauntlet_axe_hm"],
    fishing: ["seq.human_harpoon_crystal", "seq.human_harpoon_gauntlet_hm"],
    grym: ["seq.picking_low", "seq.picking_low"],
    linum: ["seq.picking_low", "seq.picking_low"],
};

const RESOURCE_NAMES: Record<ResourceKind, string> = {
    deposit: "Crystal Deposit",
    phren: "Phren Roots",
    fishing: "Fishing Spot",
    grym: "Grym Root",
    linum: "Linum Tirinum",
};

/** Stations read only from their front (cache access flags: the notice boards). */
const FRONT_ONLY: ReadonlySet<Furniture> = new Set(["recipes", "egniol"]);
/** The stations' names (wiki scenery infoboxes). */
const FURNITURE_NAMES: Record<Furniture, string> = {
    bowl: "Singing Bowl",
    tools: "Tool Storage",
    recipes: "Crystal Singing Recipes",
    egniol: "Egniol Potions",
    range: "Range",
    pump: "Water Pump",
    exit: "Teleport Platform",
    barrier: "Barrier",
};

/**
 * Where a demi-boss's projectile leaves it and lands, in cache units above the floor (cache projanim
 * crystal_dragon_magic and crystal_dark_beast_ranged): the dragon breathes from low down, not from
 * three quarters of its height as the engine would place it.
 */
const PROJECTILE_HEIGHTS = { magic: { start: 58, end: 104, delay: 51, angle: 12, progress: 128 }, range: { start: 76, end: 94, delay: 36, angle: 8, progress: 128 } } as const;

const MELEE: readonly Style[] = ["stab", "slash", "crush"];

/** A Gauntlet monster: holds still once it can hit you from where it stands (ranged demi-bosses keep their distance). */
class PrepMonster extends MonsterMob {
    override canMove() {
        return super.canMove() && !this.hasLOS && !this.isFrozen();
    }
}

/** The player of a prep run: ground items stack into the pack and stay on the floor when it is full. */
class PrepPlayer extends KitPlayer {
    constructor(
        region: Region,
        location: Location,
        readonly mode: Mode,
    ) {
        super(region, location);
    }

    override takeSeekingItem() {
        const item = this.seekingItem;
        if (!item || item.groundLocation.x !== this.location.x || item.groundLocation.y !== this.location.y) return;
        this.seekingItem = null as unknown as Item;
        const key = prepItemOf(item, this.mode);
        const bag = bagOf(this, this.mode);
        const stackable = key !== null && STACKABLE.has(key);
        const count = stackable ? (item.quantity ?? 1) : 1;
        if (key === null ? this.openInventorySlots().length === 0 : !bag.fits(key, count)) {
            chat.push("You don't have enough inventory space.");
            return;
        }
        this.region.removeGroundItem(item, this.location.x, this.location.y);
        if (stackable) bag.add(key, count);
        else this.inventory[this.openInventorySlots()[0]] = item;
    }
}

/** One gathering node in a lit room: charges left and its spent look. */
interface Resource {
    kind: ResourceKind;
    at: Location;
    charges: number;
}

class PrepController extends MonsterRoomController {
    readonly layout: Layout;
    readonly contents: Map<number, RoomContents>;
    readonly revealed = new Set<number>();
    /** Lit corridor strips, `room index:edge`. */
    private readonly lit = new Set<string>();
    readonly loot: PrepLoot;
    readonly errands: Errands;
    readonly suffix: "" | "_hm";
    ticksLeft: number;
    /** The singing bowl's menu is open (the player stands at the bowl). */
    singing = false;
    private bowlAt: Location | null = null;
    private nextGather = 0;
    private leaving = false;
    private readonly kinds = new Map<MonsterMob, MonsterKind>();
    private readonly weapons = new Map<MonsterKind, MeleeWeapon | MagicWeapon | RangedWeapon>();
    private selectedAt: Location | null = null;
    /** A yes/no question the overlay shows (the barrier's and the platform's warnings). */
    confirm: { title: string; yes: string; run: () => void; at: Location } | null = null;

    constructor(
        readonly prep: PrepRegion,
        player: Player,
        seed: number,
        readonly mode: Mode,
    ) {
        super(prep, player, seed, MODES[mode].name);
        const rng = new Rng(seed ^ 0x5bd1e995);
        this.layout = generateLayout(rng);
        this.contents = generateContents(this.layout, mode === "corrupted", rng);
        this.loot = new PrepLoot(rng);
        this.errands = new Errands(prep, player);
        this.suffix = mode === "corrupted" ? "_hm" : "";
        this.ticksLeft = PREP_TICKS[mode];
        prepUse.mode = mode;
        prepUse.clear();
        prepUse.teleport = () => this.teleport();
        prepUse.escape = () => this.leave();
        for (const kind of Object.keys(MONSTER_STATS[mode]) as MonsterKind[]) {
            const s = MONSTER_STATS[mode][kind];
            this.weapons.set(kind, fixedMax(s.style === "magic" ? new MagicWeapon() : s.style === "range" ? new RangedWeapon() : new MeleeWeapon(), s.max));
        }
    }

    get startRoom(): MazeRoom {
        return this.layout.rooms[this.layout.startIndex];
    }

    get bossRoom(): MazeRoom {
        return this.layout.rooms[BOSS_INDEX];
    }

    get enter(): Location {
        return toTrainer(mazeTile(this.startRoom, ENTER_TILE.x, ENTER_TILE.z));
    }

    start() {
        this.reveal(this.bossRoom);
        this.reveal(this.startRoom);
        this.lightCorridor(this.startRoom, this.bossRoom);
        const minutes = PREP_TICKS[this.mode] / 100;
        chat.push(`You enter ${this.mode === "corrupted" ? "the Corrupted Gauntlet" : "the Gauntlet"}. ${minutes === 10 ? "10:00" : "7:30"} to prepare, then the Hunllef.`, "ff981f");
        chat.push("Light the nodes on a room's walls with your sceptre to reveal the room beyond.");
    }

    protected get cleared() {
        return false;
    }

    protected override awake(mob: MonsterMob): boolean {
        const here = roomAt(this.layout, toMaze(this.player.location).x, toMaze(this.player.location).z);
        const at = toMaze(mob.location);
        return here !== null && here === roomAt(this.layout, at.x, at.z);
    }

    protected step() {
        if (this.leaving) return;
        if (prepUse.pending) {
            const to = this.player.destinationLocation;
            if (!this.selectedAt) this.selectedAt = to ? { ...to } : null;
            else if (to && (to.x !== this.selectedAt.x || to.y !== this.selectedAt.y)) prepUse.clear();
        } else this.selectedAt = null;
        this.errands.tick();
        if (this.singing && (!this.bowlAt || !this.besideAt(this.bowlAt, 1, 1))) this.singing = false;
        const asked = this.confirm?.at;
        if (asked && (asked.x !== this.player.location.x || asked.y !== this.player.location.y)) this.confirm = null;
        this.dropLoot();
        this.ticksLeft--;
        const warning = timerWarning(this.ticksLeft);
        if (warning) chat.push(warning, "ef1020");
        if (this.ticksLeft <= 0) {
            chat.push("Your time is up. You are pulled into the Hunllef's chamber.", "ff981f");
            this.enterBoss();
        }
    }

    private besideAt(at: Location, w: number, l: number): boolean {
        const p = this.player.location;
        const dx = Math.max(at.x - p.x, p.x - (at.x + w - 1), 0);
        const dy = Math.max(at.y - l + 1 - p.y, p.y - at.y, 0);
        return Math.max(dx, dy) <= 1;
    }

    private dropLoot() {
        for (const [npc, mob] of [...this.mobs]) {
            if (npc.alive) continue;
            const kind = this.kinds.get(mob);
            this.mobs.delete(npc);
            if (!kind) continue;
            const bag = bagOf(this.player, this.mode);
            for (const drop of this.loot.kill(kind)) {
                if (drop.item === "crystal_shard" && bag.add("crystal_shard", drop.count)) continue;
                const item = makePrepItem(drop.item, this.mode, drop.count);
                this.region.addGroundItem(this.player, item, mob.location.x, mob.location.y);
            }
        }
    }

    /** Copies a room's template in: its collision turned into place, its scene, lights, stations and contents. */
    reveal(room: MazeRoom) {
        if (this.revealed.has(room.index)) return;
        this.revealed.add(room.index);
        const template = templateRoom(room.kind, room.variant, this.mode === "corrupted");
        const data = COLLISION[template as keyof typeof COLLISION];
        this.prep.copyCollision(room, data.move, data.los);
        this.prep.addScene(room, template);
        for (const loc of MAZE_LOCS[template] ?? []) this.addLoc(room, loc);
        const contents = this.contents.get(room.index);
        if (contents) this.spawn(room, contents);
    }

    private footprint(room: MazeRoom, loc: MazeLoc) {
        const turned = turnLoc(room.rotation, loc);
        return { sw: { x: room.x * ROOM_TILES + turned.x, z: room.z * ROOM_TILES + turned.z }, w: turned.w, l: turned.l, ori: turned.ori };
    }

    private addLoc(room: MazeRoom, loc: MazeLoc) {
        const { sw, w, l, ori } = this.footprint(room, loc);
        const at = toTrainer(sw);
        const base: Omit<UseMobSpec, "name" | "option" | "use" | "model"> = {
            size: 1,
            rotation: locFacing(ori),
            shift: { x: (w - 1) / 2, y: -(l - 1) / 2 },
            passable: true,
            noOutline: true,
        };
        if (loc.loc in LIGHTS) {
            const node = (NODE_LOCS as readonly string[]).includes(loc.loc);
            const lit = () => this.isLit(room, sw);
            const target = () => {
                const next = neighbour(this.layout, room, edgeOf(sw.x, sw.z));
                return next && !this.revealed.has(next.index) && next.index !== BOSS_INDEX ? next : null;
            };
            this.region.addMob(
                new UseMob(this.region, at, {
                    ...base,
                    name: "Node",
                    option: () => (node && !lit() ? "Light" : null),
                    use: () => this.errands.start({ at, size: 1, width: w, length: l, act: () => this.lightNode(room, target()) }),
                    model: () => (lit() ? LIGHTS[loc.loc as keyof typeof LIGHTS] : loc.loc) as Gameval,
                }),
            );
            return;
        }
        const furniture = (Object.keys(FURNITURE[this.mode]) as Furniture[]).find((key) => FURNITURE[this.mode][key] === loc.loc);
        if (!furniture) return;
        const model = (furniture === "barrier" ? BARRIER_MODEL[this.mode] : loc.loc) as Gameval;
        const from = FRONT_ONLY.has(furniture) ? locFront(ori) : undefined;
        const go = (act: () => number) => () => this.errands.start({ at, size: 1, width: w, length: l, from, act });
        const options = this.stationOptions(furniture, at, w, l, go);
        this.region.addMob(
            new UseMob(this.region, at, {
                ...base,
                name: FURNITURE_NAMES[furniture],
                option: () => null,
                use: () => {},
                options: () => {
                    const pending = prepUse.pending;
                    if (pending) return [{ option: `Use ${pending.itemName} ->`, use: go(() => this.useOn(furniture, pending)) }];
                    return options;
                },
                model: () => model,
                pose: () => 1,
            }),
        );
    }

    private stationOptions(furniture: Furniture, at: Location, w: number, l: number, go: (act: () => number) => () => void) {
        switch (furniture) {
            case "bowl":
                return [
                    {
                        option: "Sing-crystal",
                        use: go(() => {
                            this.bowlAt = at;
                            this.singing = true;
                            return 0;
                        }),
                    },
                ];
            case "tools":
                return [{ option: "Take", use: go(() => this.takeTools()) }];
            case "recipes":
                return [{ option: "Read", use: go(() => this.readRecipes()) }];
            case "egniol":
                return [
                    {
                        option: "Read",
                        use: go(() => {
                            chat.push("Egniol potion: fill a vial at the water pump, add a grym leaf, then mix in crystal dust made by crushing shards with the pestle.");
                            return 0;
                        }),
                    },
                ];
            case "range":
                return [{ option: "Cook", use: go(() => this.cookOne()) }];
            case "pump":
                return [{ option: "Fill-from", use: go(() => this.pumpOne()) }];
            case "exit":
                return [
                    {
                        option: "Exit",
                        use: go(() => this.ask("Leave the Gauntlet and forfeit this run?", "Leave.", () => this.leave())),
                    },
                    { option: "Quick-exit", use: go(() => (this.leave(), 0)) },
                ];
            case "barrier":
                return [
                    {
                        option: "Pass",
                        use: go(() => this.ask("Enter the Hunllef's chamber? There is no turning back once you pass.", "Pass.", () => this.passBarrier())),
                    },
                    { option: "Quick-pass", use: go(() => this.passBarrier()) },
                ];
        }
    }

    private ask(title: string, yes: string, run: () => void): number {
        this.confirm = { title, yes, run, at: { ...this.player.location } };
        return 0;
    }

    /** Forfeits the run (the platform or an escape crystal): a fresh maze. */
    private leave(): boolean {
        if (this.leaving) return false;
        this.leaving = true;
        this.confirm = null;
        chat.push("You leave the Gauntlet. A new run starts.", "ff981f");
        this.prep.seed = (Math.random() * 2 ** 32) >>> 0;
        Trainer.reset();
        return true;
    }

    private useOn(furniture: Furniture, pending: PrepThing): number {
        prepUse.clear();
        if (furniture === "pump" && pending.key === "vial_empty") return this.pumpOne();
        if (furniture === "range" && pending.key === "raw_food") return this.cookOne();
        chat.push("Nothing interesting happens.");
        return 0;
    }

    private takeTools(): number {
        const bag = bagOf(this.player, this.mode);
        const missing = TOOLS.filter((tool) => !holds(this.player, tool, this.mode));
        if (!missing.length) {
            chat.push("You already have all the tools you need.");
            return 0;
        }
        for (const tool of missing) {
            if (!bag.add(tool, 1)) {
                chat.push("You don't have enough inventory space.");
                return 0;
            }
        }
        chat.push("You take the missing tools from the storage.");
        return 0;
    }

    private readRecipes(): number {
        chat.push("Armour: 50 shards and one each of ore, bark and linum; attuned 50 (a body 100 and two of each); perfected 100 and two of each.", "ff981f");
        chat.push("Weapons: a weapon frame; attuned 50 shards; perfected a demi-boss's spike, orb or bowstring. Vial 10 shards, crystal paddlefish 10, teleport crystal 50, escape crystal 200.");
        return 0;
    }

    private cookOne(): number {
        const bag = bagOf(this.player, this.mode);
        if (!cook(bag)) {
            chat.push("You have nothing to cook.");
            return 0;
        }
        void this.player.playAnimation(gv("seq.human_cooking"));
        chat.push("You cook the paddlefish.");
        return bag.count("raw_food") > 0 ? COOK_TICKS : 0;
    }

    private pumpOne(): number {
        const bag = bagOf(this.player, this.mode);
        if (fillVials(bag, false) === 0) {
            chat.push("You need an empty crystal vial to use the pump.");
            return 0;
        }
        chat.push("You fill a crystal vial with water.");
        return bag.count("vial_empty") > 0 ? PUMP_TICKS : 0;
    }

    private passBarrier(): number {
        this.confirm = null;
        chat.push("You pass through the barrier.", "ff981f");
        this.enterBoss();
        return 0;
    }

    /** The light strips both rooms of a corridor share (server lightCorridor). */
    private lightCorridor(a: MazeRoom, b: MazeRoom) {
        const toB = (Object.keys(EDGES) as Edge[]).find((e) => a.x + EDGES[e].dx === b.x && a.z + EDGES[e].dz === b.z);
        const toA = (Object.keys(EDGES) as Edge[]).find((e) => b.x + EDGES[e].dx === a.x && b.z + EDGES[e].dz === a.z);
        if (toB) this.lit.add(`${a.index}:${toB}`);
        if (toA) this.lit.add(`${b.index}:${toA}`);
    }

    /** Whether a light loc with its turned origin at maze tile [sw] stands in a lit strip of [room] (two tiles deep from the edge). */
    private isLit(room: MazeRoom, sw: Tile): boolean {
        const lx = sw.x - room.x * ROOM_TILES;
        const lz = sw.z - room.z * ROOM_TILES;
        const last = ROOM_TILES - 1;
        const inStrip: Record<Edge, boolean> = { west: lx <= 1, east: lx >= last - 1, south: lz <= 1, north: lz >= last - 1 };
        return (Object.keys(inStrip) as Edge[]).some((edge) => inStrip[edge] && this.lit.has(`${room.index}:${edge}`));
    }

    /** A node lit with the sceptre: the room beyond is revealed and its corridors to lit rooms light up (server GauntletNodes). */
    private lightNode(from: MazeRoom, target: MazeRoom | null): number {
        if (!holds(this.player, "sceptre", this.mode)) {
            chat.push("You need something to light the nodes with.");
            return 0;
        }
        if (!target) return 0;
        this.reveal(target);
        this.lightCorridor(from, target);
        for (const edge of Object.keys(EDGES) as Edge[]) {
            const next = neighbour(this.layout, target, edge);
            if (next && this.revealed.has(next.index) && next.index !== BOSS_INDEX && next.index !== from.index) this.lightCorridor(target, next);
        }
        chat.push("You light the nodes in the corridor to help guide the way.");
        return 0;
    }

    /** Resource nodes and monsters, each on the free tile nearest its slot (server GauntletContents.placeable). */
    private spawn(room: MazeRoom, contents: RoomContents) {
        const taken = new Set<string>();
        for (const resource of contents.resources) {
            const size = RESOURCE_SIZE[resource.kind];
            const sw = this.placeable(room, resource.tile, size, taken);
            if (sw) this.addResource(resource.kind, sw, size);
        }
        for (const monster of contents.monsters) {
            const size = MONSTER_STATS[this.mode][monster.kind].size;
            const sw = this.placeable(room, monster.tile, size, taken);
            if (sw) this.addMonster(monster.kind, sw);
        }
    }

    private placeable(room: MazeRoom, tile: Tile, size: number, taken: Set<string>): Tile | null {
        const last = ROOM_TILES - size;
        for (let radius = 0; radius < ROOM_TILES; radius++)
            for (let dx = -radius; dx <= radius; dx++)
                for (let dz = -radius; dz <= radius; dz++) {
                    if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
                    const x = tile.x + dx;
                    const z = tile.z + dz;
                    if (x < 0 || z < 0 || x > last || z > last) continue;
                    const sw = mazeTile(room, x, z, size);
                    const tiles: string[] = [];
                    let free = true;
                    for (let ox = 0; ox < size && free; ox++)
                        for (let oz = 0; oz < size && free; oz++) {
                            const key = `${sw.x + ox},${sw.z + oz}`;
                            const t = toTrainer({ x: sw.x + ox, z: sw.z + oz });
                            if (taken.has(key) || this.region.mapFlags(t.x, t.y) !== 0) free = false;
                            tiles.push(key);
                        }
                    if (!free) continue;
                    for (const key of tiles) taken.add(key);
                    return sw;
                }
        return null;
    }

    private addResource(kind: ResourceKind, sw: Tile, size: number) {
        const [full, spent] = RESOURCE_LOCS[this.mode][kind] as readonly [Gameval, Gameval];
        const at = toTrainer({ x: sw.x, z: sw.z + size - 1 });
        const node: Resource = { kind, at, charges: CHARGES[kind] };
        for (let ox = 0; ox < size; ox++) for (let oz = 0; oz < size; oz++) this.prep.block(toTrainer({ x: sw.x + ox, z: sw.z + oz }));
        const gather = () => this.errands.start({ at, size, act: this.gatherer(node) });
        this.region.addMob(
            new UseMob(this.region, at, {
                name: RESOURCE_NAMES[kind],
                size,
                passable: true,
                noOutline: true,
                rotation: (-this.fx.random.nextInt(4) * Math.PI) / 2,
                option: () => null,
                use: () => {},
                options: () => {
                    if (node.charges <= 0) return [];
                    const pending = prepUse.pending;
                    if (pending)
                        return [
                            {
                                option: `Use ${pending.itemName} ->`,
                                use: () =>
                                    this.errands.start({
                                        at,
                                        size,
                                        act: () => {
                                            prepUse.clear();
                                            if (kind === "fishing" && pending.key === "vial_empty") {
                                                if (fillVials(bagOf(this.player, this.mode), true) > 0) chat.push("You fill the crystal vials with water.");
                                            } else chat.push("Nothing interesting happens.");
                                            return 0;
                                        },
                                    }),
                            },
                        ];
                    return [{ option: GATHER[kind].option, use: gather }];
                },
                model: () => (node.charges > 0 ? full : spent),
                pose: () => (node.charges > 0 && kind === "fishing" ? 1 : 0),
            }),
        );
    }

    /** Gathering from [node]: a pull every 3 ticks while the player stays (server GauntletGathering). */
    private gatherer(node: Resource): () => number {
        const g = GATHER[node.kind];
        const seq = GATHER_SEQS[node.kind][this.mode === "corrupted" ? 1 : 0];
        let started = false;
        return () => {
            if (node.charges <= 0) return 0;
            if (!started) {
                if (g.tool && !holds(this.player, g.tool, this.mode)) {
                    chat.push(`You need a ${g.tool} to do that.`);
                    return 0;
                }
                started = true;
                chat.push(g.start);
                void this.player.playAnimation(gv(seq));
                return Math.max(1, this.nextGather - this.ticks);
            }
            const bag = bagOf(this.player, this.mode);
            if (!bag.add(g.product, 1)) {
                chat.push(g.full);
                return 0;
            }
            const shards = this.loot.gatherShards();
            if (shards > 0 && bag.add("crystal_shard", shards)) chat.push(`You find ${shards} ${this.mode === "corrupted" ? "corrupted" : "crystal"} shards.`);
            node.charges--;
            this.nextGather = this.ticks + GATHER_CYCLE;
            if (node.charges <= 0) {
                chat.push(g.last);
                return 0;
            }
            void this.player.playAnimation(gv(seq));
            return GATHER_CYCLE;
        };
    }

    private addMonster(kind: MonsterKind, sw: Tile) {
        const s = MONSTER_STATS[this.mode][kind];
        const { npcs, seqs } = MONSTERS[kind];
        const at = toTrainer({ x: sw.x, z: sw.z + s.size - 1 });
        const sim = new SimNpc(kind, toSimTile(at), s.hp);
        const [attack, strength, defence, range, magic] = s.levels;
        const bonus = { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 };
        const style = s.style;
        const mob = new PrepMonster(this.region, at, sim, {
            name: NAMES[kind][this.mode === "corrupted" ? 1 : 0],
            npc: npcs[this.mode === "corrupted" ? 1 : 0],
            seqs,
            size: s.size,
            stats: { attack, strength, defence, range, magic },
            bonuses: {
                attack: { ...bonus, [style]: s.bonus },
                defence: bonus,
                other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0 },
            },
            attackSpeed: ATTACK_SPEED,
            reach: MELEE.includes(style) ? 1 : DEMI_REACH,
            idle: seqs[0],
            walk: seqs[1],
            death: seqs[3],
            regenTicks: 100,
            attack: (self) => this.attack(self, kind),
        });
        this.kinds.set(mob, kind);
        this.add(mob);
    }

    private attack(mob: MonsterMob, kind: MonsterKind): boolean {
        const s = MONSTER_STATS[this.mode][kind];
        const weapon = this.weapons.get(kind)!;
        const seq = MONSTERS[kind].seqs[2];
        if (MELEE.includes(s.style)) {
            if (!beside(mob, this.player)) return false;
            mob.play(seq);
            this.bridge.npcHit(mob, weapon, s.style, "melee", 0);
            return true;
        }
        const distance = this.distanceTo(mob);
        mob.play(seq);
        const centre = toSimTile({ x: mob.location.x + (mob.size - 1) / 2, y: mob.location.y - (mob.size - 1) / 2 });
        if (s.style === "magic") {
            const delay = magicDelay(distance);
            this.fx.projectile(centre, this.bridge.sim, `spotanim.crystal_dragon_magic_travel${this.suffix}` as Gameval, delay, { ...PROJECTILE_HEIGHTS.magic, travel: 20 + 3 * distance });
            this.fx.later(delay, () => this.fx.spot(`spotanim.crystal_dragon_magic_impact${this.suffix}` as Gameval, this.bridge.sim));
            this.bridge.npcHit(mob, weapon, "magic", "magic", 0, delay);
        } else {
            const delay = thrownDelay(distance);
            this.fx.projectile(centre, this.bridge.sim, `spotanim.crystal_dark_beast_range_travel${this.suffix}` as Gameval, delay, { ...PROJECTILE_HEIGHTS.range, travel: 20 + 3 * distance });
            this.bridge.npcHit(mob, weapon, "range", "missiles", 0, delay);
        }
        this.bridge.apply(this.fx.drain());
        return true;
    }

    /** The teleport crystal: back to the start room (wiki). */
    private teleport(): boolean {
        if (this.leaving) return false;
        const at = toMaze(this.player.location);
        if (roomAt(this.layout, at.x, at.z) === this.startRoom) {
            chat.push("You don't need to use that in this room.");
            return false;
        }
        this.errands.cancel();
        this.player.interruptCombat();
        const to = this.enter;
        this.player.setLocation(to);
        this.player.destinationLocation = to;
        this.player.pathTargetLocation = undefined;
        void this.player.playAnimation(gv("seq.human_castteleport"));
        this.fx.spot("spotanim.teleport_casting" as Gameval, toSimTile(to));
        this.bridge.apply(this.fx.drain());
        chat.push("The crystal takes you back to the starting room.");
        return true;
    }

    /** Leaves for the Hunllef's page with everything made, worn and carried (and how the player is). */
    enterBoss() {
        if (this.leaving) return;
        this.leaving = true;
        this.errands.cancel();
        prepUse.clear();
        sessionStorage.setItem(GAUNTLET_CARRY_KEY, JSON.stringify(snapshot(this.player, this.ticks)));
        const params = new URLSearchParams(window.location.search);
        params.delete("prep");
        params.set("mode", this.mode);
        params.set("from", "prep");
        window.setTimeout(() => {
            window.location.search = params.toString();
        }, 1200);
    }

    get litRooms(): number {
        return this.revealed.size - 2;
    }

    /** The items the panel shows, with how many the player holds. */
    count(item: PrepItem): number {
        return bagOf(this.player, this.mode).count(item);
    }
}

/** Sim tiles for the room logic use the 64-tile convention of the cox bridge; only differences matter to it. */
const toSimTile = (l: Location): Tile => ({ x: l.x, z: 63 - l.y });

/**
 * The Gauntlet's prep phase: a 7x7 maze of 16x16 rooms on one 112x112 grid, dark until a node is lit.
 * The start room (bowl, tools, range, pump) sits beside the boss room; the barrier leads to the Hunllef.
 */
export class PrepRegion extends RoomRegion {
    controller: PrepController | null = null;
    private move = new Uint8Array(MAZE_TILES * MAZE_TILES);
    private los = new Uint8Array(MAZE_TILES * MAZE_TILES);

    constructor(readonly mode: Mode) {
        super([], templateRoom("start", 0, mode === "corrupted"), `${MODES[mode].name}: preparation`);
    }

    override get width() {
        return MAZE_TILES;
    }

    override get height() {
        return MAZE_TILES;
    }

    override groundHeight() {
        return 0;
    }

    protected get start(): Tile {
        return { x: 0, z: 0 };
    }

    protected setup() {}

    override initialiseRegion() {
        chat.clear();
        this.move = new Uint8Array(MAZE_TILES * MAZE_TILES).fill(Region.MAP_FULL);
        this.los = new Uint8Array(MAZE_TILES * MAZE_TILES).fill(Region.MAP_FULL);
        this.setMapCollision(this.move, this.los);
        const player = new PrepPlayer(this, { x: 0, y: 0 }, this.mode);
        this.addPlayer(player);
        this.controller = new PrepController(this, player, this.seed, this.mode);
        const enter = this.controller.enter;
        player.setLocation(enter);
        player.destinationLocation = enter;
        const inventory: (Item | null)[] = new Array(28).fill(null);
        STARTING_KIT.forEach((item, i) => (inventory[i] = makePrepItem(item, this.mode)));
        player.setUnitOptions({ equipment: { weapon: new Sceptre(this.mode) } as never, inventory: inventory as Item[] });
        this.addEntity(this.controller);
        this.controller.start();
        ControlPanelController.controller.setActiveControl("INVENTORY");
        return { player };
    }

    /** Writes a room's template collision into the maze, turned with the room. */
    copyCollision(room: MazeRoom, move: readonly string[], los: readonly string[]) {
        const write = (grid: Uint8Array, rows: readonly string[]) =>
            rows.forEach((row, tz) => {
                for (let tx = 0; tx < row.length; tx++) {
                    const turned = rotate(room.rotation, tx, tz);
                    const at = toTrainer({ x: room.x * ROOM_TILES + turned.x, z: room.z * ROOM_TILES + turned.z });
                    grid[at.y * MAZE_TILES + at.x] = turnWalls(parseInt(row[tx], 32), room.rotation);
                }
            });
        write(this.move, move);
        write(this.los, los);
    }

    /** A resource node's tile: solid, as the server's node locs are. */
    block(at: Location) {
        this.move[at.y * MAZE_TILES + at.x] |= Region.MAP_FULL;
    }

    addScene(room: MazeRoom, template: string) {
        if (Settings.use3dView) this.addEntity(new MazeRoomScene(this, room, template));
    }
}
