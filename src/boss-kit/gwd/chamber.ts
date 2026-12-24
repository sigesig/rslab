import { Collision, Player, Random, Unit, Weapon } from "osrs-sdk";
import type { Loadout, Location } from "osrs-sdk";
import { Protection, SimNpc } from "../../core/actors";
import type { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { Projanim } from "../../core/projanims";
import { shotTiming } from "./timing";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { LocOps, besideFootprint } from "../LocOp";
import { chat } from "../../app/chat";
import { sfx } from "../sfx";

/**
 * One npc of a god's chamber: the general or a bodyguard, by its wiki infobox (stats, bonuses, attack speed) and
 * the server's spawn tile. [attack] runs one attack through the chamber's helpers; false holds it.
 */
export interface GwdMember extends Omit<MonsterSpec, "attack" | "regenTicks"> {
    role: "general" | "bodyguard";
    hitpoints: number;
    /** Region-local spawn tile (x east, z north) of its south-west corner. */
    spawn: Tile;
    /** Where it comes back on a respawn, when that isn't always [spawn]. */
    respawn?: (random: Rng) => Tile;
    /** Ticks its death animation runs (cache seq length); the engine default is 4. */
    deathTicks?: number;
    /** Counts as a demon for demonbane weapons (K'ril and his bodyguards). */
    demon?: boolean;
    attack: (chamber: GwdController, mob: GwdMob) => boolean;
}

/**
 * How a practice run ends: with the general (bodyguards then stand down), with the whole room dead, or never (a trip:
 * the general and any dead bodyguards come back [GWD_RESPAWN_TICKS] after the general dies, as on the live game).
 */
export type GwdFinish = "general" | "room" | "trip";

/**
 * Wiki infobox: generals respawn after 150 ticks, with their dead bodyguards. The count starts when the body is
 * gone: Graardor's is removed 8 ticks into his death and he is back 149 later (packet captures by Scim.GG).
 */
export const GWD_RESPAWN_TICKS = 150;

/** "This altar can only be used once every 10 minutes and only while the player isn't in combat." */
const ALTAR_COOLDOWN_TICKS = 1000;
/** Tiles up the altars' body and the big doors reach (cache models), for clicking them. */
const ALTAR_TALL = 2;
const DOOR_TALL = 2.5;
/** Guess: out of combat once nothing has hit you and you've hit nothing for 10 seconds. */
const OUT_OF_COMBAT_TICKS = 17;

export interface GwdAltar {
    name: string;
    /** Region-local south-west tile and footprint of the map's altar loc (it stays drawn by the map). */
    x: number;
    z: number;
    width: number;
    height: number;
}

export interface GwdDoor {
    /** The door's map tile and the tile just inside the chamber the player walks to (and starts a first kill on). */
    at: Tile;
    inside: Tile;
}

export interface GwdChamber {
    /** Key of the boss's rooms.ts scene. */
    room: string;
    title: string;
    members: readonly GwdMember[];
    altar: GwdAltar;
    door: GwdDoor;
    /** The most ticks after the general that dead bodyguards come back on a respawn (they come together). */
    bodyguardLag?: number;
    /** Where a "next kill" starts: inside, waiting for the respawn (defaults to the door's inside tile). */
    waitTile?: Tile;
    /** Runs once the controller is built, for a chamber's own rules (Kree'arra's flyers refuse melee). */
    setup?: (chamber: GwdController) => void;
}

export interface GwdRules {
    finish: GwdFinish;
    /** Ticks before anyone appears: 0 for a first kill (they're in the room), more to wait inside for a respawn. */
    spawnDelay: number;
}

/** Makes [weapon] land min..max on a successful accuracy roll (Zilyana's 10-20 magic, Graardor's 15-35 slam). */
export function rangeHit<T extends Weapon>(weapon: T, min: number, max: number): T {
    weapon._calculateHitDamage = function (this: T) {
        this.lastHitHit = true;
        return min + Math.floor(Random.get() * (max - min + 1));
    };
    weapon._maxHit = () => max;
    return weapon;
}

/** A chamber npc: an ordinary monster whose death animation runs its cache length. */
export class GwdMob extends MonsterMob {
    constructor(
        region: RoomRegion,
        npc: SimNpc,
        readonly member: GwdMember,
        spec: MonsterSpec,
    ) {
        super(region, toTrainer(npc.tile), npc, spec);
    }

    /** The room's npcs walk through and stand on each other (captured at Graardor; the wiki stacks the other rooms' too). */
    override get consumesSpace() {
        return false;
    }

    /** Taking no space, only this keeps it from stepping onto the player it fights: it stops beside them. */
    override getNextMovementStep() {
        const target = this.aggro as Unit;
        const covers = (x: number, y: number) => Collision.collisionMath(x, y, this.size, target.location.x, target.location.y, target.size);
        const step = super.getNextMovementStep();
        return covers(step.dx, step.dy) && !covers(this.location.x, this.location.y) ? { dx: this.location.x, dy: this.location.y } : step;
    }

    override get deathAnimationLength() {
        return this.member?.deathTicks ?? 4;
    }

    get isDemon() {
        return this.member?.demon === true;
    }
}

interface Slot {
    readonly member: GwdMember;
    npc: SimNpc;
    mob: GwdMob | null;
    diedAt: number;
}

export interface ShotOptions {
    seq: Gameval;
    /** The travelling spotanim. */
    spot: Gameval;
    type: Projanim;
    weapon: Weapon;
    style: "range" | "magic";
    protection: Protection;
    /** A graphic on the npc as it throws, and one on you when it lands. */
    launch?: Gameval;
    impact?: Gameval;
    impactHeight?: number;
    /** The graphic on you instead of [impact] when it misses or is prayed against. */
    miss?: Gameval;
    /** A spell that fails shows only its [miss] graphic, no zero hitsplat. */
    splashes?: boolean;
    /** A cache sound on you when it lands (the cache gives most of these attacks none). */
    impactSound?: Synth;
}

/** Where a failed spell's puff shows, in 1/128ths of a tile. */
const SPLASH_HEIGHT = 124;

type Synth = Extract<Gameval, `synth.${string}`>;

/**
 * A god's chamber: the general and three bodyguards from their spawn tiles, every one of them after the player from
 * the start (they hunt the whole room), hits on their projectiles' arrival, the kill timer, the altar and door ops,
 * and the end of the run by [GwdRules.finish].
 */
export class GwdController extends MonsterRoomController {
    readonly slots: Slot[];
    readonly ops: LocOps;
    kills = 0;
    /** Kill times in ticks, from the general showing to its death. */
    readonly killTicks: number[] = [];
    /** Attacks the general made on you, and how many of them you prayed. */
    attacks = 0;
    prayed = 0;
    /** Damage that got through, by who dealt it. */
    readonly taken = new Map<string, number>();
    generalSince = -1;
    respawnAt = -1;
    lastCombat = -1_000;
    altarUsed = -1_000_000;
    private lastHp: number;
    private lastGeneralHp = 0;
    private bodyguardsAt = -1;
    /** The npc you last clicked on, while an altar or door click still has you walking. */
    private left: Unit | null = null;

    constructor(
        region: GwdRegion,
        player: Player,
        seed: number,
        readonly chamber: GwdChamber,
        readonly rules: GwdRules,
    ) {
        super(region, player, seed, chamber.title);
        this.ops = new LocOps(region, player);
        this.lastHp = player.currentStats.hitpoint;
        this.slots = chamber.members.map((member) => ({ member, npc: new SimNpc(member.npc, member.spawn, member.hitpoints), mob: null, diedAt: -1 }));
        if (rules.spawnDelay > 0) this.respawnAt = rules.spawnDelay;
        else this.spawnAll(false);
        this.placeAltar(region);
        chamber.setup?.(this);
    }

    get general(): Slot {
        return this.slots.find((s) => s.member.role === "general")!;
    }

    get bodyguards(): Slot[] {
        return this.slots.filter((s) => s.member.role === "bodyguard");
    }

    get fightTicks() {
        return this.ticks;
    }

    /** Ticks since the general showed, or null while it's waiting to respawn. */
    get killClock(): number | null {
        return this.generalSince >= 0 && this.general.npc.alive ? this.ticks - this.generalSince : null;
    }

    protected get cleared() {
        if (!this.won) return false;
        const last = Math.max(...this.slots.map((s) => s.diedAt));
        return this.ticks > last + 2;
    }

    protected override get won() {
        const general = this.general;
        switch (this.rules.finish) {
            case "general":
                return general.mob !== null && !general.npc.alive;
            case "room":
                return this.slots.every((s) => s.mob !== null && !s.npc.alive);
            default:
                return false;
        }
    }

    protected override awake(mob: MonsterMob) {
        return mob.npc.alive;
    }

    /** The altar and door still answer once the run is over. */
    override tick() {
        if (!this.done) return super.tick();
        this.ticks++;
        this.ops.tick();
    }

    protected step() {
        this.ops.tick();
        this.left = this.player.aggro ? (this.player.aggro as Unit) : this.ops.busy ? this.left : null;
        const hp = this.player.currentStats.hitpoint;
        if (hp < this.lastHp || this.player.aggro) this.lastCombat = this.ticks;
        this.lastHp = hp;
        for (const slot of this.slots) {
            if (!slot.mob || slot.npc.alive || slot.diedAt >= 0) continue;
            slot.diedAt = this.ticks;
            if (slot.member.role === "general") this.generalDied();
        }
        if (this.respawnAt >= 0 && this.ticks >= this.respawnAt) {
            this.respawnAt = -1;
            this.spawnAll(true);
        }
        if (this.bodyguardsAt >= 0 && this.ticks >= this.bodyguardsAt) {
            this.bodyguardsAt = -1;
            this.spawnBodyguards();
        }
        for (const slot of this.slots) {
            const mob = slot.mob;
            if (mob && slot.npc.alive && !mob.calm && !mob.aggro) mob.aggro = this.player;
        }
        const general = this.general.npc;
        if (general.alive && general.hp < this.lastGeneralHp) this.lastCombat = this.ticks;
        this.lastGeneralHp = general.hp;
    }

    private generalDied() {
        this.kills++;
        const ticks = this.generalSince >= 0 ? this.ticks - this.generalSince : this.ticks;
        this.killTicks.push(ticks);
        this.fx.message(`${this.general.member.name} is dead. Kill time: ${formatTicks(ticks)}.`, "00ff00");
        if (this.rules.finish === "trip") this.respawnAt = this.ticks + (this.general.member.deathTicks ?? 0) + GWD_RESPAWN_TICKS - 1;
    }

    /** Puts every npc due back on its spawn tile: all of them at the start, the general and dead bodyguards on a respawn. */
    private spawnAll(respawn: boolean) {
        this.spawn(this.general, respawn);
        this.generalSince = this.ticks;
        this.region.setBoss(this.general.mob);
        this.lastGeneralHp = this.general.npc.hp;
        const lag = respawn ? this.fx.random.nextInt((this.chamber.bodyguardLag ?? 0) + 1) : 0;
        if (lag > 0) this.bodyguardsAt = this.ticks + lag;
        else this.spawnBodyguards();
        if (respawn) this.fx.message(`${this.general.member.name} and the bodyguards are back.`, "ff981f");
    }

    private spawnBodyguards() {
        for (const slot of this.bodyguards) if (!slot.mob || !slot.npc.alive) this.spawn(slot, false);
    }

    private spawn(slot: Slot, respawn: boolean) {
        if (slot.mob) this.remove(slot.npc);
        const member = slot.member;
        slot.npc = new SimNpc(member.npc, (respawn && member.respawn?.(this.fx.random)) || member.spawn, member.hitpoints);
        slot.diedAt = -1;
        const mob = new GwdMob(this.region as RoomRegion, slot.npc, member, {
            ...member,
            regenTicks: 100,
            attack: (m) => member.attack(this, m as GwdMob),
        });
        // An npc under you stays put while your click is on it; it still does once you've left it for the altar or door.
        const stalled = (mob as unknown as { isRedXStalled(): boolean }).isRedXStalled.bind(mob);
        Object.assign(mob, { isRedXStalled: () => stalled() || (this.left === mob && this.ops.busy && mob.covers(this.player)) });
        slot.mob = this.add(mob);
        mob.aggro = this.player;
    }

    /** The general's (or a bodyguard's) swing at you beside it: lands this tick, Protect from Melee blocks it. */
    melee(mob: GwdMob, weapon: Weapon, style: "stab" | "slash" | "crush", seq: Gameval): boolean {
        if (!beside(mob, this.player)) return false;
        mob.play(seq);
        this.count(mob, "melee");
        this.took(mob, this.bridge.npcHit(mob, weapon, style, "melee", 0, 0));
        return true;
    }

    /**
     * A projectile attack the way the server sends it: [ShotOptions.type]'s projanim (start/end height, launch delay,
     * slope, start distance) and its flight time, the hit landing on the tick the projectile arrives.
     */
    shoot(mob: GwdMob, o: ShotOptions): boolean {
        const { arrive: end, ticks } = shotTiming(o.type, this.distanceTo(mob));
        mob.play(o.seq);
        if (o.launch) mob.addSpotAnim({ id: gv(o.launch), channel: "gwd" });
        this.fx.projectile(mob.npc, this.bridge.sim, o.spot, ticks, {
            start: o.type.start,
            end: o.type.end,
            delay: o.type.delay,
            angle: o.type.angle,
            progress: o.type.progress,
            travel: end - o.type.delay,
        });
        this.count(mob, o.protection);
        const prayed = this.bridge.sim.overhead === o.protection;
        this.took(mob, this.bridge.npcHit(mob, o.weapon, o.style, o.protection, 0, ticks, undefined, o.splashes));
        const landed = o.weapon.lastHitHit && !prayed;
        if (o.impactSound && (landed || !o.miss)) sfx(o.impactSound, undefined, 15, end * 20);
        const graphic = landed ? o.impact : (o.miss ?? o.impact);
        if (graphic) this.player.addSpotAnim({ id: gv(graphic), channel: "gwd-impact", delay: end, height: (graphic === o.miss ? SPLASH_HEIGHT : (o.impactHeight ?? 0)) / 128 });
        this.bridge.apply(this.fx.drain());
        return true;
    }

    /** An attack with no projectile, only a graphic on you (Zilyana's magic): the hit lands [delay] ticks later. */
    strike(mob: GwdMob, weapon: Weapon, style: "range" | "magic", protection: Protection, seq: Gameval, spot: Gameval | null, delay: number, sound?: Synth): boolean {
        mob.play(seq);
        if (sound) sfx(sound);
        if (spot) this.player.addSpotAnim({ id: gv(spot), channel: "gwd-impact" });
        this.count(mob, protection);
        this.took(mob, this.bridge.npcHit(mob, weapon, style, protection, 0, delay));
        return true;
    }

    /** Damage the attack will deal (already rolled), by who dealt it, for the death screen. */
    took(mob: GwdMob, damage: number) {
        if (damage > 0) this.taken.set(mob.member.name, (this.taken.get(mob.member.name) ?? 0) + damage);
    }

    private count(mob: GwdMob, protection: Protection) {
        if (mob.member.role !== "general") return;
        this.attacks++;
        if (this.bridge.sim.overhead === protection) this.prayed++;
    }

    /** The altar: Pray tops prayer up out of combat, once every ten minutes (wiki). */
    private placeAltar(region: GwdRegion) {
        const { altar } = this.chamber;
        const from = besideFootprint(altar.x, altar.z, altar.width, altar.height).map(toTrainer);
        const pray = () => {
            const since = this.ticks - this.altarUsed;
            if (since < ALTAR_COOLDOWN_TICKS) {
                chat.push(`You can use the altar again in ${Math.ceil(((ALTAR_COOLDOWN_TICKS - since) * 0.6) / 60)} minutes.`);
                return;
            }
            if (this.ticks - this.lastCombat < OUT_OF_COMBAT_TICKS) {
                chat.push("You can't use this altar while in combat.");
                return;
            }
            this.altarUsed = this.ticks;
            this.player.currentStats.prayer = this.player.stats.prayer;
            chat.push("You recharge your Prayer points.");
        };
        region.addMob(
            new UseMob(region, toTrainer(altar), {
                name: altar.name,
                size: altar.width,
                option: () => "Pray",
                use: () => this.ops.start(from, pray),
                model: () => null,
                clickBox: { width: altar.width, depth: altar.height, height: ALTAR_TALL },
                noOutline: true,
                passable: true,
            }),
        );
        const door = this.chamber.door;
        const northSouth = door.inside.x !== door.at.x;
        region.addMob(
            new UseMob(region, toTrainer(door.at), {
                name: "Big door",
                size: 1,
                option: () => "Open",
                use: () => this.ops.start([toTrainer(door.inside)], () => chat.push("The door only opens from outside.")),
                model: () => null,
                clickBox: northSouth ? { width: 1, depth: 3, height: DOOR_TALL, north: -1 } : { width: 3, depth: 1, height: DOOR_TALL, east: -1 },
                noOutline: true,
                passable: true,
            }),
        );
    }
}

export function formatTicks(ticks: number): string {
    const s = ticks * 0.6;
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

/** A god's chamber as a sim page: a first kill starts at the door, a next kill inside with the room about to respawn. */
export class GwdRegion extends RoomRegion {
    controller: GwdController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly chamber: GwdChamber,
        readonly rules: GwdRules,
    ) {
        super(loadouts, chamber.room, chamber.title);
    }

    protected get start(): Tile {
        return this.rules.spawnDelay > 0 ? (this.chamber.waitTile ?? this.chamber.door.inside) : this.chamber.door.inside;
    }

    protected setup(player: Player) {
        this.controller = new GwdController(this, player, this.seed, this.chamber, this.rules);
        this.addEntity(this.controller);
    }

    /** The general's mob while it's up, for the boss bar and facing. */
    get boss(): Unit | null {
        const general = this.controller?.general;
        return general?.npc.alive ? general.mob : null;
    }
}

export type { Location };
