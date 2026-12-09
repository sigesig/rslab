import { ImageLoader, Item, MagicWeapon, MeleeWeapon, Pathing, Player, RangedWeapon, Region } from "osrs-sdk";
import type { ItemName, Loadout, Weapon } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { FxEvent } from "../../core/fx";
import { Tile, chebyshev, tile, tileKey } from "../../core/tile";
import { toTrainer } from "../../cox/sdk/coords";
import { Errands } from "../../cox/sdk/Errand";
import { MonsterMob, MonsterSpec } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RegionScene } from "../../cox/sdk/RegionScene";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { PropMob } from "../../boss-kit/PropMob";
import { gearOf, loadoutOf } from "../../site/gearCatalog";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { SEED_LOCS, SOUL_SEQS, TENTACLE_SEQS, WHISPERER_SEQS, whispererNpcFor } from "./assets";
import { ARENA, MODES, PILLAR_SHADOW_MODELS, PLAYER_START, SEQ, SIZE, ShotStyle, Soul, WhispererFight, WhispererMode } from "./whisperer";

const FRAGMENT_ICON = { on: `item-icons/${gv("obj.blackstone_fragment_active")}.png`, off: `item-icons/${gv("obj.blackstone_fragment")}.png` };

/** What the blackstone fragment does when used; the Whisperer's controller sets it. */
export const fragmentUse: { use: (() => void) | null } = { use: null };

/** The blackstone fragment: Activate takes the player into the Shadow Realm (when it has energy) and back out. */
export class BlackstoneFragment extends Item {
    private readonly images = { on: ImageLoader.createImage(FRAGMENT_ICON.on), off: ImageLoader.createImage(FRAGMENT_ICON.off) };

    constructor() {
        super();
        this.inventorySprite = this.images.off;
        this.defaultAction = "Activate";
    }

    override get itemName(): ItemName {
        return "Blackstone fragment" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.blackstone_fragment");
    }

    override get inventoryImage() {
        return FRAGMENT_ICON.off;
    }

    override get hasInventoryLeftClick() {
        return true;
    }

    override inventoryLeftClick() {
        fragmentUse.use?.();
    }

    override contextActions(player: Player) {
        return super.contextActions(player).filter((option) => option.text[0].text !== "Drop ");
    }

    /** Lit while it has the energy to take the player in. */
    light(lit: boolean) {
        this.inventorySprite = lit ? this.images.on : this.images.off;
    }
}

const FRAGMENT_IDS = new Set([gv("obj.blackstone_fragment"), gv("obj.blackstone_fragment_active")]);

/** The wiki's best magic setup (gear.ts, max) as the sim's own kit. */
function simKit(): Loadout {
    const setup = gearOf("whisperer").find((s) => s.key === "max-shadow");
    if (!setup) throw new Error("whisperer gear.ts has no max-shadow setup");
    return { ...loadoutOf(setup), name: "Tumeken's shadow + Ancestral" };
}

export const WHISPERER_LOADOUTS = (): Loadout[] => [simKit()];

/** Infobox (post-quest and awakened share the bonuses): +140 melee, +190 magic, +160 ranged attack; magic defence +10. */
const BONUSES = {
    attack: { stab: 140, slash: 140, crush: 140, magic: 190, range: 160 },
    defence: { stab: 180, slash: 300, crush: 220, magic: 10, range: 300 },
    other: { meleeStrength: 30, rangedStrength: 70, magicDamage: 58, prayer: 0 },
};

const LEVELS: Record<WhispererMode, { attack: number; strength: number; defence: number; range: number; magic: number }> = {
    normal: { attack: 280, strength: 280, defence: 250, range: 180, magic: 180 },
    awakened: { attack: 378, strength: 378, defence: 300, range: 243, magic: 225 },
};

const COLUMN_MAX_HP = 60;
const SOUL_GONE_TICKS = 6;

/** Engine rotation for a size-[size] unit at trainer [at] to face the centre of [target]. */
function facing(at: { x: number; y: number }, size: number, target: Tile): number {
    const t = toTrainer(target);
    return -Pathing.angle(at.x + size / 2, at.y - size / 2, t.x + 0.5, t.y - 0.5);
}

/** Her cache scene in one realm, drawn only while the player is in that realm. */
class RealmScene extends RegionScene {
    constructor(
        region: Region,
        sceneId: string,
        private readonly shown: () => boolean,
    ) {
        super(region, sceneId);
    }

    override visible() {
        return this.shown();
    }
}

/** The Whisperer: moved by the fight logic, the Odd Figure until disturbed, frozen only by the fight's rules. */
class WhispererMob extends MonsterMob {
    /** Which of her npc bundles is drawn: the one holding the sequence she last started (see WHISPERER_GROUPS). */
    shownNpc: Gameval = "npc.whisperer";

    constructor(
        region: Region,
        location: { x: number; y: number },
        private readonly fight: WhispererFight,
        spec: MonsterSpec,
    ) {
        super(region, location, fight.boss, spec);
    }

    override mobName() {
        return this.fight?.phase === "dormant" ? "Odd Figure" : super.mobName();
    }

    override freeze(ticks: number) {
        this.fight.freezeBoss(ticks);
    }

    override play(seq: string) {
        this.shownNpc = whispererNpcFor(seq) ?? this.shownNpc;
        super.play(seq);
    }

    /** Her death sequence lives in another npc bundle: swap to it before the engine starts it. */
    override dead() {
        this.shownNpc = whispererNpcFor(SEQ.death) ?? this.shownNpc;
        this.invalidateModel();
        super.dead();
    }

    override canMove() {
        return false;
    }
}

class WhispererController extends MonsterRoomController {
    readonly fight: WhispererFight;
    readonly boss: WhispererMob;
    private readonly weapons: Record<ShotStyle | "melee", Weapon> = { melee: new MeleeWeapon(), ranged: new RangedWeapon(), magic: new MagicWeapon() };
    private readonly errands: Errands;
    private readonly tentacleMobs = new Map<number, PropMob>();
    private readonly seedMobs = new Map<string, UseMob>();
    private readonly pillarMobs = new Map<number, UseMob>();
    private readonly soulMobs = new Map<number, { soul: Soul; mob: MonsterMob; goneAt: number }>();
    fragment: BlackstoneFragment | null = null;
    private diedAt = 0;
    private bossBar = false;

    constructor(region: RoomRegion, player: Player, seed: number, mode: WhispererMode) {
        super(region, player, seed, "The Whisperer");
        const walkable = arenaTiles(region, PLAYER_START);
        const open = (t: Tile) => walkable.has(tileKey(t));
        this.errands = new Errands(region, player);
        this.fight = new WhispererFight(this.fx, mode, open, this.bridge.sim, {
            roll: (style, max) => this.roll(style, max),
            heal: (percent) => {
                const stats = player.currentStats;
                stats.hitpoint = Math.min(player.stats.hitpoint, stats.hitpoint + Math.floor((player.stats.hitpoint * percent) / 100));
            },
            restorePrayer: (percent) => {
                const max = player.stats.prayer ?? 99;
                const restored = Math.min(max, (player.currentStats.prayer ?? 0) + Math.floor((max * percent) / 100));
                player.currentStats.prayer = restored;
                this.bridge.sim.stats.prayer = restored;
            },
            drainPrayer: (points) => {
                const left = Math.max(0, (player.currentStats.prayer ?? 0) - points);
                player.currentStats.prayer = left;
                this.bridge.sim.stats.prayer = left;
            },
            unbind: () => {
                player.frozen = 0;
            },
        });
        const fight = this.fight;
        const name = mode === "awakened" ? "The Whisperer (awakened)" : "The Whisperer";
        this.boss = new WhispererMob(region, toTrainer(fight.boss.tile), fight, {
            name,
            npc: "npc.whisperer",
            model: () => (fight.phase === "dormant" ? "npc.whisperer_spawn" : fight.dead ? "npc.whisperer_quest" : this.boss.shownNpc),
            seqs: WHISPERER_SEQS,
            size: SIZE,
            stats: LEVELS[mode],
            bonuses: BONUSES,
            attackSpeed: 1,
            reach: 30,
            idle: () => (fight.phase === "dormant" ? SEQ.figure : fight.special === "siphon" && fight.charge ? SEQ.soulsIdle : fight.special && fight.charge ? SEQ.screechIdle : SEQ.idle),
            walk: "seq.npc_whisperer_01_walk_01",
            death: SEQ.death,
            regenTicks: 1_000_000,
            stationary: true,
            targetable: () => fight.started && !fight.dead && fight.phase !== "enraging",
            meter: () => (!fight.started || fight.dead ? null : fight.charge ? { now: fight.charge.left, max: fight.charge.total } : { now: fight.boss.hp, max: fight.boss.maxHp }),
            options: () => (fight.phase === "dormant" ? [{ option: "Disturb", use: () => this.disturb() }] : []),
            attack: () => false,
            hit: (rolled) => fight.hitBoss(rolled),
        });
        this.add(this.boss);
        fragmentUse.use = () => {
            if (fight.useFragment()) this.player.interruptCombat();
        };
    }

    private disturb() {
        const at = toTrainer(this.fight.boss.tile);
        this.errands.start({
            at: { x: at.x, y: at.y },
            size: SIZE,
            act: () => {
                this.fight.disturb();
                return 0;
            },
        });
    }

    protected override awake(mob: MonsterMob) {
        return mob === this.boss && this.fight.started && !this.fight.dead;
    }

    protected get cleared() {
        return this.fight.dead;
    }

    /** One of her attacks through the engine's accuracy against the player, for 0..[max]. */
    private roll(style: ShotStyle | "melee", max: number): number {
        const weapon = this.weapons[style];
        weapon._maxHit = () => max;
        const bonuses = {
            attackStyle: style === "melee" ? "slash" : style === "ranged" ? "range" : "magic",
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
        this.errands.tick();
        if (this.fight.started && !this.bossBar) {
            this.region.setBoss(this.boss);
            this.bossBar = true;
        }
        const from = { ...this.fight.boss.tile };
        this.fight.tick();
        this.runStep(from);
        this.fragment?.light(this.fight.canSwitch || this.fight.inShadow);
        this.syncTentacles();
        this.syncSeeds();
        this.syncPillars();
        this.syncSouls();
        if (this.fight.dead && this.diedAt === 0) this.diedAt = this.fight.ticks;
        this.bridge.apply(this.playProps(this.fx.drain()));
    }

    /** Her run after a bind crosses two tiles in a tick: drawn as two running steps, not a jump. */
    private runStep(from: Tile) {
        const to = this.fight.boss.tile;
        if (!this.fight.chasing || chebyshev(from, to) !== 2) return;
        const mob = this.boss;
        const mid = toTrainer(tile(from.x + Math.sign(to.x - from.x), from.z + Math.sign(to.z - from.z)));
        const end = toTrainer(to);
        this.region.clearTileCollisionFlags(mob.location.x, mob.location.y, mob.size);
        mob.location = { ...end };
        mob.visualPath.push({ ...mid, run: true }, { ...end, run: true });
        (mob as unknown as { visualMovementActive: boolean }).visualMovementActive = true;
        this.region.setTileCollisionFlags(end.x, end.y, mob.size);
    }

    private playProps(events: FxEvent[]): FxEvent[] {
        return events.filter((e) => {
            if (e.kind !== "npc-anim") return true;
            const tentacle = this.fight.tentacles.find((t) => t.npc === e.npc);
            if (!tentacle) return true;
            this.tentacleMobs.get(tentacle.id)?.play(e.seq);
            return false;
        });
    }

    private syncTentacles() {
        const alive = new Set(this.fight.tentacles.map((t) => t.id));
        for (const t of this.fight.tentacles) {
            if (this.tentacleMobs.has(t.id)) continue;
            const at = toTrainer(t.npc.tile);
            const mob = new PropMob(this.region, at, { name: "Tentacle", npc: "npc.whisperer_tentacle", seqs: TENTACLE_SEQS, size: 3 });
            mob.setRotationImmediate(facing(at, 3, t.faces));
            this.tentacleMobs.set(t.id, mob);
            this.region.addMob(mob);
        }
        for (const [id, mob] of [...this.tentacleMobs]) {
            if (alive.has(id)) continue;
            this.region.removeMob(mob);
            this.tentacleMobs.delete(id);
        }
    }

    /** Every seed shows the same plain seed in the real realm; in the Shadow Realm the light ones glow. */
    private syncSeeds() {
        const seeds = new Map(this.fight.seeds.map((s) => [tileKey(s.tile), s]));
        for (const [key, seed] of seeds) {
            if (this.seedMobs.has(key)) continue;
            const mob = new UseMob(this.region, toTrainer(seed.tile), {
                name: "Corrupted seed",
                size: 1,
                option: () => null,
                use: () => {},
                model: () => (this.fight.inShadow ? (seed.safe ? SEED_LOCS.safe : SEED_LOCS.danger) : SEED_LOCS.real),
                noOutline: true,
                passable: true,
            });
            this.seedMobs.set(key, mob);
            this.region.addMob(mob);
        }
        for (const [key, mob] of [...this.seedMobs]) {
            if (seeds.has(key)) continue;
            this.region.removeMob(mob);
            this.seedMobs.delete(key);
        }
    }

    /** Floating columns: solid, a plain column in the real realm, cracked by its hitpoints (and showing them) in the Shadow Realm. */
    private syncPillars() {
        const alive = new Set(this.fight.pillars.map((p) => p.id));
        for (const pillar of this.fight.pillars) {
            if (this.pillarMobs.has(pillar.id)) continue;
            const mob = new UseMob(this.region, toTrainer(pillar.tile), {
                name: "Floating Column",
                size: 2,
                option: () => null,
                use: () => {},
                model: () => `model:${this.fight.inShadow ? PILLAR_SHADOW_MODELS[pillar.hp >= 60 ? 60 : pillar.hp >= 40 ? 40 : 20] : pillar.realModel}`,
                bar: () => (this.fight.inShadow ? { now: pillar.hp, max: COLUMN_MAX_HP } : null),
                noOutline: true,
            });
            this.pillarMobs.set(pillar.id, mob);
            this.region.addMob(mob);
        }
        for (const [id, mob] of [...this.pillarMobs]) {
            if (alive.has(id)) continue;
            this.region.removeMob(mob);
            this.pillarMobs.delete(id);
        }
    }

    /** Lost souls: attackable (and drawn solid) only from the Shadow Realm; one landed hit kills. */
    private syncSouls() {
        const now = this.fight.ticks;
        const current = new Set(this.fight.souls.map((s) => s.id));
        for (const soul of this.fight.souls) {
            if (this.soulMobs.has(soul.id)) continue;
            const fight = this.fight;
            const mob = new MonsterMob(this.region, toTrainer(soul.npc.tile), soul.npc, {
                name: "Lost Soul",
                npc: "npc.whisperer_soul",
                model: () => (fight.inShadow ? "npc.whisperer_soul_vulnerable" : "npc.whisperer_soul"),
                seqs: SOUL_SEQS,
                size: 1,
                stats: { attack: 1, strength: 1, defence: 1, range: 1, magic: 1 },
                bonuses: { attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 }, defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 }, other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0 } },
                attackSpeed: 4,
                reach: 1,
                idle: "seq.ghost_update_tendrill_ready",
                walk: "seq.ghost_update_tendrill_ready",
                death: SEQ.soulDeath,
                regenTicks: 1_000_000,
                stationary: true,
                targetable: () => fight.inShadow && !soul.dead,
                noHealthBar: true,
                attack: () => false,
                hit: (rolled) => {
                    const dealt = fight.hitSoul(soul.id, rolled);
                    if (dealt > 0) soul.npc.hp = 0;
                    return dealt;
                },
            });
            this.soulMobs.set(soul.id, { soul, mob, goneAt: 0 });
            this.add(mob);
        }
        for (const [id, entry] of [...this.soulMobs]) {
            const { soul, mob } = entry;
            if ((soul.dead || !current.has(id)) && soul.npc.hp > 0) soul.npc.hp = 0;
            if (soul.npc.hp <= 0 && entry.goneAt === 0) entry.goneAt = now + SOUL_GONE_TICKS;
            if (entry.goneAt !== 0 && now >= entry.goneAt) {
                this.remove(soul.npc);
                this.region.removeMob(mob);
                this.soulMobs.delete(id);
            }
        }
    }

    /** Seconds from her rising, for the kill time. */
    get killSeconds(): number {
        if (!this.fight.started && !this.fight.dead) return 0;
        return ((this.fight.dead ? this.diedAt : this.fight.ticks) - this.fight.startedAt) * 0.6;
    }
}

/** The cathedral floor the player can reach from [start] inside the arena box (not the water, not the walls). */
function arenaTiles(region: Region, start: Tile): Set<string> {
    const seen = new Set<string>([tileKey(start)]);
    const queue = [start];
    while (queue.length > 0) {
        const t = queue.shift()!;
        for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const n = tile(t.x + dx, t.z + dz);
            if (n.x < ARENA.minX || n.x > ARENA.maxX || n.z < ARENA.minZ || n.z > ARENA.maxZ || seen.has(tileKey(n))) continue;
            if (region.mapFlags(n.x, 63 - n.z) & Region.MAP_FULL) continue;
            seen.add(tileKey(n));
            queue.push(n);
        }
    }
    return seen;
}

/**
 * The sunken cathedral of the Lassar Undercity (region 10595), with its Shadow Realm copy (region 9571)
 * shown instead while the player is in the realm.
 */
export class WhispererRegion extends RoomRegion {
    controller: WhispererController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly mode: WhispererMode = "normal",
        /** Disturbs the Odd Figure at once (the homescreen banner). */
        private readonly awake = false,
    ) {
        super(loadouts, "whisperer", mode === "awakened" ? "The Whisperer (awakened)" : "The Whisperer");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        const controller = new WhispererController(this, player, this.seed, this.mode);
        this.controller = controller;
        const realScene = this.entities.find((e) => e instanceof RegionScene);
        if (realScene) (realScene as RegionScene).visible = () => !controller.fight.inShadow;
        this.addEntity(new RealmScene(this, "room:whispererShadow", () => controller.fight.inShadow));
        this.addEntity(controller);
        if (this.awake) controller.fight.disturb();
        const rules = MODES[this.mode];
        controller.fx.message(
            `${this.mode === "awakened" ? "Awakened Whisperer" : "The Whisperer"}: ${rules.hitpoints} hitpoints. Disturb the Odd Figure to start. Activate the blackstone fragment when it pulses to see her specials in the Shadow Realm.`,
            "ff981f",
        );
    }

    protected override afterLoadout(player: Player) {
        if (this.controller) this.controller.fragment = this.giveFragment(player);
    }

    /** The fragment in the first slot, whatever the kit carried. */
    private giveFragment(player: Player): BlackstoneFragment {
        const inventory = player.inventory as (Item | null)[];
        for (let i = 0; i < inventory.length; i++) {
            const id = inventory[i]?.cacheItemId;
            if (typeof id === "number" && FRAGMENT_IDS.has(id)) inventory[i] = null;
        }
        const fragment = new BlackstoneFragment();
        const moved = inventory[0];
        inventory[0] = fragment;
        if (moved) {
            const free = inventory.findIndex((item, i) => i > 0 && !item);
            if (free >= 0) inventory[free] = moved;
        }
        return fragment;
    }
}
