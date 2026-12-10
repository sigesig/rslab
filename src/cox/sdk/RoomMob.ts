import { CacheRenderModel, CacheRenderReferences, Location, Mob, Pathing, Projectile, Region, Unit, UnitBonuses } from "osrs-sdk";
import { CombatStyle, SimNpc } from "../../core/actors";
import { Tile } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { gv, npcLevel, npcTurnRate } from "../../assets";

/**
 * The engine caps a hit at the target's hitpoints when it rolls it; a room that cuts hits down (the ice demon takes a
 * third) needs the roll before that cap, or a demon on 3 hitpoints only ever takes floor(3 / 3) = 0.
 */
export function uncapped(projectile: Projectile, hitpoints: number): number {
    const damage = Math.max(0, projectile.damage);
    const roll = (projectile.weapon as { damageRoll?: number } | null)?.damageRoll;
    return damage >= hitpoints && typeof roll === "number" && roll > damage ? roll : damage;
}

export interface RoomMobSpec {
    name: string | (() => string);
    npc: Gameval;
    /** The npc asset's extra sequences, in manifest order (pose index = 2 + position). */
    seqs: readonly Gameval[];
    size: number;
    stats: { attack: number; strength: number; defence: number; range: number; magic: number };
    bonuses: () => UnitBonuses;
    /** Applies the room's hit rules and returns the damage dealt. */
    hit: (rolled: number, style: CombatStyle, by: Unit) => number;
    moveGoal?: () => Tile | null;
    idleSeq?: () => Gameval | null;
    walkSeq?: () => Gameval | null;
    deathSeq?: Gameval;
    /** A fixed facing in radians, or null to face the target. */
    facing?: () => number | null;
    /** Ticks per point of drained stat recovered (CoX npcs regenerate faster than usual). */
    regenTicks?: number;
    combatLevel?: number;
}

/** Npcs spawn facing south, the game's default, until something turns them (engine rotation: 0 east, -PI/2 south). */
const SPAWN_FACING = -Math.PI / 2;

/**
 * A room npc driven by engine-neutral room logic: it mirrors one [SimNpc]'s hitpoints, routes
 * every landing hit through the room's rules, walks toward whatever goal the logic gives and
 * otherwise stands; the logic plays its sequences through [play].
 */
export class RoomMob extends Mob {
    private regen = 0;

    constructor(
        region: Region,
        readonly npc: SimNpc,
        private readonly spec: RoomMobSpec,
        location: Location,
    ) {
        super(region, location);
        this.autoRetaliate = false;
        this.setStats();
        this.setRotationImmediate(SPAWN_FACING);
    }

    override mobName() {
        if (!this.spec) return "";
        return typeof this.spec.name === "string" ? this.spec.name : this.spec.name();
    }

    override get combatLevel() {
        return this.spec ? (this.spec.combatLevel ?? npcLevel(this.spec.npc)) : 0;
    }

    override setStats() {
        this.weapons = {};
        if (!this.spec) {
            super.setStats();
            return;
        }
        this.stats = { ...this.spec.stats, hitpoint: this.npc.maxHp };
        this.currentStats = { ...this.stats, hitpoint: this.npc.hp };
    }

    override get bonuses(): UnitBonuses {
        return this.spec ? this.spec.bonuses() : super.bonuses;
    }

    /** The npc's cache turn speed (jewelled crabs never turn). */
    override get turnRate() {
        return this.spec ? npcTurnRate(this.spec.npc) : super.turnRate;
    }

    override get size() {
        return this.spec?.size ?? 1;
    }

    override get attackRange() {
        return 1;
    }

    override canMove() {
        if (!this.spec?.moveGoal?.() || this.currentStats.hitpoint <= 0 || this.isDying()) return false;
        return true;
    }

    override getNextMovementStep() {
        const goal = this.spec.moveGoal?.();
        if (!goal) return { dx: this.location.x, dy: this.location.y };
        const step = routeStep(this.region, this.location, this.size, { x: goal.x, y: 63 - goal.z });
        return { dx: step.x, dy: step.y };
    }

    override attackIfPossible() {
        this.setHasLOS();
    }

    override attackStep() {
        super.attackStep();
        const every = this.spec.regenTicks ?? 100;
        if (++this.regen % every === 0) {
            for (const stat of ["attack", "strength", "defence", "range", "magic"] as const)
                if (this.currentStats[stat] < this.stats[stat]) this.currentStats[stat]++;
        }
    }

    override getPerceivedRotation(tickPercent: number) {
        const fixed = this.spec?.facing?.();
        if (fixed !== null && fixed !== undefined) return fixed;
        const goal = this.spec?.moveGoal?.();
        if (goal) {
            const dx = Math.sign(goal.x - this.location.x);
            const dy = Math.sign(63 - goal.z - this.location.y);
            if (dx !== 0 || dy !== 0) return -Pathing.angle(0, 0, dx, dy);
        }
        return super.getPerceivedRotation(tickPercent);
    }

    private pose(seq: Gameval | null | undefined, fallback: number): number {
        if (!seq) return fallback;
        const index = this.spec.seqs.indexOf(seq);
        return index < 0 ? fallback : 2 + index;
    }

    override get idlePoseId() {
        return this.spec ? this.pose(this.spec.idleSeq?.(), 0) : 0;
    }

    override get walkingPoseId() {
        return this.spec ? this.pose(this.spec.walkSeq?.(), 1) : 1;
    }

    override get deathAnimationId() {
        return this.spec?.deathSeq ? this.pose(this.spec.deathSeq, 0) : null;
    }

    override get deathAnimationLength() {
        return 5;
    }

    play(seq: string) {
        if (seq === this.spec.deathSeq) return;
        const index = this.spec.seqs.indexOf(seq as Gameval);
        if (index >= 0) this.playAnimation(2 + index);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.npc.hp;
    }

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const dealt = this.spec.hit(projectile.damage, styleOf(projectile.attackStyle), projectile.from);
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.npc.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(gv(this.spec.npc)));
    }
}

const STEPS = [
    { x: -1, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
    { x: -1, y: 1 },
    { x: 1, y: 1 },
    { x: -1, y: -1 },
    { x: 1, y: -1 },
];

/**
 * The first step of a shortest route for a [size] unit from [from] toward [goal] over the
 * region's map collision, ending at the goal or, if it can't be reached, the reachable tile
 * closest to it (how the server walks a boss to a spot).
 */
export function routeStep(
    region: Region,
    from: Location,
    size: number,
    goal: Location,
    blocked: (x: number, y: number, size: number) => boolean = (x, y, s) => region.isMapBlocked(x, y, s),
): Location {
    const width = region.width;
    const key = (x: number, y: number) => y * width + x;
    const parent = new Map<number, number>();
    const start = key(from.x, from.y);
    parent.set(start, -1);
    const queue = [from];
    let best = from;
    let bestDistance = Math.max(Math.abs(from.x - goal.x), Math.abs(from.y - goal.y));
    for (let head = 0; head < queue.length && bestDistance > 0; head++) {
        const at = queue[head];
        for (const d of STEPS) {
            const next = { x: at.x + d.x, y: at.y + d.y };
            if (next.x < 0 || next.y < size - 1 || next.x + size > width || next.y >= region.height) continue;
            const k = key(next.x, next.y);
            if (parent.has(k)) continue;
            if (blocked(next.x, next.y, size) || !region.canMapStep(at.x, at.y, size, d.x, d.y)) continue;
            parent.set(k, key(at.x, at.y));
            queue.push(next);
            const distance = Math.max(Math.abs(next.x - goal.x), Math.abs(next.y - goal.y));
            if (distance < bestDistance) {
                best = next;
                bestDistance = distance;
            }
        }
    }
    let k = key(best.x, best.y);
    if (k === start) return from;
    while (parent.get(k) !== start) k = parent.get(k)!;
    return { x: k % width, y: Math.floor(k / width) };
}

export function styleOf(attackStyle: string): CombatStyle {
    if (attackStyle === "magic") return "magic";
    if (attackStyle === "range" || attackStyle === "ranged") return "ranged";
    return "melee";
}
