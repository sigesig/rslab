import { CACHE_ASSETS, Pathing, Player, Projectile, Region, Settings } from "osrs-sdk";
import type { IncomingAttackRoll, IncomingAttackRollModifiers, Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { FxEvent } from "../../core/fx";
import { Tile, tile, tileKey } from "../../core/tile";
import { toTrainer, locFacing } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { styleOf } from "../../cox/sdk/RoomMob";
import { PropMob } from "../../boss-kit/PropMob";
import { FOOD } from "../../boss-kit/food";
import { installShadowSpells, isShadowSpell } from "../../boss-kit/gear";
import type { Gameval } from "../../generated/gamevals";
import { gv } from "../../assets";
import { LEVIATHAN_SEQS, PATHFINDER_SEQS, RUBBLE_MODEL, TAIL_SEQS } from "./assets";
import { ARENA, BOSS_SW, CENTRE, FULL_TURN, LeviathanFight, LeviathanMode, MODES, PATHFINDER_SIZE, PLAYER_START, SEQ, SIZE, STUN_DELAY, Shot, bearing, inArena } from "./leviathan";
import { PLATFORM } from "./platform";

const items = CACHE_ASSETS.items;

const RESTORES = (n: number) => Array.from({ length: n }, () => items.superRestore.id);
const SHARKS = (n: number) => Array.from({ length: n }, () => FOOD.shark);

/** The inventory under every setup (wiki: restores, two anglers to overheal before the fight, food, a ranging potion). */
function inventory(extra: (number | null)[]): (number | null)[] {
    const slots = [...extra, items.bastionPotion.id, FOOD.anglerfish, FOOD.anglerfish, ...RESTORES(6), ...SHARKS(14)];
    return [...slots, ...Array(28).fill(null)].slice(0, 28);
}

/** Wiki Leviathan/Strategies, best in slot the engine has: twisted bow, Masori (f), quiver, Zaryte vambraces. Cast shadow spells from the spellbook. */
export const leviathanMaxLoadout: Loadout = {
    name: "Twisted bow + Masori",
    equipment: {
        weapon: items.twistedBow.id,
        offhand: null,
        helmet: items.masoriMaskF.id,
        necklace: items.necklaceOfAnguish.id,
        cape: items.dizanasQuiver.id,
        ammo: items.dragonArrows.id,
        chest: items.masoriBodyF.id,
        legs: items.masoriChapsF.id,
        feet: items.avernicTreadsMax.id,
        gloves: items.zaryteVambraces.id,
        ring: items.venatorRing.id,
    },
    inventory: inventory([items.toxicBlowpipe.id]),
};

/** The sim's own kit; gear.ts adds the wiki's setups by budget. */
export const LEVIATHAN_LOADOUTS = [leviathanMaxLoadout];

/** Infobox: +200 melee, +300 ranged, +160 magic attack; heavy ranged defence 25 (2024 rebalance). */
const BONUSES = {
    attack: { stab: 200, slash: 200, crush: 200, magic: 160, range: 300 },
    defence: { stab: 260, slash: 190, crush: 230, magic: 280, range: 25 },
    other: { meleeStrength: 22, rangedStrength: 26, magicDamage: 1, prayer: 0 },
};

/** The platform is a model standing this far above the cache floor, in tiles. */
const PLATFORM_LIFT = 0.84;

/** The tails round the island (server): npc, south-west tile, the tile they face. */
const TAILS: { npc: Gameval; at: Tile; faces: Tile }[] = [
    { npc: "npc.leviathan_tail_ring_1", at: tile(5, 19), faces: tile(19, 36) },
    { npc: "npc.leviathan_tail_ring_2", at: tile(31, 10), faces: tile(33, 36) },
    { npc: "npc.leviathan_tail_ring_1", at: tile(27, 57), faces: tile(25, 36) },
    { npc: "npc.leviathan_tail_ring_1", at: tile(47, 21), faces: tile(33, 36) },
    { npc: "npc.leviathan_tail_ring_3", at: tile(48, 53), faces: tile(33, 36) },
];
const TAIL_SIZE = 7;
const TAIL_FLINCH: Record<"bite" | "wound", Gameval[]> = {
    bite: ["seq.npc_leviathan_tail01_melee01", "seq.npc_leviathan_tail01_meleevariant01", "seq.npc_leviathan_tail01_meleevariant02"],
    wound: ["seq.npc_leviathan_tail01_stun01", "seq.npc_leviathan_tail01_stunvariant01", "seq.npc_leviathan_tail01_stunvariant02"],
};

/** The pool round the Leviathan: the blocked tiles in this box. */
const POOL = { minX: BOSS_SW.x - 1, maxX: BOSS_SW.x + SIZE, minZ: BOSS_SW.z - 1, maxZ: BOSS_SW.z + SIZE };

/** Engine rotation for a Jagex bearing, seen from a unit's centre. */
function rotationFor(cx: number, cy: number, angle: number): number {
    const theta = (angle * 2 * Math.PI) / FULL_TURN;
    return -Pathing.angle(cx, cy, cx - Math.sin(theta) * 10, cy + Math.cos(theta) * 10);
}

/** What the boss needs to know about a hit while it flies: its max, what held as it left, and whether it stunned. */
interface Incoming {
    max: number;
    shot: Shot;
    stuns: boolean;
}

/** The Leviathan: never moves, hidden under water until it rises, turns to its beam, and reads each hit's max. */
class LeviathanMob extends MonsterMob {
    private lastMax = 0;
    current: Incoming | null = null;

    constructor(
        region: Region,
        location: { x: number; y: number },
        private readonly fight: LeviathanFight,
        private readonly later: (ticks: number, run: () => void) => void,
        spec: MonsterSpec,
    ) {
        super(region, location, fight.boss, spec);
        const target = (this as unknown as { getTargetRotation: (t: number) => number }).getTargetRotation.bind(this);
        (this as unknown as { getTargetRotation: (t: number) => number }).getTargetRotation = (t: number) => {
            const angle = this.fight?.faceAngle ?? null;
            if (angle === null) return target(t);
            const at = this.getPerceivedLocation(t);
            return rotationFor(at.x + this.size / 2, at.y - this.size / 2, angle);
        };
    }

    override visible() {
        return this.fight ? this.fight.started : true;
    }

    override canMove() {
        return false;
    }

    override incomingAttackRollModifiers(attack: IncomingAttackRoll): IncomingAttackRollModifiers {
        const bonuses = attack.bonuses as never;
        this.lastMax = Math.max(0, Math.floor(attack.weapon._maxHit(attack.attacker, this, bonuses)));
        return super.incomingAttackRollModifiers(attack);
    }

    override addProjectile(projectile: Projectile) {
        const incoming: Incoming = { max: this.lastMax, shot: this.fight.launch(), stuns: false };
        if (isShadowSpell(projectile.weapon)) {
            const from = this.fight.playerTile;
            this.later(STUN_DELAY, () => (incoming.stuns = this.fight.shadowSpell(from)));
        }
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            this.current = incoming;
            beforeHit();
        };
        super.addProjectile(projectile);
    }
}

class LeviathanController extends MonsterRoomController {
    readonly fight: LeviathanFight;
    private readonly boss: LeviathanMob;
    private readonly tails: PropMob[] = [];
    private readonly rubbleMobs = new Map<string, { mob: UseMob; move: number; los: number }>();
    private pathfinderMob: PropMob | null = null;
    private tornadoMob: PropMob | null = null;

    constructor(region: RoomRegion, player: Player, seed: number, mode: LeviathanMode) {
        super(region, player, seed, "The Leviathan");
        const walkable = arenaTiles(region, PLAYER_START);
        const open = (t: Tile) => walkable.has(tileKey(t));
        const pool = (t: Tile) => t.x >= POOL.minX && t.x <= POOL.maxX && t.z >= POOL.minZ && t.z <= POOL.maxZ && !!(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new LeviathanFight(this.fx, mode, open, pool, this.bridge.sim, {
            bossSpot: (spot) => this.boss?.addSpotAnim({ id: gvId(spot), channel: "lure" }),
            tailsFlinch: (on) => this.tails.forEach((t) => t.play(this.fx.random.pick(TAIL_FLINCH[on]))),
            roll: (_style, max) => this.fx.random.nextInt(max + 1),
            stunLanded: () => (this.player.attackDelay = 0),
        });
        const fight = this.fight;
        const rules = MODES[mode];
        this.boss = new LeviathanMob(region, toTrainer(BOSS_SW), fight, (ticks, run) => this.fx.later(ticks, run), {
            name: mode === "awakened" ? "The Leviathan (awakened)" : "The Leviathan",
            npc: "npc.leviathan",
            seqs: LEVIATHAN_SEQS,
            size: SIZE,
            stats: { attack: rules.levels.attack, strength: rules.levels.strength, defence: rules.levels.defence, range: rules.levels.ranged, magic: rules.levels.magic },
            bonuses: BONUSES,
            attackSpeed: 1,
            reach: 30,
            idle: () => (fight.stunned ? SEQ.stunIdle : SEQ.idle),
            walk: SEQ.idle,
            death: SEQ.death,
            regenTicks: 1_000_000,
            stationary: true,
            targetable: () => fight.started && !fight.dead,
            noHealthBar: () => !fight.started,
            attack: () => false,
            hit: (rolled, style) => {
                const incoming = this.boss.current;
                this.boss.current = null;
                if (incoming?.stuns) return 0;
                if (style === "melee") {
                    this.fx.message("Your melee attacks can't reach the lure!");
                    return 0;
                }
                const dealt = fight.hitBoss(rolled, style, incoming?.max ?? rolled, incoming?.shot ?? { ...fight.launch(), wound: false });
                this.bridge.apply(this.playProps(this.fx.drain()));
                return dealt;
            },
        });
        this.add(this.boss);
        region.setBoss(this.boss);
        for (const t of TAILS) {
            const mob = new PropMob(region, toTrainer(t.at), { name: "Tail", npc: t.npc, seqs: TAIL_SEQS, size: TAIL_SIZE });
            const at = toTrainer(t.at);
            mob.setRotationImmediate(rotationFor(at.x + TAIL_SIZE / 2, at.y - TAIL_SIZE / 2, bearing(tile(t.at.x + 3, t.at.z + 3), t.faces)));
            this.tails.push(mob);
            region.addMob(mob);
        }
    }

    protected override awake() {
        return this.fight.started;
    }

    protected get cleared() {
        return this.fight.dead;
    }

    protected step() {
        this.fight.tick();
        this.syncRubble();
        this.syncPathfinder();
        this.syncTornado();
        this.bridge.apply(this.playProps(this.fx.drain()));
    }

    private playProps(events: FxEvent[]): FxEvent[] {
        return events.filter((e) => {
            if (e.kind !== "npc-anim" || e.npc !== this.fight.pathfinder?.npc) return true;
            this.pathfinderMob?.play(e.seq);
            return false;
        });
    }

    /** Lasting rocks: drawn, and solid to the player and to line of sight until the fight ends. */
    private syncRubble() {
        const grid = this.region as unknown as { mapMove: Uint8Array; mapLos: Uint8Array; tileCollisionFlagIndex(x: number, y: number): number };
        for (const [key, rock] of this.fight.rubble) {
            if (this.rubbleMobs.has(key)) continue;
            const at = toTrainer(rock.loc.tile);
            const mob = new UseMob(this.region, at, {
                name: "Rubble",
                size: 1,
                option: () => null,
                use: () => {},
                model: () => `model:${RUBBLE_MODEL}`,
                rotation: locFacing(rock.angle),
                noOutline: true,
                passable: true,
            });
            const index = grid.tileCollisionFlagIndex(at.x, at.y);
            this.rubbleMobs.set(key, { mob, move: grid.mapMove[index], los: grid.mapLos[index] });
            grid.mapMove[index] |= Region.MAP_FULL;
            grid.mapLos[index] |= Region.MAP_FULL;
            this.region.addMob(mob);
        }
        for (const [key, shown] of [...this.rubbleMobs]) {
            if (this.fight.rubble.has(key)) continue;
            const index = grid.tileCollisionFlagIndex(shown.mob.location.x, shown.mob.location.y);
            grid.mapMove[index] = shown.move;
            grid.mapLos[index] = shown.los;
            this.region.removeMob(shown.mob);
            this.rubbleMobs.delete(key);
        }
    }

    private syncPathfinder() {
        const p = this.fight.pathfinder;
        if (!p) {
            if (this.pathfinderMob) this.region.removeMob(this.pathfinderMob);
            this.pathfinderMob = null;
            return;
        }
        const at = toTrainer(p.npc.tile);
        if (!this.pathfinderMob) {
            this.pathfinderMob = new PropMob(this.region, at, { name: "Abyssal pathfinder", npc: "npc.leviathan_buff_npc", seqs: PATHFINDER_SEQS, size: PATHFINDER_SIZE });
            this.region.addMob(this.pathfinderMob);
            this.pathfinderMob.play("seq.npc_buff01_spawn01");
        } else if (this.pathfinderMob.location.x !== at.x || this.pathfinderMob.location.y !== at.y) this.pathfinderMob.glide(at);
    }

    private syncTornado() {
        const t = this.fight.tornado;
        if (!t) {
            if (this.tornadoMob) this.region.removeMob(this.tornadoMob);
            this.tornadoMob = null;
            return;
        }
        const at = toTrainer(t.tile);
        if (this.tornadoMob) this.tornadoMob.hidden = this.fight.tornadoHidden;
        if (!this.tornadoMob) {
            this.tornadoMob = new PropMob(this.region, at, { name: "Tornado", npc: "npc.leviathan_tornado", seqs: [], size: 1 });
            this.region.addMob(this.tornadoMob);
        } else if (this.tornadoMob.location.x !== at.x || this.tornadoMob.location.y !== at.y) this.tornadoMob.glide(at);
    }

    /** Seconds from its rising, for the kill time. */
    get killSeconds(): number {
        return this.fight.startedAt === 0 ? 0 : ((this.fight.dead ? this.deadAt : this.fight.ticks) - this.fight.startedAt) * 0.6;
    }

    private get deadAt(): number {
        if (this.fight.dead && this.diedAt === 0) this.diedAt = this.fight.ticks;
        return this.diedAt;
    }

    private diedAt = 0;
}

/** Spot animations by the names the fight logic uses. */
const gvId = (name: string) => gv(name as Gameval);

/** The platform the player can reach from [start] inside the arena box, before any rubble. */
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
            if (!inArena(n) || seen.has(tileKey(n))) continue;
            if (region.mapFlags(n.x, 63 - n.z) & Region.MAP_FULL) continue;
            seen.add(tileKey(n));
            queue.push(n);
        }
    }
    return seen;
}

/** The Leviathan's island in the Scar (region 8291): the player climbs in at the west handholds and it rises from its pool. */
export class LeviathanRegion extends RoomRegion {
    controller: LeviathanController | null = null;

    constructor(
        loadouts: Loadout[] = [leviathanMaxLoadout],
        readonly mode: LeviathanMode = "normal",
    ) {
        super(loadouts, "leviathan", mode === "awakened" ? "The Leviathan (awakened)" : "The Leviathan");
        installShadowSpells();
    }

    protected get start() {
        return PLAYER_START;
    }

    override groundHeight(x: number, y: number): number {
        const floor = super.groundHeight(x, y);
        const onPlatform = PLATFORM.has(tileKey(tile(Math.floor(x), Math.floor(63 - y))));
        return Settings.use3dView && onPlatform ? floor + PLATFORM_LIFT : floor;
    }

    protected setup(player: Player) {
        this.controller = new LeviathanController(this, player, this.seed, this.mode);
        this.addEntity(this.controller);
        const rules = MODES[this.mode];
        this.controller.fx.message(
            `${this.mode === "awakened" ? "Awakened Leviathan" : "The Leviathan"}: ${rules.hitpoints} hitpoints. Pray against each orb as it lands; cast a shadow spell (ancient spellbook) to stun it, then hit its back.`,
            "ff981f",
        );
    }
}

export { ARENA, CENTRE, styleOf };
