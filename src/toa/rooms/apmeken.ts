import { CombatStyle, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { ToaScaling } from "../scaling.js";

/**
 * The Path of Apmeken: eight waves of Ba-Ba's baboons, each kind weak to one style, while Apmeken's
 * Sight warns of a roof support to repair or a vent to neutralise. Port of apmeken/puzzle/*.kt,
 * checked against the wiki. Tiles are region-local (region 15186, plane 0).
 */

export type BaboonKind = "brawler" | "thrower" | "mage" | "shaman" | "volatile" | "cursed" | "thrall";

export interface BaboonType {
    readonly kind: BaboonKind;
    readonly npc: string;
    readonly large: boolean;
    readonly hitpoints: number;
    /** Max hit before raid-level scaling, or 0 for baboons that don't attack. */
    readonly maxHit: number;
}

const BABOON = (kind: BaboonKind, npc: string, large: boolean, hitpoints: number, maxHit: number): BaboonType => ({ kind, npc, large, hitpoints, maxHit });

/** Hitpoints from the cache (they don't scale with raid level), max hits from the wiki. */
export const BABOONS = {
    brawlerSmall: BABOON("brawler", "npc.toa_path_apmeken_baboon_melee_1", false, 25, 5),
    brawlerLarge: BABOON("brawler", "npc.toa_path_apmeken_baboon_melee_2", true, 30, 7),
    throwerSmall: BABOON("thrower", "npc.toa_path_apmeken_baboon_ranged_1", false, 30, 5),
    throwerLarge: BABOON("thrower", "npc.toa_path_apmeken_baboon_ranged_2", true, 35, 7),
    mageSmall: BABOON("mage", "npc.toa_path_apmeken_baboon_magic_1", false, 20, 5),
    mageLarge: BABOON("mage", "npc.toa_path_apmeken_baboon_magic_2", true, 25, 7),
    shaman: BABOON("shaman", "npc.toa_path_apmeken_baboon_shaman", false, 40, 7),
    volatile: BABOON("volatile", "npc.toa_path_apmeken_baboon_zombie", false, 8, 0),
    cursed: BABOON("cursed", "npc.toa_path_apmeken_baboon_cursed", false, 20, 0),
    thrall: BABOON("thrall", "npc.toa_path_apmeken_baboon_thrall", false, 2, 5),
} as const;
type BaboonKey = keyof typeof BABOONS;

/**
 * The style that always lands the attacker's max hit (wiki: brawlers to magic, throwers to melee,
 * mages to ranged). Ranged always maxes the specialists too (wiki strategies); thralls have nothing.
 */
export const WEAK_TO: Record<BaboonKind, CombatStyle | null> = {
    brawler: "magic",
    thrower: "melee",
    mage: "ranged",
    shaman: "ranged",
    volatile: "ranged",
    cursed: "ranged",
    thrall: null,
};

interface WaveDef {
    readonly fixed: readonly BaboonKey[];
    readonly specials: number;
}
const WAVE = (fixed: BaboonKey[], specials = 0): WaveDef => ({ fixed, specials });
export const WAVES: readonly WaveDef[] = [
    WAVE(["brawlerSmall", "brawlerSmall", "shaman"]),
    WAVE(["throwerSmall", "throwerSmall", "volatile"]),
    WAVE(["mageSmall", "mageSmall", "cursed"]),
    WAVE(["throwerLarge", "throwerLarge"], 3),
    WAVE(["mageLarge", "mageLarge", "shaman"], 2),
    WAVE(["brawlerLarge", "brawlerLarge", "shaman"], 2),
    WAVE(["brawlerLarge", "throwerLarge", "shaman", "cursed", "cursed"]),
    WAVE(["shaman", "volatile", "volatile"], 2),
];
const GROUP_EXTRA: readonly BaboonKey[] = ["brawlerSmall", "brawlerSmall", "throwerSmall", "brawlerLarge", "mageLarge", "throwerLarge", "mageLarge", "cursed"];
const SPECIALS: readonly BaboonKey[] = ["shaman", "volatile", "cursed"];

export const CHALLENGE_MIN = tile(21, 19);
export const CHALLENGE_MAX = tile(43, 45);
export const BABOON_SPAWNS: readonly Tile[] = [tile(24, 40), tile(32, 40), tile(40, 40), tile(24, 24), tile(32, 24), tile(40, 24)];
export const VENTS: readonly Tile[] = [tile(24, 36), tile(40, 36), tile(40, 28), tile(24, 28)];
/** Roof supports (3x3 locs, south-west tile) and the tile in front of each. */
export const SUPPORTS: readonly Tile[] = [tile(27, 41), tile(35, 41), tile(27, 21), tile(35, 21)];
export const SUPPORT_FRONTS: readonly Tile[] = [tile(28, 40), tile(36, 40), tile(28, 24), tile(36, 24)];
const AVOID = new Set([...VENTS, ...SUPPORT_FRONTS].map(tileKey));
const CENTRE_Z = 32;

const FIRST_WAVE = 16;
const POLL = 2;
const THRESHOLD = 2;
const LAST_THRESHOLD = 3;
const SPAWN_IDLE = 2;
const THRALL_CAP = range(4, 5);
const SUMMON_RADIUS = 3;
const THRALL_DRAIN = 2;
const EXPLODE_ANIM = 2;
const EXPLODE_AT = 4;
const EXPLOSION = 14;
const EXPLOSION_SPREAD = 2;
const POOL_TICKS = 30;
const POOL_TRAIL = 2;
const POOL_DAMAGE = 6;
const POOL_SPREAD = 2;
const WANDER_DELAY = 3;
const WANDER_RANGE = 8;
const PAUSE_ODDS = 12;

export type IssueKind = "roof" | "vents";
const GRANT_DELAY = 2;
const FIRST_ISSUE = 30;
export const ISSUE_WINDOW = 20;
const MAX_REQUIRED = 4;
const FAILURE_DAMAGE = 22;
const ISSUE_GAPS = [30, 26, 26];
const ROOF_MARK_HEIGHT = 96;
const VENT_MARK_HEIGHT = 46;
const SHAKE_TICKS = 4;
export const POTION_STACK = 100;

export const MESSAGES = {
    sightGranted: "You have been granted Apmeken's Sight.",
    roofIssue: "You sense an issue with the roof supports.",
    ventIssue: "You sense some strange fumes coming from holes in the floor.",
    roofRepaired: "You repair the damaged roof support.",
    ventNeutralised: "You neutralise the fumes coming from the hole.",
    roofSuccess: "Apmeken's Sight guides you into repairing the roof supports.",
    ventSuccess: "Apmeken's Sight guides you into neutralising some dangerous fumes.",
    roofFailure: "Damaged roof supports cause some debris to fall on you!",
    ventFailure: "The fumes filling the room suddenly ignite!",
    roofWrong: "Some debris falls on you! The roof support clearly didn't need repairing.",
    ventWrong: "Some toxic fumes errupt out of the hole! There was clearly nothing to neutralise.",
    roofDone: "This roof support has already been repaired.",
    ventDone: "This vent has already been neutralised.",
    needHammer: "You need a hammer to repair this roof support.",
    takeHammer: "You take a hammer.",
    takePotions: "You take some potions.",
    noSpace: "You need more space in your inventory to do that.",
    nothingHappens: "You pour the potion on the floor, but nothing happens.",
    venom: "You have been poisoned by venom!",
} as const;

/** The player's inventory as the room needs it: crate hammers and neutralising potions. */
export interface ApmekenPack {
    /** A hammer or dragon warhammer on the player. */
    canRepair(): boolean;
    addHammer(): boolean;
    /** Takes one plain hammer back; false when there is none. */
    takeHammer(): boolean;
    potions(): number;
    /** Adds up to [amount] potions to the stack; returns how many fit. */
    addPotions(amount: number): number;
    takePotion(): boolean;
    /** Removes every potion; returns how many. */
    clearPotions(): number;
}

export interface Baboon {
    readonly npc: SimNpc;
    readonly type: BaboonType;
    activeAt: number;
    owner: Baboon | null;
    thralls: number;
    thrallCap: number;
    armedAt: number;
    destination: Tile | null;
    readonly trail: Tile[];
}

interface Issue {
    readonly kind: IssueKind;
    readonly deadline: number;
    readonly required: number;
    readonly done: Set<number>;
}

const inChallenge = (t: Tile) => t.x >= CHALLENGE_MIN.x && t.x <= CHALLENGE_MAX.x && t.z >= CHALLENGE_MIN.z && t.z <= CHALLENGE_MAX.z;

export class ApmekenPuzzle {
    started = false;
    complete = false;
    ticks = 0;
    wave = 0;
    readonly baboons: Baboon[] = [];
    readonly pools = new Map<string, { loc: SimLoc; expires: number }>();
    /** Roof supports shaking after a failed repair, until the tick in the value. */
    readonly shaking = new Map<number, number>();
    issue: Issue | null = null;
    sight = false;
    /** Hammers the crates handed out, taken back when the room is done. */
    crateHammers = 0;

    private startTick = 0;
    private nextIssueAt = 0;
    private issueCount = 0;

    constructor(
        private readonly fx: Fx,
        readonly scaling: ToaScaling,
        private readonly player: SimPlayer,
        /** Whether the map lets anything stand on [t]. */
        private readonly floor: (t: Tile) => boolean,
        private readonly pack: ApmekenPack,
        private readonly teamSize = 1,
    ) {}

    start() {
        if (this.started) return;
        this.started = true;
        this.startTick = this.ticks;
        this.nextIssueAt = this.ticks + FIRST_ISSUE;
        this.fx.message("Challenge started: Path of Apmeken");
    }

    open(t: Tile): boolean {
        return inChallenge(t) && this.floor(t);
    }

    get live(): Baboon[] {
        return this.baboons.filter((b) => b.npc.alive);
    }

    tick() {
        this.ticks++;
        if (!this.started || this.complete) return;
        this.tickSight();
        for (const b of this.baboons) if (!b.npc.alive && b.owner) this.release(b);
        for (let i = this.baboons.length - 1; i >= 0; i--) if (!this.baboons[i].npc.alive) this.baboons.splice(i, 1);
        this.pollWaves();
        for (const b of [...this.baboons]) {
            if (b.type.kind === "cursed" && this.ticks >= b.activeAt) this.wander(b);
            else if (b.type.kind === "volatile") this.volatile(b);
        }
        this.tickPools();
    }

    // ---- waves

    private pollWaves() {
        const elapsed = this.ticks - this.startTick;
        if (elapsed < FIRST_WAVE || elapsed % POLL !== 0) return;
        if (this.wave < WAVES.length) {
            const critical = this.live.filter((b) => b.type.kind !== "thrall").length;
            const threshold = this.wave === WAVES.length - 1 ? LAST_THRESHOLD : THRESHOLD;
            if (this.wave === 0 || critical <= threshold) this.spawnWave();
        } else if (this.live.length === 0) this.finish();
    }

    spawnWave() {
        const def = WAVES[this.wave];
        const keys: BaboonKey[] = [...def.fixed];
        if (this.teamSize > 1) keys.push(GROUP_EXTRA[this.wave]);
        this.wave++;
        for (let i = 0; i < def.specials; i++) keys.push(this.fx.random.pick(SPECIALS));
        const tiles = this.fx.random.shuffle(BABOON_SPAWNS);
        keys.forEach((key, i) => this.add(BABOONS[key], tiles[i % tiles.length], this.ticks + SPAWN_IDLE));
        this.fx.message(`Wave ${this.wave} of ${WAVES.length}.`, "ff981f");
    }

    private add(type: BaboonType, at: Tile, activeAt: number): Baboon {
        const baboon: Baboon = {
            npc: new SimNpc(type.npc, at, type.hitpoints),
            type,
            activeAt,
            owner: null,
            thralls: 0,
            thrallCap: type.kind === "shaman" ? this.fx.roll(THRALL_CAP) : 0,
            armedAt: -1,
            destination: null,
            trail: [],
        };
        this.baboons.push(baboon);
        return baboon;
    }

    /** A baboon's max hit after raid-level scaling. */
    maxHit(b: Baboon): number {
        return this.scaling.maxHit(b.type.maxHit);
    }

    /** Whether a baboon may attack yet (they stand still for two ticks after spawning). */
    awake(b: Baboon): boolean {
        return this.ticks >= b.activeAt && b.type.kind !== "cursed";
    }

    /** A shaman's turn: true when it summons a thrall instead of casting. */
    shamanSummons(b: Baboon): boolean {
        if (b.type.kind !== "shaman" || b.thralls >= b.thrallCap) return false;
        this.fx.anim(b.npc, "seq.npc_mandrill_attack_magic_02");
        b.thralls++;
        this.fx.later(1, () => {
            if (!b.npc.alive) {
                b.thralls--;
                return;
            }
            const tiles: Tile[] = [];
            for (let dx = -SUMMON_RADIUS; dx <= SUMMON_RADIUS; dx++)
                for (let dz = -SUMMON_RADIUS; dz <= SUMMON_RADIUS; dz++) {
                    const t = translate(b.npc.tile, dx, dz);
                    if ((dx || dz) && this.open(t)) tiles.push(t);
                }
            if (tiles.length === 0) {
                b.thralls--;
                return;
            }
            const thrall = this.add(BABOONS.thrall, this.fx.random.pick(tiles), this.ticks);
            thrall.owner = b;
            this.fx.spot("spotanim.nex_summon", thrall.npc.tile);
        });
        return true;
    }

    private release(thrall: Baboon) {
        if (thrall.owner) thrall.owner.thralls--;
        thrall.owner = null;
    }

    /** Prayer a baboon's landed hit drains: a shaman's whole hit, a thrall's two points a swing. */
    drainOnHit(b: Baboon, damage: number) {
        const amount = b.type.kind === "shaman" ? damage : b.type.kind === "thrall" ? THRALL_DRAIN : 0;
        if (amount > 0) this.player.drain("prayer", Math.min(amount, this.player.stats.prayer));
    }

    /** A player's hit on a baboon; returns the damage that lands. */
    hitBaboon(npc: SimNpc, damage: number): number {
        const dealt = Math.min(npc.hp, damage);
        npc.hp -= dealt;
        return dealt;
    }

    // ---- volatile and cursed baboons

    private volatile(b: Baboon) {
        if (this.ticks < b.activeAt) return;
        if (b.armedAt < 0) {
            if (chebyshev(b.npc.tile, this.player.tile) <= 1) b.armedAt = this.ticks;
            return;
        }
        const since = this.ticks - b.armedAt;
        if (since === EXPLODE_ANIM) this.fx.anim(b.npc, "seq.npc_mandrill_explode");
        if (since >= EXPLODE_AT) this.explode(b);
    }

    private explode(b: Baboon) {
        const at = b.npc.tile;
        const health = Math.max(1, b.npc.hp);
        const max = Math.max(1, b.npc.maxHp);
        b.npc.hp = 0;
        this.baboons.splice(this.baboons.indexOf(b), 1);
        for (const other of this.baboons) if (other.npc.alive && chebyshev(other.npc.tile, at) <= 1) other.npc.hp = 0;
        this.fx.spot("spotanim.spotanim_mandrill_explode", at);
        this.fx.spot("spotanim.fireblast_impact", at);
        if (chebyshev(this.player.tile, at) <= 1) {
            const roll = this.fx.roll(this.scaling.hazard(EXPLOSION, EXPLOSION_SPREAD));
            this.fx.hazard(this.player, Math.ceil((roll * health) / max), 0, "Volatile baboon");
        }
    }

    private wander(b: Baboon) {
        const here = b.npc.tile;
        b.trail.push(here);
        if (b.trail.length > POOL_TRAIL) this.dropPool(b.trail.shift()!);
        if (this.ticks < b.activeAt + WANDER_DELAY) return;
        if (!b.destination || sameTile(b.destination, here) || this.fx.random.nextInt(PAUSE_ODDS) === 0) b.destination = this.nextDestination(here);
        const goal = b.destination;
        if (!goal) return;
        const step = translate(here, Math.sign(goal.x - here.x), Math.sign(goal.z - here.z));
        const options = [step, translate(here, step.x - here.x, 0), translate(here, 0, step.z - here.z)];
        const next = options.find((t) => !sameTile(t, here) && this.open(t) && !sameTile(t, this.player.tile) && !this.occupied(t, b));
        if (next) b.npc.tile = next;
        else b.destination = null;
    }

    private occupied(t: Tile, self: Baboon): boolean {
        return this.baboons.some((o) => o !== self && o.npc.alive && sameTile(o.npc.tile, t));
    }

    private nextDestination(from: Tile): Tile | null {
        const tiles: Tile[] = [];
        for (let dx = -WANDER_RANGE; dx <= WANDER_RANGE; dx++)
            for (let dz = -WANDER_RANGE; dz <= WANDER_RANGE; dz++) {
                const t = translate(from, dx, dz);
                if (!inChallenge(t) || AVOID.has(tileKey(t)) || sameTile(t, this.player.tile)) continue;
                if (this.open(t)) tiles.push(t);
            }
        return tiles.length ? this.fx.random.pick(tiles) : null;
    }

    private dropPool(at: Tile) {
        const key = tileKey(at);
        if (AVOID.has(key) || this.pools.has(key)) return;
        this.pools.set(key, { loc: this.fx.addLoc("loc.toa_path_apmeken_venom_pool", at), expires: this.ticks + POOL_TICKS });
    }

    private tickPools() {
        for (const [key, pool] of this.pools) {
            if (pool.expires > this.ticks) continue;
            this.fx.delLoc(pool.loc);
            this.pools.delete(key);
        }
        if (!this.player.alive || !this.pools.has(tileKey(this.player.tile))) return;
        this.fx.message(MESSAGES.venom);
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(POOL_DAMAGE, POOL_SPREAD)), 0, "Venom pool");
    }

    // ---- Apmeken's Sight

    private tickSight() {
        if (!this.sight && this.ticks >= this.startTick + GRANT_DELAY) {
            this.sight = true;
            this.fx.message(MESSAGES.sightGranted, "3366ff");
            this.fx.spot("spotanim.toa_path_apmeken_gain_sight", this.player);
        }
        if (!this.issue) {
            if (this.sight && this.ticks >= this.nextIssueAt) this.raise(this.fx.random.bool() ? "roof" : "vents");
        } else if (this.ticks >= this.issue.deadline) this.resolve(this.issue);
    }

    /** Raises an issue now (the server's ::apmeken cheat; tests). */
    raise(kind: IssueKind) {
        this.issue = { kind, deadline: this.ticks + ISSUE_WINDOW, required: Math.min(MAX_REQUIRED, Math.max(1, this.teamSize)), done: new Set() };
        if (kind === "roof") {
            this.fx.message(MESSAGES.roofIssue, "a53fff");
            this.markers(SUPPORT_FRONTS, ROOF_MARK_HEIGHT);
        } else {
            this.fx.message(MESSAGES.ventIssue, "a53fff");
            this.markers(VENTS, VENT_MARK_HEIGHT);
        }
    }

    private markers(tiles: readonly Tile[], height: number) {
        for (const t of tiles)
            this.fx.spot(t.z > CENTRE_Z ? "spotanim.toa_path_apmeken_sight_warning" : "spotanim.toa_path_apmeken_sight_warning02", t, height);
    }

    private resolve(issue: Issue) {
        this.issue = null;
        this.nextIssueAt = this.ticks + ISSUE_GAPS[Math.min(this.issueCount, ISSUE_GAPS.length - 1)];
        this.issueCount++;
        const missed = Math.max(0, issue.required - issue.done.size);
        if (missed === 0) {
            this.fx.message(issue.kind === "roof" ? MESSAGES.roofSuccess : MESSAGES.ventSuccess, "3366ff");
            return;
        }
        const damage = Math.ceil((FAILURE_DAMAGE * missed) / issue.required);
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(damage, 0)), 0, "Missed repairs");
        if (issue.kind === "roof") {
            this.fx.message(MESSAGES.roofFailure, "ff3045");
            this.fx.spot("spotanim.toa_path_apmeken_rubble", this.player.tile);
            SUPPORTS.forEach((_, i) => this.shaking.set(i, this.ticks + SHAKE_TICKS));
        } else {
            this.fx.message(MESSAGES.ventFailure, "ff3045");
            for (const v of VENTS) this.fx.spot("spotanim.toa_path_apmeken_gas", v);
        }
    }

    private wrong(message: string, at: Tile, spot: string) {
        this.fx.message(message, "ff3045");
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(FAILURE_DAMAGE, 0)), 0, "Wrong repair");
        this.fx.spot(spot, at);
    }

    // ---- crates, hammers and potions

    takeHammer() {
        if (!this.pack.addHammer()) {
            this.fx.message(MESSAGES.noSpace);
            return;
        }
        this.crateHammers++;
        this.fx.message(MESSAGES.takeHammer);
    }

    takePotions() {
        if (this.pack.addPotions(POTION_STACK) === 0) {
            this.fx.message(MESSAGES.noSpace);
            return;
        }
        this.fx.message(MESSAGES.takePotions);
    }

    /** Repairs roof support [index]; returns false when the player has no hammer. */
    repair(index: number): boolean {
        if (!this.started || this.complete) return false;
        if (!this.pack.canRepair()) {
            this.fx.message(MESSAGES.needHammer);
            return false;
        }
        const issue = this.issue;
        if (!issue || issue.kind !== "roof") {
            this.wrong(MESSAGES.roofWrong, this.player.tile, "spotanim.toa_path_apmeken_rubble");
            return true;
        }
        if (issue.done.has(index)) this.fx.message(MESSAGES.roofDone);
        else {
            issue.done.add(index);
            this.fx.message(MESSAGES.roofRepaired, "229628");
        }
        return true;
    }

    /** Pours a neutralising potion where the player stands; false when they have none. */
    pour(): boolean {
        if (!this.started || this.complete || !inChallenge(this.player.tile)) return false;
        if (!this.pack.takePotion()) return false;
        const vent = VENTS.findIndex((v) => sameTile(v, this.player.tile));
        if (vent < 0) {
            this.fx.message(MESSAGES.nothingHappens);
            return true;
        }
        const issue = this.issue;
        if (!issue || issue.kind !== "vents") {
            this.wrong(MESSAGES.ventWrong, VENTS[vent], "spotanim.toa_path_apmeken_gas");
            return true;
        }
        if (issue.done.has(vent)) this.fx.message(MESSAGES.ventDone);
        else {
            issue.done.add(vent);
            this.fx.message(MESSAGES.ventNeutralised, "229628");
        }
        return true;
    }

    private finish() {
        this.complete = true;
        this.issue = null;
        for (const pool of this.pools.values()) this.fx.delLoc(pool.loc);
        this.pools.clear();
        this.pack.clearPotions();
        while (this.crateHammers > 0 && this.pack.takeHammer()) this.crateHammers--;
        this.crateHammers = 0;
        this.fx.message("Challenge complete: Path of Apmeken", "00ff00");
    }
}
