import { LineOfSight, MagicWeapon, MeleeWeapon, Player, RangedWeapon, Settings } from "osrs-sdk";
import type { Location, Loadout } from "osrs-sdk";
import { gv } from "../../assets";
import { SimNpc } from "../../core/actors";
import { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { chat } from "../../app/chat";
import { LocOps, besideFootprint } from "../../boss-kit/LocOp";
import { toSim, toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController, magicDelay, thrownDelay } from "../../cox/sdk/MonsterRoom";
import { RegionScene } from "../../cox/sdk/RegionScene";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { applyRoomCollision } from "../../cox/sdk/mapCollision";
import type { Gameval } from "../../generated/gamevals";
import { BARROWS_NPCS, BarrowsNpcKey } from "./assets";
import { spadeDigging } from "./BarrowsItems";
import {
    AHRIM_AURA_ODDS,
    AURA_STRENGTH,
    AhrimSpell,
    BROTHERS,
    BROTHER_KEYS,
    BarrowsRun,
    BrotherKey,
    CHEST,
    CORNER_LADDERS,
    CRYPT_DRAIN_TICKS,
    CRYPT_MONSTERS,
    CRYPT_MONSTER_SPEED,
    CURSE_PERCENT,
    CryptMonster,
    DOOR_LEAVES,
    DoorLeaf,
    EFFECT_ODDS,
    HUNT_RANGE,
    LEASH_DISTANCE,
    LootItem,
    MAX_REWARD_POTENTIAL,
    MONSTER_LEVELS,
    PUZZLE_DOOR_TILES,
    Puzzle,
    ROCKFALL_MAX,
    TUNNEL_RESPAWN_TICKS,
    TUNNEL_SPAWNS,
    TunnelSpawn,
    VERAC_THROUGH_PRAYER,
    ahrimSpell,
    cryptDrain,
    dharokMax,
    doorCrossing,
    doorSide,
    doorSpawn,
    keepsChasing,
    moundAt,
    notices,
    rollPuzzle,
    strayed,
    wanderTarget,
} from "./barrows";
import { ROOMS } from "./rooms";

export type Area = "surface" | "crypt" | "tunnels";

const ROOM_OF: Record<Area, keyof typeof ROOMS> = { surface: "barrows_surface", crypt: "barrows_crypts", tunnels: "barrows_tunnels" };

/** Where the Barrows teleport puts the player: the path north of Ahrim's mound, between the six. */
export const SURFACE_START: Tile = { x: 45, z: 31 };

/** Tiles round a spot a spawn or a landing may use (server SPAWN_RADIUS, LANDING_RADIUS, MOUND_RADIUS). */
const SPAWN_RADIUS = 3;

/** How far Ahrim casts and Karil shoots from (guessed: a staff's 10 and a crossbow's 8). */
const AHRIM_REACH = 10;
const KARIL_REACH = 8;

type Synth = Extract<Gameval, `synth.${string}`>;

/** The cache projanims a brother's spell and bolt fly as (magic_spell, bolt): start/end height, delay, slope, start offset. */
const SPELL_FLIGHT = { start: 172, end: 124, delay: 51, angle: 16, progress: 64 };
const BOLT_FLIGHT = { start: 155, end: 146, delay: 41, angle: 5, progress: 11 };

const SPELL_LOOKS: Record<AhrimSpell, { anim: Gameval; cast: Gameval; travel: Gameval; impact: Gameval; sound: Synth; hitSound: Synth; drains: "attack" | "strength" | "defence" | null }> = {
    wave: { anim: "seq.human_castwave", cast: "spotanim.firewave_casting", travel: "spotanim.firewave_travel", impact: "spotanim.firewave_impact", sound: "synth.ahrim_attack", hitSound: "synth.fire_wave_all", drains: null },
    confuse: { anim: "seq.human_castconfuse", cast: "spotanim.confuse_casting", travel: "spotanim.confuse_travel", impact: "spotanim.confuse_impact", sound: "synth.confuse_cast_and_fire", hitSound: "synth.confuse_hit", drains: "attack" },
    weaken: { anim: "seq.human_castweaken", cast: "spotanim.weaken_casting", travel: "spotanim.weaken_travel", impact: "spotanim.weaken_impact", sound: "synth.weaken_cast_and_fire", hitSound: "synth.weaken_hit", drains: "strength" },
    curse: { anim: "seq.human_castcurse", cast: "spotanim.curse_casting", travel: "spotanim.curse_travel", impact: "spotanim.curse_impact", sound: "synth.curse_cast_and_fire", hitSound: "synth.curse_hit", drains: "defence" },
};

const MELEE_ANIM: Record<Exclude<BrotherKey, "ahrim" | "karil">, Gameval> = {
    dharok: "seq.barrow_dharok_crush",
    guthan: "seq.barrows_war_spear_stab",
    torag: "seq.barrow_torag_crush",
    verac: "seq.barrow_guthan_crush",
};

const SKELETONS: readonly BarrowsNpcKey[] = ["skeleton", "skeleton2", "skeletonArmed", "skeletonArmed2"];

/** Each crypt monster's look-alike cache npcs; a tunnel spawn's variant picks one. */
const LOOKS: Record<CryptMonster, readonly BarrowsNpcKey[]> = {
    skeleton: SKELETONS,
    bloodworm: ["bloodworm"],
    rat: ["rat"],
    giantRat: ["giantRat", "giantRat2", "giantRat3"],
    spider: ["spider"],
    giantSpider: ["giantSpider"],
};

/** A tunnel spawn's monster: up and wandering, or dead until [respawnAt]; [heading] is where it is wandering to. */
interface Standing {
    spawn: TunnelSpawn;
    mob: BarrowsMob | null;
    respawnAt: number;
    heading: Tile | null;
}

const NO_BONUS = { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 };

/** A brother or tunnel monster: walks the engine's way and stops once it can hit. */
class BarrowsMob extends MonsterMob {
    constructor(
        region: BarrowsRegion,
        location: Location,
        npc: SimNpc,
        spec: MonsterSpec,
        readonly look: BarrowsNpcKey,
        readonly brother: BrotherKey | null,
        readonly monster: CryptMonster | null,
        private readonly level: number,
    ) {
        super(region, location, npc, spec);
    }

    override canMove() {
        return super.canMove() && !this.hasLOS && !this.isFrozen();
    }

    override get combatLevel() {
        return this.level;
    }
}

export interface Prompt {
    text: string;
    options: { label: string; choose: () => void }[];
}

/**
 * One Barrows trip, as the server's BarrowsScript runs it: dig into a mound, search the sarcophagus to
 * wake its brother, find the hidden tunnel, cross the tunnels' doors (each may let out a monster or a
 * brother), solve the puzzle door, open the chest (the tunnel's brother comes out), loot it and leave
 * under falling rocks. The crypts drain prayer every 18 seconds.
 */
export class BarrowsController extends MonsterRoomController {
    run: BarrowsRun;
    readonly rng: Rng;
    area: Area = "surface";
    prompt: Prompt | null = null;
    puzzle: Puzzle | null = null;
    reward: LootItem[] | null = null;
    chests = 0;
    /** Ticks when the current trip started (the first dig) and ended (back on the hills with the loot). */
    startedAt = -1;
    lastRun: number | null = null;
    private readonly ops: LocOps;
    private readonly uses: UseMob[] = [];
    private brother: BarrowsMob | null = null;
    private nextCryptTick = 0;
    private promptAt: Location | null = null;
    private readonly weapons = { melee: new MeleeWeapon(), ranged: new RangedWeapon(), magic: new MagicWeapon() };
    private readonly standing: Standing[] = TUNNEL_SPAWNS.map((spawn) => ({ spawn, mob: null, respawnAt: 0, heading: null }));

    constructor(
        private readonly barrows: BarrowsRegion,
        player: Player,
        seed: number,
    ) {
        super(barrows, player, seed, "Barrows");
        this.rng = this.fx.random;
        this.run = new BarrowsRun(this.rng);
        this.ops = new LocOps(barrows, player);
        spadeDigging.dig = () => this.dig();
        this.placeUses();
    }

    protected get cleared() {
        return false;
    }

    protected override get won() {
        return this.run.looted;
    }

    get brotherOut(): BrotherKey | null {
        return this.brother?.npc.alive ? this.brother.brother : null;
    }

    protected step() {
        this.ops.tick();
        if (this.promptAt && (this.player.location.x !== this.promptAt.x || this.player.location.y !== this.promptAt.y)) this.closeModals();
        this.leash();
        this.tickStanding();
        this.cryptTick();
        this.prune();
    }

    here(): Tile {
        return toSim(this.player.location);
    }

    private closeModals() {
        this.prompt = null;
        this.puzzle = null;
        this.promptAt = null;
    }

    private open(prompt: Prompt | null, puzzle: Puzzle | null = null) {
        this.prompt = prompt;
        this.puzzle = puzzle;
        this.promptAt = { ...this.player.location };
    }

    // ---- moving between the hills, the crypts and the tunnels ----

    /** Moves the player to [area] (loading its scene) and onto [at], worked out once that area's map is in. */
    private goTo(area: Area, at: () => Tile) {
        if (area !== this.area) {
            for (const npc of [...this.mobs.keys()]) this.dropNpc(npc, area === "surface" ? null : "We'll finish this later...");
            if (this.area === "surface") this.nextCryptTick = this.ticks + CRYPT_DRAIN_TICKS;
            this.area = area;
            this.barrows.show(area);
            this.placeUses();
        }
        this.ops.cancel();
        this.closeModals();
        this.player.interruptCombat();
        this.teleport(at());
        if (area === "surface" && this.run.looted) this.finishTrip();
    }

    private dig() {
        if (this.area !== "surface") {
            chat.push("Nothing interesting happens.");
            return;
        }
        this.player.playAnimation(gv("seq.human_dig"));
        const key = moundAt(this.here());
        if (!key) {
            chat.push("Nothing interesting happens.");
            return;
        }
        if (this.startedAt < 0) this.startedAt = this.ticks;
        chat.push("You've broken into a crypt!");
        this.goTo("crypt", () => BROTHERS[key].landing);
    }

    /** Starts the page somewhere other than the hills: in a brother's crypt with him up, or in the tunnels with the other five slain. */
    begin(at: string) {
        if ((BROTHER_KEYS as readonly string[]).includes(at)) {
            const key = at as BrotherKey;
            this.startedAt = this.ticks;
            this.goTo("crypt", () => BROTHERS[key].bySarcophagus);
            this.spawnBrother(key, "You dare disturb my rest!");
        } else if (at === "tunnels") {
            for (const key of BROTHER_KEYS) if (key !== this.run.hidden) this.run.kill(key);
            this.startedAt = this.ticks;
            this.goTo("tunnels", () => this.reachableNear(CORNER_LADDERS[this.run.corner]) ?? CORNER_LADDERS[this.run.corner]);
        }
    }

    private finishTrip() {
        this.lastRun = this.startedAt >= 0 ? this.ticks - this.startedAt : null;
        if (this.lastRun !== null) chat.push(`Barrows trip done in ${(this.lastRun * 0.6).toFixed(1)}s. A new set of crypts awaits.`, "00ff00");
        this.run = new BarrowsRun(this.rng);
        this.startedAt = -1;
        this.reward = null;
        this.placeUses();
    }

    // ---- clickable scenery of the current area ----

    private placeUses() {
        for (const use of this.uses.splice(0)) this.region.removeMob(use);
        const add = (use: UseMob) => {
            this.uses.push(use);
            this.region.addMob(use);
        };
        const hitbox = (tile: Tile, name: string, options: () => { option: string; use: () => void }[]) =>
            add(
                new UseMob(this.region, toTrainer(tile), {
                    name,
                    size: 1,
                    option: () => null,
                    use: () => {},
                    options,
                    model: () => null,
                    clickHeight: 1,
                    noOutline: true,
                    passable: true,
                }),
            );
        if (this.area === "crypt") {
            for (const key of BROTHER_KEYS) {
                const { sarcophagus, stairs } = BROTHERS[key];
                const searchFrom = besideFootprint(sarcophagus.x, sarcophagus.z, sarcophagus.width, sarcophagus.height).map(toTrainer);
                const climbFrom = besideFootprint(stairs.x, stairs.z, stairs.width, stairs.height).map(toTrainer);
                for (let dx = 0; dx < sarcophagus.width; dx++)
                    for (let dz = 0; dz < sarcophagus.height; dz++)
                        hitbox({ x: sarcophagus.x + dx, z: sarcophagus.z + dz }, "Sarcophagus", () => [{ option: "Search", use: () => this.ops.start(searchFrom, () => this.search(key)) }]);
                for (let dx = 0; dx < stairs.width; dx++)
                    for (let dz = 0; dz < stairs.height; dz++)
                        hitbox({ x: stairs.x + dx, z: stairs.z + dz }, "Staircase", () => [{ option: "Climb-up", use: () => this.ops.start(climbFrom, () => this.climbUp(key)) }]);
            }
        }
        if (this.area === "tunnels") {
            for (const leaf of DOOR_LEAVES) {
                const open = () => this.ops.start([toTrainer(doorSide(leaf, this.here()))], () => this.openDoor(leaf));
                hitbox(leaf.tile, "Door", () => [{ option: "Open", use: open }]);
                const across = doorSide(leaf, leaf.angle === 0 || leaf.angle === 3 ? { x: -1, z: -1 } : { x: 99, z: 99 });
                hitbox(across, "Door", () => [{ option: "Open", use: open }]);
            }
            const ladder = CORNER_LADDERS[this.run.corner];
            add(
                new UseMob(this.region, toTrainer(ladder), {
                    name: "Ladder",
                    size: 1,
                    option: () => "Climb-up",
                    use: () => this.ops.start(besideFootprint(ladder.x, ladder.z, 1, 1).concat([ladder]).map(toTrainer), () => this.ladder()),
                    model: () => "loc.barrows_ladder",
                    noOutline: true,
                    passable: true,
                }),
            );
            const chestFrom = besideFootprint(CHEST.x, CHEST.z, CHEST.width, CHEST.height).map(toTrainer);
            add(
                new UseMob(this.region, toTrainer(CHEST), {
                    name: "Chest",
                    size: CHEST.width,
                    option: () => null,
                    use: () => {},
                    options: () =>
                        this.run.chestOpen
                            ? [
                                  { option: "Search", use: () => this.ops.start(chestFrom, () => this.searchChest()) },
                                  { option: "Close", use: () => this.ops.start(chestFrom, () => (this.run.chestOpen = false)) },
                              ]
                            : [{ option: "Open", use: () => this.ops.start(chestFrom, () => this.openChest()) }],
                    model: () => (this.run.chestOpen ? "loc.barrows_stone_chest_open" : "loc.barrows_stone_chest_closed"),
                    noOutline: true,
                }),
            );
        }
    }

    // ---- the crypts ----

    private search(key: BrotherKey) {
        if (!this.brotherOut) {
            if (key === this.run.hidden) {
                this.open({
                    text: "You've found a hidden tunnel, do you want to enter?",
                    options: [
                        { label: "Yes, I'm fearless.", choose: () => this.goTo("tunnels", () => this.reachableNear(CORNER_LADDERS[this.run.corner]) ?? CORNER_LADDERS[this.run.corner]) },
                        { label: "No way, that looks scary!", choose: () => this.closeModals() },
                    ],
                });
                return;
            }
            if (!this.run.slain.has(key)) this.spawnBrother(key, "You dare disturb my rest!");
        }
        chat.push("You don't find anything.");
    }

    private climbUp(key: BrotherKey) {
        this.goTo("surface", () => this.reachableNear(BROTHERS[key].mound) ?? BROTHERS[key].mound);
    }

    // ---- the tunnels ----

    private ladder() {
        this.goTo("crypt", () => BROTHERS[this.run.hidden].bySarcophagus);
    }

    private openDoor(leaf: DoorLeaf) {
        const here = this.here();
        if (PUZZLE_DOOR_TILES.some((t) => t.x === here.x && t.z === here.z) && !this.run.puzzleSolved) {
            chat.push("The door is locked with a strange puzzle.");
            this.open(null, rollPuzzle(this.rng));
            return;
        }
        if (this.run.shut.has(leaf.doorway)) return;
        this.teleport(doorCrossing(leaf, here));
        this.spawnFromDoor();
    }

    answer(choice: number) {
        const puzzle = this.puzzle;
        if (!puzzle) return;
        if (this.run.answer(puzzle, choice)) chat.push("You hear the doors' locking mechanism grind open.");
        else {
            chat.push("You hear the doors' locking mechanism shut down.");
            this.placeUses();
        }
        this.closeModals();
    }

    private spawnFromDoor() {
        const spawn = doorSpawn(this.rng, this.run.alive, this.brotherOut !== null, this.run.looted, this.doorMonsters());
        if (!spawn) return;
        if ("brother" in spawn) this.spawnBrother(spawn.brother, null);
        else this.spawnMonster(spawn.monster);
    }

    private openChest() {
        this.run.chestOpen = true;
        if (this.run.looted || this.run.slain.has(this.run.hidden)) return;
        if (!this.brotherOut) this.spawnBrother(this.run.hidden, "You dare steal from us!");
    }

    private searchChest() {
        if (this.run.looted) {
            chat.push("The chest is empty!");
            return;
        }
        this.reward = this.run.loot();
        this.chests++;
        chat.push(`Your Barrows chest count is: ${this.chests}.`);
    }

    closeReward() {
        this.reward = null;
    }

    private cryptTick() {
        if (this.area === "surface" || this.ticks < this.nextCryptTick) return;
        this.nextCryptTick = this.ticks + CRYPT_DRAIN_TICKS;
        const sim = this.bridge.sim;
        if (this.run.looted) {
            if (this.area !== "tunnels" || this.reward || this.puzzle || this.prompt) return;
            this.fx.spot("spotanim.rockfall", sim);
            this.fx.hazard(sim, this.rng.nextInt(ROCKFALL_MAX + 1), 0, "Rockfall");
        } else {
            sim.drain("prayer", cryptDrain(this.run.slain.size));
            chat.push("Your prayers have been drained!", "ff3045");
        }
        this.bridge.apply(this.fx.drain());
    }

    // ---- brothers and monsters ----

    private teleport(to: Tile) {
        this.player.setLocation(toTrainer(to));
        this.player.destinationLocation = toTrainer(to);
        this.player.pathTargetLocation = undefined;
    }

    /** A random walkable tile within [SPAWN_RADIUS] of [centre] that a walk from it reaches (server randomWalkableNear). */
    private reachableNear(centre: Tile, excludeCentre = false, prefer?: (at: Location) => boolean): Tile | null {
        const start = toTrainer(centre);
        const seen = new Set<string>([`${start.x},${start.y}`]);
        const queue: Location[] = [start];
        const found: Location[] = [];
        while (queue.length) {
            const at = queue.shift()!;
            if (!this.region.isMapBlocked(at.x, at.y, 1) && !(excludeCentre && at.x === start.x && at.y === start.y)) found.push(at);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const next = { x: at.x + dx, y: at.y + dy };
                const key = `${next.x},${next.y}`;
                if (seen.has(key) || Math.abs(next.x - start.x) > SPAWN_RADIUS || Math.abs(next.y - start.y) > SPAWN_RADIUS) continue;
                if (!this.region.canMapStep(at.x, at.y, 1, dx, dy)) continue;
                seen.add(key);
                queue.push(next);
            }
        }
        const preferred = prefer ? found.filter(prefer) : found;
        const pool = preferred.length ? preferred : found;
        return pool.length ? toSim(this.rng.pick(pool)) : null;
    }

    /** Whether an npc at [from] gets next to the player by stepping straight at them (npcs don't path round a sarcophagus). */
    private chasesPlayer(from: Location): boolean {
        const to = this.player.location;
        let { x, y } = from;
        for (let steps = 0; steps < SPAWN_RADIUS * 3; steps++) {
            if (Math.abs(to.x - x) + Math.abs(to.y - y) <= 1) return true;
            const dx = Math.sign(to.x - x);
            const dy = Math.sign(to.y - y);
            const open = (sx: number, sy: number) => (sx !== 0 || sy !== 0) && this.region.canMapStep(x, y, 1, sx, sy) && !this.region.isMapBlocked(x + sx, y + sy, 1);
            const [sx, sy] = open(dx, dy) ? [dx, dy] : open(dx, 0) ? [dx, 0] : open(0, dy) ? [0, dy] : [0, 0];
            if (sx === 0 && sy === 0) return false;
            if (x + sx === to.x && y + sy === to.y) return true;
            x += sx;
            y += sy;
        }
        return false;
    }

    private spawnBrother(key: BrotherKey, shout: string | null) {
        const b = BROTHERS[key];
        const at = this.reachableNear(this.here(), true, (t) => this.chasesPlayer(t)) ?? this.here();
        const npc = new SimNpc(key, at, b.hp);
        const mob: BarrowsMob = new BarrowsMob(
            this.barrows,
            toTrainer(at),
            npc,
            {
                name: b.name,
                npc: BARROWS_NPCS[key].npc,
                seqs: BARROWS_NPCS[key].seqs,
                size: 1,
                stats: b.stats,
                bonuses: { attack: b.bonuses.attack, defence: b.bonuses.defence, other: { meleeStrength: b.bonuses.strength, rangedStrength: b.bonuses.rangedStrength, magicDamage: 1, prayer: 0 } },
                attackSpeed: b.attackSpeed,
                reach: key === "ahrim" ? AHRIM_REACH : key === "karil" ? KARIL_REACH : 1,
                idle: BARROWS_NPCS[key].seqs[0],
                walk: BARROWS_NPCS[key].seqs[1],
                death: "seq.human_death",
                regenTicks: 100,
                attack: () => this.brotherAttack(mob, key),
                hit: (rolled) => this.onHit(mob, rolled),
            },
            key,
            key,
            null,
            b.level,
        );
        this.add(mob);
        mob.aggro = this.player;
        this.brother = mob;
        if (shout) mob.setOverheadText(shout);
    }

    private spawnMonster(kind: CryptMonster) {
        const at = this.reachableNear(this.here(), true, (t) => this.chasesPlayer(t)) ?? this.here();
        this.add(this.monster(kind, this.rng.pick(LOOKS[kind]), at)).aggro = this.player;
    }

    private monster(kind: CryptMonster, look: BarrowsNpcKey, at: Tile): BarrowsMob {
        const spec = CRYPT_MONSTERS[kind];
        const style = look === "skeletonArmed" || look === "skeletonArmed2" ? "slash" : spec.style;
        const npc = new SimNpc(kind, at, spec.hp);
        const seqs = BARROWS_NPCS[look].seqs;
        const mob: BarrowsMob = new BarrowsMob(
            this.barrows,
            toTrainer(at),
            npc,
            {
                name: spec.name,
                npc: BARROWS_NPCS[look].npc,
                seqs,
                size: spec.size ?? 1,
                stats: { ...spec.stats, range: 1, magic: 1 },
                bonuses: { attack: NO_BONUS, defence: spec.defence, other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 } },
                attackSpeed: CRYPT_MONSTER_SPEED,
                reach: 1,
                idle: seqs[0],
                walk: seqs[1],
                death: seqs[2],
                regenTicks: 100,
                attack: () => {
                    if (!beside(mob, this.player)) return false;
                    mob.play(seqs[3]);
                    this.bridge.npcHit(mob, fixedMax(this.weapons.melee, spec.maxHit), style, "melee", 0);
                    this.bridge.apply(this.fx.drain());
                    return true;
                },
                hit: (rolled) => this.onHit(mob, rolled),
            },
            look,
            null,
            kind,
            MONSTER_LEVELS[kind],
        );
        return mob;
    }

    // ---- the tunnels' own monsters ----

    private standingOf(mob: MonsterMob): Standing | undefined {
        return this.standing.find((s) => s.mob === mob);
    }

    private doorMonsters(): number {
        return [...this.mobs.values()].filter((mob) => !this.standingOf(mob)).length;
    }

    /** Wakes a tunnel monster that sees the player close by; it turns back once the player is past its chase range. */
    protected override awake(mob: MonsterMob): boolean {
        const standing = this.standingOf(mob);
        if (!standing) return true;
        const player = this.here();
        if (!keepsChasing(standing.spawn.tile, player)) return false;
        if (mob.aggro || this.player.aggro === mob) return true;
        return notices(toSim(mob.location), player) && LineOfSight.mobHasLineOfSightOfPlayer(this.region, this.player, mob.location.x, mob.location.y, mob.size, HUNT_RANGE, true);
    }

    /** Respawns the tunnels' monsters, walks idle ones round their spawn and takes those who gave up a chase home. */
    private tickStanding() {
        for (const standing of this.standing) {
            const mob = standing.mob;
            if (mob && !mob.npc.alive) {
                standing.mob = null;
                standing.heading = null;
                standing.respawnAt = this.ticks + TUNNEL_RESPAWN_TICKS;
                continue;
            }
            if (!mob) {
                if (this.area === "tunnels" && this.ticks >= standing.respawnAt && this.free(standing.spawn.tile, CRYPT_MONSTERS[standing.spawn.monster].size ?? 1, null)) {
                    const { monster, variant, tile } = standing.spawn;
                    standing.mob = this.add(this.monster(monster, LOOKS[monster][variant], tile));
                }
                continue;
            }
            if (mob.aggro) {
                standing.heading = null;
                continue;
            }
            if (strayed(standing.spawn.tile, mob.npc.tile)) standing.heading = standing.spawn.tile;
            standing.heading ??= wanderTarget(this.rng, standing.spawn.tile);
            if (standing.heading && !this.stepToward(mob, standing.heading)) standing.heading = null;
        }
    }

    /** Whether [size] tiles from [at] (south-west corner) are open floor with no other npc on them. */
    private free(at: Tile, size: number, except: MonsterMob | null): boolean {
        const loc = toTrainer(at);
        if (this.region.isMapBlocked(loc.x, loc.y, size)) return false;
        for (const other of this.mobs.values()) {
            if (other === except || !other.npc.alive) continue;
            const o = other.location;
            const overlapX = loc.x < o.x + other.size && o.x < loc.x + size;
            const overlapY = loc.y - size < o.y && o.y - other.size < loc.y;
            if (overlapX && overlapY) return false;
        }
        const p = this.player.location;
        return !(p.x >= loc.x && p.x < loc.x + size && p.y <= loc.y && p.y > loc.y - size);
    }

    /** One step of an idle walk towards [to], diagonal first (npcs don't path); false once there or stuck. */
    private stepToward(mob: BarrowsMob, to: Tile): boolean {
        const at = mob.npc.tile;
        const dx = Math.sign(to.x - at.x);
        const dz = Math.sign(to.z - at.z);
        if (dx === 0 && dz === 0) return false;
        const from = toTrainer(at);
        for (const [sx, sz] of [[dx, dz], [dx, 0], [0, dz]]) {
            if (sx === 0 && sz === 0) continue;
            const next = { x: at.x + sx, z: at.z + sz };
            if (!this.region.canMapStep(from.x, from.y, mob.size, sx, -sz) || !this.free(next, mob.size, mob)) continue;
            mob.npc.tile = next;
            return true;
        }
        return false;
    }

    private onHit(mob: BarrowsMob, rolled: number): number {
        const npc = mob.npc;
        const dealt = Math.min(npc.hp, rolled);
        npc.hp -= dealt;
        if (npc.hp <= 0) {
            if (mob.brother) this.run.kill(mob.brother);
            else if (mob.monster) this.run.kill(mob.monster);
            if (mob === this.brother) this.brother = null;
        }
        return dealt;
    }

    private brotherAttack(mob: BarrowsMob, key: BrotherKey): boolean {
        const sim = this.bridge.sim;
        const effect = this.rng.nextInt(EFFECT_ODDS) === 0;
        if (key === "ahrim") this.ahrim(mob);
        else if (key === "karil") this.karil(mob, effect);
        else {
            if (!beside(mob, this.player)) return false;
            mob.play(MELEE_ANIM[key]);
            const b = BROTHERS[key];
            if (key === "verac" && effect) {
                const rolled = this.rng.nextInt(b.maxHit + 1);
                this.fx.spot("spotanim.barrows_verac_desolation", sim);
                this.fx.hazard(sim, sim.protects("melee") ? Math.floor(rolled * VERAC_THROUGH_PRAYER) : rolled, 1, "Verac the Defiled", "melee");
            } else {
                const max = key === "dharok" ? dharokMax(mob.npc.hp, mob.npc.maxHp, b.maxHit) : b.maxHit;
                const weapon = fixedMax(this.weapons.melee, max);
                const dealt = this.bridge.npcHit(mob, weapon, b.melee ?? "crush", "melee", 0);
                if (effect && key === "guthan" && dealt > 0) {
                    this.fx.spot("spotanim.barrows_guthan_effect", sim);
                    this.fx.later(1, () => {
                        if (mob.npc.alive) {
                            mob.npc.heal(dealt);
                            mob.syncHitpoints();
                        }
                    });
                }
                if (effect && key === "torag" && rollLanded(weapon)) {
                    this.fx.spot("spotanim.barrows_torag_effect", sim);
                    this.fx.later(1, () => (this.player.currentStats.run -= Math.floor(this.player.currentStats.run / 5)));
                }
            }
        }
        this.bridge.apply(this.fx.drain());
        return true;
    }

    private ahrim(mob: BarrowsMob) {
        const spell = ahrimSpell(this.rng);
        const blighted = this.rng.nextInt(AHRIM_AURA_ODDS) === 0;
        const look = SPELL_LOOKS[spell];
        const sim = this.bridge.sim;
        const delay = magicDelay(this.distanceTo(mob));
        mob.play(look.anim);
        this.fx.sound(look.sound, mob.npc);
        this.fx.spot(look.cast, mob.npc.tile, 92);
        this.fx.projectile(mob.npc, sim, look.travel, delay, { ...SPELL_FLIGHT, travel: Math.max(10, 10 * this.distanceTo(mob) - 5) });
        const weapon = fixedMax(this.weapons.magic, BROTHERS.ahrim.maxHit);
        this.bridge.npcHit(mob, weapon, "magic", "magic", 0, delay);
        const landed = rollLanded(weapon);
        this.fx.later(delay, () => {
            if (!landed) {
                this.fx.spot("spotanim.failedspell_impact", sim, 124);
                this.fx.sound("synth.spellfail");
                return;
            }
            this.fx.sound(look.hitSound);
            this.fx.spot(blighted ? "spotanim.barrows_ahirm_blighted_aura" : look.impact, sim, blighted ? 92 : 124);
            if (look.drains) sim.drain(look.drains, Math.max(1, Math.floor((this.player.stats[look.drains] * CURSE_PERCENT) / 100)));
            if (blighted) sim.drain("strength", AURA_STRENGTH);
        });
    }

    private karil(mob: BarrowsMob, tainted: boolean) {
        const sim = this.bridge.sim;
        const delay = thrownDelay(this.distanceTo(mob));
        mob.play("seq.barrows_repeating_crossbow_fire");
        this.fx.projectile(mob.npc, sim, "spotanim.crossbowbolt_travel", delay, { ...BOLT_FLIGHT, travel: 5 + 5 * this.distanceTo(mob) });
        const weapon = fixedMax(this.weapons.ranged, BROTHERS.karil.maxHit);
        this.bridge.npcHit(mob, weapon, "range", "missiles", 0, delay);
        if (!tainted || !rollLanded(weapon)) return;
        this.fx.later(delay, () => {
            this.fx.spot("spotanim.barrows_karil_tainted_shot", sim, 96);
            this.player.currentStats.agility -= Math.floor(this.player.currentStats.agility / 5);
        });
    }

    // ---- housekeeping ----

    private dropNpc(npc: SimNpc, message: string | null) {
        const mob = this.mobs.get(npc) as BarrowsMob | undefined;
        if (!mob) return;
        if (mob.brother && npc.alive && message) chat.push(message);
        if (mob === this.brother) this.brother = null;
        const standing = this.standingOf(mob);
        if (standing) {
            standing.mob = null;
            standing.heading = null;
        }
        this.remove(npc);
    }

    /** Monsters left this far behind go away; a brother says he'll finish this later (server presence hook). */
    private leash() {
        for (const [npc, mob] of [...this.mobs]) {
            if (npc.alive && !this.standingOf(mob) && this.distanceTo(mob) >= LEASH_DISTANCE) this.dropNpc(npc, "We'll finish this later...");
        }
    }

    private prune() {
        for (const [npc, mob] of [...this.mobs]) {
            if (npc.alive || this.region.mobs.includes(mob)) continue;
            this.mobs.delete(npc);
            if (mob === this.brother) this.brother = null;
        }
    }

    /** Percentage of the most the chest can pay out (the in-game overlay's rewards potential). */
    get potentialPercent(): number {
        return Math.floor((this.run.potential * 100) / MAX_REWARD_POTENTIAL);
    }
}

/** The Barrows: the hills, the six crypts and the tunnels, swapped in place as the player goes down and up. */
export class BarrowsRegion extends RoomRegion {
    controller: BarrowsController | null = null;
    area: Area = "surface";
    private scene: RegionScene | null = null;

    constructor(
        loadouts: Loadout[],
        seed?: number,
        private readonly at?: string,
    ) {
        super(loadouts, ROOM_OF.surface, "Barrows");
        if (seed !== undefined) this.seed = seed >>> 0;
    }

    protected get start(): Tile {
        return SURFACE_START;
    }

    protected override get groundRoom(): string {
        return ROOM_OF[this.area];
    }

    protected override get groundRooms(): readonly string[] {
        return Object.values(ROOM_OF);
    }

    protected setup(player: Player) {
        this.area = "surface";
        this.scene = (this.entities.find((e) => e instanceof RegionScene) as RegionScene | undefined) ?? null;
        this.controller = new BarrowsController(this, player, this.seed);
        this.addEntity(this.controller);
        if (this.at) this.controller.begin(this.at);
    }

    /** Loads [area]'s cache scene and collision in place of the current one. */
    show(area: Area) {
        this.area = area;
        this.swim = applyRoomCollision(this, ROOM_OF[area]);
        if (!Settings.use3dView) return;
        if (this.scene) this.removeEntity(this.scene);
        this.scene = new RegionScene(this, `room:${ROOM_OF[area]}`);
        this.addEntity(this.scene);
    }
}

/** The accuracy roll of the hit just rolled: Torag's and Karil's effects need only that, so prayer doesn't stop them. */
const rollLanded = (weapon: object): boolean => (weapon as { lastHitHit?: boolean }).lastHitHit !== false;
