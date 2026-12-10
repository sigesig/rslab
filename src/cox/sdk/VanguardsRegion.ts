import {
    CacheRenderModel,
    CacheRenderReferences,
    CollisionType,
    Entity,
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
import type { AttackBonuses, Loadout } from "osrs-sdk";
import { Protection } from "../../core/actors";
import { Fx } from "../../core/fx";
import { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { VANGUARD_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { raidEvents } from "../../app/raidEvents";
import { VANGUARD_SIZE, Vanguard, VanguardKind, VanguardsFight } from "../rooms/vanguards";
import { CoxScaling } from "../scaling";
import { vanguardsLoadout } from "./CoxLoadout";
import { toSim, toTrainer } from "./coords";
import { FxBridge } from "./FxBridge";
import { routeStep } from "./RoomMob";
import { RoomRegion } from "./RoomRegion";
import { VANGUARD_MAGIC, VANGUARD_RANGED } from "../projectiles";

/** Protection prayers let a quarter of a Vanguard's damage through (guess, docs/quirks.md). */
const PROTECTED_FACTOR = 0.25;
const HITS = 3;
const RANGED_REACH = 10;
const TRAVEL_TICKS = 2;
const BASE = { offence: 150, defence: 160 };

interface KindSpec {
    style: "crush" | "range" | "magic";
    protection: Protection;
    max: number;
    reach: number;
    spot: Gameval | null;
    idle: Gameval;
    attack: Gameval;
    bonuses: UnitBonuses;
}

const KINDS: Record<VanguardKind, KindSpec> = {
    melee: {
        style: "crush",
        protection: "melee",
        max: 18,
        reach: 1,
        spot: null,
        idle: "seq.vanguard_idle_melee",
        attack: "seq.vanguard_attack_melee",
        bonuses: {
            attack: { stab: 20, slash: 20, crush: 20, magic: 0, range: 0 },
            defence: { stab: 150, slash: 150, crush: 150, magic: 20, range: 400 },
            other: { meleeStrength: 10, rangedStrength: 0, magicDamage: 1, prayer: 0 },
        },
    },
    ranged: {
        style: "range",
        protection: "missiles",
        max: 22,
        reach: RANGED_REACH,
        spot: "spotanim.raids_vanguard_range_0",
        idle: "seq.vanguard_idle_ranged",
        attack: "seq.vanguard_attack_ranged",
        bonuses: {
            attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 40 },
            defence: { stab: 55, slash: 60, crush: 100, magic: 400, range: 300 },
            other: { meleeStrength: 0, rangedStrength: 25, magicDamage: 1, prayer: 0 },
        },
    },
    magic: {
        style: "magic",
        protection: "magic",
        max: 22,
        reach: RANGED_REACH,
        spot: "spotanim.raids_vanguard_magic",
        idle: "seq.vanguard_idle_magic",
        attack: "seq.vanguard_attack_magic",
        bonuses: {
            attack: { stab: 0, slash: 0, crush: 0, magic: 40, range: 0 },
            defence: { stab: 315, slash: 340, crush: 400, magic: 110, range: 50 },
            other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1.25, prayer: 0 },
        },
    },
};

/** The server rolls Vanguard damage as 0..max on a hit, whatever their strength. */
function fixedMax<T extends { _maxHit(from: Unit, to: Unit, bonuses: AttackBonuses): number }>(weapon: T, max: number): T {
    weapon._maxHit = () => max;
    return weapon;
}

const pose = (seq: Gameval) => 2 + VANGUARD_SEQS.indexOf(seq as (typeof VANGUARD_SEQS)[number]);

/**
 * One Vanguard. In its own form it holds its spot and attacks with the engine's timing (every four
 * ticks, three hits); asleep or shuffling it is a shell that can't be clicked and walks where the
 * fight says.
 */
class VanguardMob extends Mob {
    constructor(
        region: Region,
        location: Location,
        readonly vanguard: Vanguard,
        private readonly fight: VanguardsFight,
        private readonly scaling: CoxScaling,
        private readonly strike: (mob: VanguardMob) => void,
    ) {
        super(region, location);
        this.autoRetaliate = false;
        this.setStats();
    }

    get kind(): KindSpec {
        return KINDS[this.vanguard.kind];
    }

    get inShell(): boolean {
        return !this.fight || this.fight.mode === "dormant" || this.fight.mode === "shuffle";
    }

    override mobName() {
        return "Vanguard";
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
            crush: fixedMax(new MeleeWeapon(), max),
            range: fixedMax(new RangedWeapon(), max),
            magic: fixedMax(new MagicWeapon(), max),
        };
        const offence = this.scaling.offence(BASE.offence);
        this.stats = {
            attack: offence,
            strength: offence,
            defence: this.scaling.defence(BASE.defence),
            range: offence,
            magic: offence,
            hitpoint: this.vanguard.npc.maxHp,
        };
        this.currentStats = { ...this.stats, hitpoint: this.vanguard.npc.hp };
    }

    restoreStats() {
        this.currentStats = { ...this.stats, hitpoint: this.currentStats.hitpoint };
    }

    override get bonuses(): UnitBonuses {
        return this.vanguard ? this.kind.bonuses : super.bonuses;
    }

    override get size() {
        return VANGUARD_SIZE;
    }

    override get attackSpeed() {
        return 4;
    }

    override get attackRange() {
        return this.vanguard ? this.kind.reach : 1;
    }

    override attackStyleForNewAttack() {
        return this.kind.style;
    }

    override canBeAttacked() {
        return !this.inShell && this.currentStats.hitpoint > 0;
    }

    override contextActions(region: Region, x: number, y: number) {
        return this.canBeAttacked() ? super.contextActions(region, x, y) : [];
    }

    override canMove() {
        if (this.currentStats.hitpoint <= 0 || this.isDying()) return false;
        return this.fight.mode === "shuffle";
    }

    override getNextMovementStep() {
        const goal = this.fight.shuffleGoal(this.vanguard);
        if (!goal) return super.getNextMovementStep();
        const step = routeStep(this.region, this.location, this.size, toTrainer(goal));
        return { dx: step.x, dy: step.y };
    }

    override attackIfPossible() {
        if (this.inShell) {
            this.setHasLOS();
            return;
        }
        super.attackIfPossible();
    }

    override attack() {
        if (!this.aggro || this.aggro.dying >= 0) return false;
        this.strike(this);
        this.playAnimation(pose(this.kind.attack));
        return true;
    }

    override getPerceivedRotation(tickPercent: number) {
        const goal = this.fight?.shuffleGoal(this.vanguard);
        if (goal) {
            const trainer = toTrainer(goal);
            const dx = Math.sign(trainer.x - this.location.x);
            const dy = Math.sign(trainer.y - this.location.y);
            if (dx !== 0 || dy !== 0) return -Pathing.angle(0, 0, dx, dy);
        }
        return super.getPerceivedRotation(tickPercent);
    }

    override get idlePoseId() {
        if (!this.fight) return 0;
        if (this.fight.mode === "dormant") return pose("seq.vanguard_dormant");
        if (this.fight.mode === "shuffle") return pose("seq.vanguard_idle_basic");
        return pose(this.kind.idle);
    }

    override get walkingPoseId() {
        return this.fight?.mode === "shuffle" ? pose("seq.vanguard_walk") : this.idlePoseId;
    }

    override get deathAnimationId() {
        return pose("seq.vanguard_death");
    }

    override get deathAnimationLength() {
        return 5;
    }

    play(seq: string) {
        const index = VANGUARD_SEQS.indexOf(seq as (typeof VANGUARD_SEQS)[number]);
        if (index >= 0 && seq !== "seq.vanguard_death") this.playAnimation(2 + index);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.vanguard.npc.hp;
    }

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const dealt = this.fight.hit(this.vanguard, projectile.damage);
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.vanguard.npc.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(gv("npc.raids_vanguard_walking")));
    }
}

/** Runs [VanguardsFight] against the engine: positions in, volleys, shuffles and anims out. */
class VanguardsController extends Entity {
    readonly fight: VanguardsFight;
    readonly mobs: VanguardMob[];
    private readonly fx: Fx;
    private readonly bridge: FxBridge;
    private ticks = 0;
    private done = false;

    constructor(region: RoomRegion, private readonly player: Player, spawns: Tile[], seed: number) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        const scaling = CoxScaling.SOLO_MAXED;
        this.bridge = new FxBridge(region, player, (npc) => this.mobs.find((m) => m.vanguard.npc === npc));
        this.fight = new VanguardsFight(this.fx, scaling, spawns, 1, (v) => this.mobOf(v).restoreStats());
        this.mobs = this.fight.vanguards.map(
            (v) => new VanguardMob(region, toTrainer(v.npc.tile), v, this.fight, scaling, (mob) => this.volley(mob)),
        );
        for (const mob of this.mobs) region.addMob(mob);
    }

    private mobOf(v: Vanguard): VanguardMob {
        return this.mobs.find((m) => m.vanguard === v)!;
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

    override tick() {
        if (this.done) return;
        this.ticks++;
        for (const mob of this.mobs) mob.vanguard.npc.tile = toSim(mob.location);
        this.bridge.pull();
        this.fx.tick();
        const wasShuffling = this.fight.mode === "shuffle";
        const dead = this.fight.tick([this.bridge.sim]);
        const fighting = this.fight.mode === "fight";
        for (const mob of this.mobs) {
            const at = toTrainer(mob.vanguard.npc.tile);
            if (at.x !== mob.location.x || at.y !== mob.location.y) mob.setLocation(at);
            mob.aggro = fighting && mob.vanguard.npc.alive ? this.player : undefined;
            mob.syncHitpoints();
            if (mob.inShell && this.player.aggro === mob) this.player.setAggro(null);
        }
        if (wasShuffling && fighting) chat.push("The Vanguards take their new positions.");
        this.bridge.apply(this.fx.drain());
        if (dead) {
            this.done = true;
            chat.push(`Vanguards defeated in ${(this.ticks * 0.6).toFixed(1)}s.`, "00ff00");
            raidEvents.cleared();
        }
    }

    /**
     * Three hits: the melee Vanguard puts all three on its target; the others throw one at the target
     * and two at walkable tiles beside it, which only hurt whoever is standing there when they land.
     */
    private volley(mob: VanguardMob) {
        const kind = mob.kind;
        const weapon = mob.weapons[kind.style];
        if (!kind.spot) {
            for (let i = 0; i < HITS; i++) this.bridge.npcHit(mob, weapon, kind.style, kind.protection, PROTECTED_FACTOR);
            return;
        }
        const npc = mob.vanguard.npc;
        const target = toSim(this.player.location);
        this.fx.projectile(npc, this.bridge.sim, kind.spot, TRAVEL_TICKS, kind.style === "magic" ? VANGUARD_MAGIC : VANGUARD_RANGED);
        this.bridge.npcHit(mob, weapon, kind.style, kind.protection, PROTECTED_FACTOR, TRAVEL_TICKS);
        const walkable = (t: Tile) => !this.region.isMapBlocked(t.x, 63 - t.z, 1);
        for (const tile of this.fight.scatter(target, walkable)) {
            this.fx.projectile(npc, tile, kind.spot, TRAVEL_TICKS, kind.style === "magic" ? VANGUARD_MAGIC : VANGUARD_RANGED);
            this.fx.later(TRAVEL_TICKS, () => {
                const at = toSim(this.player.location);
                if (at.x === tile.x && at.z === tile.z)
                    this.bridge.npcHit(mob, weapon, kind.style, kind.protection, PROTECTED_FACTOR);
            });
        }
        this.bridge.apply(this.fx.drain());
    }
}

/** The Vanguards' chamber (layout 0): melee west, ranged east, magic north, entrance to the south. */
export class VanguardsRegion extends RoomRegion {
    controller: VanguardsController | null = null;

    constructor(loadouts: Loadout[] = [vanguardsLoadout]) {
        super(loadouts, "vanguards", "Chambers of Xeric: Vanguards");
    }

    protected get start() {
        return this.roomTile(17, 3);
    }

    protected setup(player: Player) {
        const spawns = [this.roomTile(11, 13), this.roomTile(19, 13), this.roomTile(15, 19)];
        this.controller = new VanguardsController(this, player, spawns, this.seed);
        this.addEntity(this.controller);
    }
}
