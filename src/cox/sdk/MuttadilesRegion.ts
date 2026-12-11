import {
    CacheRenderModel,
    CacheRenderReferences,
    Collision,
    CollisionType,
    Entity,
    LineOfSight,
    LineOfSightMask,
    Location,
    MagicWeapon,
    MeleeWeapon,
    Mob,
    Pathing,
    Player,
    Projectile,
    RangedWeapon,
    Region,
    Unit,
    UnitBonuses,
} from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { Protection, SimNpc } from "../../core/actors";
import { Fx } from "../../core/fx";
import { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { MUTTADILE_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { raidEvents } from "../../app/raidEvents";
import { LARGE_SIZE, MuttadileFight, SMALL_SIZE, TREE_SIZE } from "../rooms/muttadiles";
import { CoxScaling } from "../scaling";
import { muttadilesLoadout } from "./CoxLoadout";
import { locFacing, toSim, toTrainer } from "./coords";
import { Errands } from "./Errand";
import { FxBridge } from "./FxBridge";
import { routeStep } from "./RoomMob";
import { Axe } from "./RaidItems";
import { RoomRegion } from "./RoomRegion";
import { UseMob } from "./UseMob";
import { MUTTADILE } from "../projectiles";

/** Ranged and magic Muttadile missiles go through protection prayers at a quarter (guess, docs/quirks.md). */
const MISSILE_FACTOR = 0.25;
const REACH = 10;
const TRAVEL_TICKS = 2;
const CHOP_TICKS = 4;
/** A solo maxed raider; the trainer player has no woodcutting stat of its own. */
const WOODCUTTING = 99;

type Attack = "bite" | "stomp" | "spit" | "bolt";

interface AttackSpec {
    style: "stab" | "crush" | "range" | "magic";
    protection: Protection;
    factor: number;
    seq: Gameval;
    spot: Gameval | null;
}

const ATTACKS: Record<Attack, AttackSpec> = {
    bite: { style: "stab", protection: "melee", factor: 0, seq: "seq.dohgadyle_bite", spot: null },
    stomp: { style: "crush", protection: "melee", factor: 0, seq: "seq.dohgadyle_slam", spot: null },
    spit: { style: "range", protection: "missiles", factor: MISSILE_FACTOR, seq: "seq.dohgadyle_bark", spot: "spotanim.lizardman_spit" },
    bolt: { style: "magic", protection: "magic", factor: MISSILE_FACTOR, seq: "seq.dohgadyle_lazor", spot: "spotanim.snakeboss_fireball" },
};

interface KindSpec {
    npc: Gameval;
    size: number;
    base: { attack: number; strength: number; defence: number; range: number; magic: number };
    max: Record<Attack, number>;
    bonuses: UnitBonuses;
}

const bonuses = (att: number, str: number, rng: number, rngStr: number, slash: number, crush: number, magic: number): UnitBonuses => ({
    attack: { stab: att, slash: att, crush: att, magic: 0, range: rng },
    defence: { stab: -5, slash, crush, magic, range: 0 },
    other: { meleeStrength: str, rangedStrength: rngStr, magicDamage: 1, prayer: 0 },
});

const SMALL: KindSpec = {
    npc: "npc.raids_dogodile_junior",
    size: SMALL_SIZE,
    base: { attack: 150, strength: 150, defence: 138, range: 150, magic: 1 },
    max: { bite: 28, stomp: 0, spit: 30, bolt: 0 },
    bonuses: bonuses(71, 48, 83, 56, 72, 50, 60),
};

const LARGE: KindSpec = {
    npc: "npc.raids_dogodile",
    size: LARGE_SIZE,
    base: { attack: 250, strength: 250, defence: 220, range: 250, magic: 250 },
    max: { bite: 48, stomp: 72, spit: 45, bolt: 23 },
    bonuses: bonuses(88, 55, 82, 47, 82, 60, 75),
};

/** The server rolls Muttadile damage as 0..max on a hit, whatever their strength. */
function fixedMax<T extends { _maxHit(from: Unit, to: Unit, bonuses: unknown): number }>(weapon: T, max: number): T {
    weapon._maxHit = () => max;
    return weapon;
}

const pose = (seq: Gameval) => 2 + MUTTADILE_SEQS.indexOf(seq as (typeof MUTTADILE_SEQS)[number]);

/**
 * One Muttadile. They swim as well as walk, so they move by their own route over land and water;
 * the large one lies submerged (unclickable) until the small one dies. Going to eat, either one
 * stops fighting and heads for the meat tree.
 */
class MuttadileMob extends Mob {
    constructor(
        region: Region,
        location: Location,
        readonly npc: SimNpc,
        private readonly kind: KindSpec,
        private readonly fight: MuttadileFight,
        private readonly scaling: CoxScaling,
        private readonly strike: (mob: MuttadileMob, attack: Attack) => void,
    ) {
        super(region, location);
        this.autoRetaliate = false;
        this.setStats();
    }

    get large(): boolean {
        return this.kind === LARGE;
    }

    get submerged(): boolean {
        return !!this.fight && this.large && !this.fight.largeUp;
    }

    get eating(): boolean {
        return !!this.fight && this.fight.eating(this.npc);
    }

    override mobName() {
        return "Muttadile";
    }

    override get combatLevel() {
        return 0;
    }

    override setStats() {
        if (!this.scaling) {
            super.setStats();
            return;
        }
        const max = this.kind.max;
        this.weapons = {
            stab: fixedMax(new MeleeWeapon(), max.bite),
            crush: fixedMax(new MeleeWeapon(), max.stomp),
            range: fixedMax(new RangedWeapon(), max.spit),
            magic: fixedMax(new MagicWeapon(), max.bolt),
        };
        const s = this.scaling;
        const b = this.kind.base;
        this.stats = {
            attack: s.offence(b.attack),
            strength: s.offence(b.strength),
            defence: s.defence(b.defence),
            range: s.offence(b.range),
            magic: s.offence(b.magic),
            hitpoint: this.npc.maxHp,
        };
        this.currentStats = { ...this.stats, hitpoint: this.npc.hp };
    }

    override get bonuses(): UnitBonuses {
        return this.kind ? this.kind.bonuses : super.bonuses;
    }

    override get size() {
        return this.kind?.size ?? 1;
    }

    override get attackSpeed() {
        return 4;
    }

    override get attackRange() {
        return REACH;
    }

    override attackStyleForNewAttack() {
        return "range";
    }

    override canBeAttacked() {
        return !!this.fight && this.fight.attackable(this.npc) && this.currentStats.hitpoint > 0;
    }

    override contextActions(region: Region, x: number, y: number) {
        return this.canBeAttacked() ? super.contextActions(region, x, y) : [];
    }

    override canMove() {
        return !this.submerged && this.currentStats.hitpoint > 0 && !this.isDying();
    }

    /** Next to the target on one side, where a bite reaches. */
    inMelee(target: Unit): boolean {
        const t = target.location;
        const { x, y } = this.location;
        const insideX = t.x >= x && t.x < x + this.size;
        const insideY = t.y <= y && t.y > y - this.size;
        return (insideY && (t.x === x - 1 || t.x === x + this.size)) || (insideX && (t.y === y + 1 || t.y === y - this.size));
    }

    private goal(): Location | null {
        const tree = this.fight.moveGoal(this.npc);
        if (tree) return toTrainer(tree);
        const target = this.aggro;
        if (!target || target.dying >= 0) return null;
        if (this.hasLOS && Math.max(Math.abs(target.location.x - this.location.x), Math.abs(target.location.y - this.location.y)) <= REACH)
            return null;
        return target.location;
    }

    /** Water stops players but not Muttadiles, so they step by their own route rather than the engine's. */
    override movementStep() {
        if (!this.canMove()) return;
        this.setHasLOS();
        if (!this.aggro && !this.eating) return;
        const region = this.region as RoomRegion;
        const blocked = (x: number, y: number, s: number) => region.swimBlocked(x, y, s);
        const target = this.aggro;
        const under = (at: Location) => !!target && Collision.collisionMath(at.x, at.y, this.size, target.location.x, target.location.y, 1);
        let step: Location;
        if (!this.eating && under(this.location)) {
            const sides = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].sort(() => Math.random() - 0.5);
            const out = sides.find((d) => !blocked(this.location.x + d.x, this.location.y + d.y, this.size));
            if (!out) return;
            step = { x: this.location.x + out.x, y: this.location.y + out.y };
        } else {
            const goal = this.goal();
            if (!goal) return;
            step = routeStep(region, this.location, this.size, goal, blocked);
            if (step.x === this.location.x && step.y === this.location.y) return;
            if (!this.eating && under(step)) return;
        }
        this.region.clearTileCollisionFlags(this.location.x, this.location.y, this.size);
        this.location = step;
        this.region.setTileCollisionFlags(this.location.x, this.location.y, this.size);
        this.visualPath.push({ ...this.location, run: false });
        this.visualMovementActive = true;
    }

    override attackIfPossible() {
        if (this.submerged || this.eating) {
            this.setHasLOS();
            return;
        }
        super.attackIfPossible();
    }

    override attack() {
        if (!this.aggro || this.aggro.dying >= 0) return false;
        const close = this.inMelee(this.aggro);
        const attack = this.large ? this.fight.largeAttack(close) : this.fight.smallAttack(close);
        this.strike(this, attack);
        this.playAnimation(pose(ATTACKS[attack].seq));
        return true;
    }

    override getPerceivedRotation(tickPercent: number) {
        const goal = this.fight?.moveGoal(this.npc);
        if (goal) {
            const t = toTrainer(goal);
            const dx = Math.sign(t.x - this.location.x);
            const dy = Math.sign(t.y - this.location.y);
            if (dx || dy) return -Pathing.angle(0, 0, dx, dy);
        }
        return super.getPerceivedRotation(tickPercent);
    }

    override get idlePoseId() {
        return this.submerged ? pose("seq.dohgadyle_idle_water") : pose("seq.dohgadyle_idle");
    }

    override get walkingPoseId() {
        return pose("seq.dohgadyle_walk");
    }

    override get deathAnimationId() {
        return pose("seq.dohgadyle_death");
    }

    override get deathAnimationLength() {
        return 5;
    }

    override visible() {
        return !this.submerged && super.visible();
    }

    play(seq: string) {
        const index = MUTTADILE_SEQS.indexOf(seq as (typeof MUTTADILE_SEQS)[number]);
        if (index >= 0 && seq !== "seq.dohgadyle_death") this.playAnimation(2 + index);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.npc.hp;
    }

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const dealt = this.fight.hit(this.npc, projectile.damage);
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.npc.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(gv(this.kind.npc)));
    }
}

/** Runs [MuttadileFight] against the engine: both Muttadiles, the meat tree and the submerged magic. */
class MuttadilesController extends Entity {
    readonly fight: MuttadileFight;
    private readonly fx: Fx;
    private readonly bridge: FxBridge;
    private readonly errands: Errands;
    private readonly small: MuttadileMob;
    private readonly large: MuttadileMob;
    private ticks = 0;
    private done = false;

    constructor(
        region: RoomRegion,
        private readonly player: Player,
        spots: { small: Tile; large: Tile; tree: Tile },
        treeRotation: number,
        seed: number,
    ) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        const scaling = CoxScaling.SOLO_MAXED;
        this.bridge = new FxBridge(region, player, (npc) => this.unitOf(npc));
        this.errands = new Errands(region, player);
        this.fight = new MuttadileFight(this.fx, scaling, spots, [WOODCUTTING], { canSee: () => this.largeSees() });
        const fight = this.fight;
        const strike = (mob: MuttadileMob, attack: Attack) => this.strike(mob, attack);
        this.small = new MuttadileMob(region, toTrainer(spots.small), fight.small, SMALL, fight, scaling, strike);
        this.large = new MuttadileMob(region, toTrainer(spots.large), fight.large, LARGE, fight, scaling, strike);
        region.addMob(this.small);
        region.addMob(this.large);
        region.addMob(
            new UseMob(region, toTrainer(spots.tree), {
                name: "Meat tree",
                size: TREE_SIZE,
                option: () => (fight.tree.alive ? "Chop" : null),
                use: () => this.goChop(),
                model: () => (fight.tree.alive ? "loc.raids_meat_tree_empty" : "loc.raids_meat_tree_full"),
                rotation: treeRotation,
                bar: () => ({ now: fight.tree.hp, max: fight.tree.maxHp }),
            }),
        );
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

    override draw() {}

    override create3dModel() {
        return null;
    }

    private unitOf(npc: SimNpc) {
        if (npc === this.fight.small) return this.small;
        if (npc === this.fight.large) return this.large;
        return undefined;
    }

    /** The submerged Muttadile looks out from the pool's edge: its own tiles sit inside the water scenery. */
    private largeSees(): boolean {
        const { x, y } = this.large.location;
        const p = this.player.location;
        for (let dx = -1; dx <= LARGE_SIZE; dx++)
            for (let dy = -1; dy <= LARGE_SIZE; dy++) {
                if (dx >= 0 && dx < LARGE_SIZE && dy >= 0 && dy < LARGE_SIZE) continue;
                if (LineOfSight.hasLineOfSight(this.region, x + dx, y - dy, p.x, p.y)) return true;
            }
        return false;
    }

    private goChop() {
        const tree = this.fight.tree;
        this.errands.start({
            at: toTrainer(tree.tile),
            size: TREE_SIZE,
            act: () => {
                if (!tree.alive) return 0;
                if (!this.player.inventory.some((item) => item instanceof Axe)) {
                    chat.push("You need an axe to chop down this tree.");
                    return 0;
                }
                this.player.playAnimation(gv("seq.human_woodcutting_dragon_axe"));
                this.fight.chop(WOODCUTTING);
                this.bridge.apply(this.fx.drain());
                return tree.alive ? CHOP_TICKS : 0;
            },
        });
    }

    override tick() {
        if (this.done) return;
        this.ticks++;
        this.errands.tick();
        this.fight.small.tile = toSim(this.small.location);
        this.fight.large.tile = toSim(this.large.location);
        this.bridge.pull();
        this.fx.tick();
        const cleared = this.fight.tick([this.bridge.sim]);
        for (const mob of [this.small, this.large]) {
            mob.aggro = mob.npc.alive && !mob.submerged ? this.player : undefined;
            mob.syncHitpoints();
            if (!mob.canBeAttacked() && this.player.aggro === mob) this.player.setAggro(null);
        }
        this.bridge.apply(this.fx.drain());
        if (cleared) {
            this.done = true;
            chat.push(`Muttadiles defeated in ${(this.ticks * 0.6).toFixed(1)}s.`, "00ff00");
            raidEvents.cleared();
        }
    }

    /** Bites land at once, stomps hit everyone beside it, spit and bolts fly for two ticks. */
    private strike(mob: MuttadileMob, attack: Attack) {
        const spec = ATTACKS[attack];
        const weapon = mob.weapons[spec.style];
        if (!spec.spot) {
            if (attack === "stomp" && !mob.inMelee(this.player)) return;
            this.bridge.npcHit(mob, weapon, spec.style, spec.protection, spec.factor);
            return;
        }
        this.fx.projectile(mob.npc, this.bridge.sim, spec.spot, TRAVEL_TICKS, MUTTADILE);
        this.bridge.npcHit(mob, weapon, spec.style, spec.protection, spec.factor, TRAVEL_TICKS);
        this.bridge.apply(this.fx.drain());
    }
}

/** The Muttadiles' swamp (layout 0): pool to the north-east, meat tree against the west wall. */
export class MuttadilesRegion extends RoomRegion {
    controller: MuttadilesController | null = null;

    constructor(loadouts: Loadout[] = [muttadilesLoadout]) {
        super(loadouts, "muttadiles", "Chambers of Xeric: Muttadiles");
    }

    protected get start() {
        return this.roomTile(16, 3);
    }

    protected setup(player: Player) {
        const spots = { tree: this.roomTile(4, 8), small: this.roomTile(12, 19), large: this.roomTile(18, 19) };
        this.controller = new MuttadilesController(this, player, spots, locFacing(0), this.seed);
        this.addEntity(this.controller);
    }
}
