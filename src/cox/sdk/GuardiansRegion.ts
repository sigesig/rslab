import {
    CacheRenderModel,
    CacheRenderReferences,
    CollisionType,
    Entity,
    LineOfSightMask,
    Location,
    MeleeWeapon,
    Mob,
    Player,
    Projectile,
    Region,
    Unit,
    UnitBonuses,
} from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Fx } from "../../core/fx";
import { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { GUARDIAN_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { raidEvents } from "../../app/raidEvents";
import { GUARDIAN_SIZE, GuardianFight } from "../rooms/guardians";
import { CoxScaling } from "../scaling";
import { guardiansLoadout } from "./CoxLoadout";
import { toSim, toTrainer } from "./coords";
import { FxBridge } from "./FxBridge";
import { DRAGON_PICKAXE_LEVEL, DragonPickaxe } from "./RaidItems";
import { RoomRegion } from "./RoomRegion";
import { UseMob } from "./UseMob";
import { uncapped } from "./RoomMob";

const CLEAVE_MAX = 20;
/** A solo maxed raider; the trainer player has no mining stat of its own. */
const MINING = 99;
const ATTACK_SEQ: Gameval = "seq.human_staff_pound";

const pose = (seq: Gameval) => 2 + GUARDIAN_SEQS.indexOf(seq as (typeof GUARDIAN_SEQS)[number]);

function fixedMax<T extends { _maxHit(from: Unit, to: Unit, bonuses: unknown): number }>(weapon: T, max: number): T {
    weapon._maxHit = () => max;
    return weapon;
}

/** A Guardian: stands where it was put, turns to whoever is beside it and cleaves or stomps. */
class GuardianMob extends Mob {
    constructor(
        region: Region,
        location: Location,
        readonly npc: SimNpc,
        private readonly fight: GuardianFight,
        private readonly scaling: CoxScaling,
        private readonly strike: (mob: GuardianMob) => boolean,
    ) {
        super(region, location);
        this.autoRetaliate = false;
        this.setStats();
    }

    override mobName() {
        return "Guardian";
    }

    override get combatLevel() {
        return 0;
    }

    override setStats() {
        if (!this.scaling) {
            super.setStats();
            return;
        }
        this.weapons = { slash: fixedMax(new MeleeWeapon(), CLEAVE_MAX) };
        const s = this.scaling;
        this.stats = { attack: s.offence(140), strength: s.offence(140), defence: s.defence(100), range: 1, magic: 1, hitpoint: this.npc.maxHp };
        this.currentStats = { ...this.stats, hitpoint: this.npc.hp };
    }

    override get bonuses(): UnitBonuses {
        return {
            attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
            defence: { stab: 80, slash: 180, crush: -10, magic: 0, range: 0 },
            other: { meleeStrength: 20, rangedStrength: 0, magicDamage: 1, prayer: 0 },
        };
    }

    override get size() {
        return GUARDIAN_SIZE;
    }

    override get attackSpeed() {
        return 4;
    }

    override get attackRange() {
        return 1;
    }

    override attackStyleForNewAttack() {
        return "slash";
    }

    override canMove() {
        return false;
    }

    override attackIfPossible() {
        if (!this.aggro || !this.isWithinMeleeRange()) {
            this.setHasLOS();
            return;
        }
        super.attackIfPossible();
    }

    override attack() {
        if (!this.aggro || this.aggro.dying >= 0) return false;
        if (!this.strike(this)) return false;
        this.playAnimation(pose(ATTACK_SEQ));
        return true;
    }

    override get idlePoseId() {
        return pose("seq.human_staffready_statue");
    }

    override get walkingPoseId() {
        return this.idlePoseId;
    }

    override get deathAnimationLength() {
        return 2;
    }

    play(seq: string) {
        const index = GUARDIAN_SEQS.indexOf(seq as (typeof GUARDIAN_SEQS)[number]);
        if (index >= 0) this.playAnimation(2 + index);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.npc.hp;
    }

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const weapon = projectile.from?.equipment?.weapon;
            const pickaxe = weapon instanceof DragonPickaxe ? DRAGON_PICKAXE_LEVEL : ((weapon as { pickaxeLevel?: number } | null)?.pickaxeLevel ?? null);
            const dealt = this.fight.hit(this.npc, uncapped(projectile, this.currentStats.hitpoint), MINING, pickaxe);
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.npc.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(gv(this.npc.type as Gameval)));
    }
}

const DEAD: Record<string, Gameval> = {
    "npc.raids_stoneguardians_left": "npc.raids_stoneguardians_left_dead",
    "npc.raids_stoneguardians_right": "npc.raids_stoneguardians_right_dead",
};

/** Runs [GuardianFight] against the engine: the two statues, their cleaves and falling rocks. */
class GuardiansController extends Entity {
    readonly fight: GuardianFight;
    readonly mobs: GuardianMob[];
    private readonly fx: Fx;
    private readonly bridge: FxBridge;
    private readonly cleave = fixedMax(new MeleeWeapon(), CLEAVE_MAX);
    private readonly rubble = new Set<SimNpc>();
    private ticks = 0;
    private done = false;

    constructor(
        region: RoomRegion,
        private readonly player: Player,
        spots: Tile[],
        seed: number,
    ) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        const scaling = CoxScaling.SOLO_MAXED;
        this.bridge = new FxBridge(region, player, (npc) => this.mobs.find((m) => m.npc === npc));
        this.fight = new GuardianFight(this.fx, spots, scaling.partySize, [MINING]);
        this.mobs = this.fight.guardians.map(
            (npc) => new GuardianMob(region, toTrainer(npc.tile), npc, this.fight, scaling, (mob) => this.attack(mob)),
        );
        for (const mob of this.mobs) region.addMob(mob);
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
        this.bridge.pull();
        this.fx.tick();
        for (const mob of this.mobs) {
            mob.aggro = mob.npc.alive ? this.player : undefined;
            mob.syncHitpoints();
            if (!mob.npc.alive && !this.rubble.has(mob.npc)) {
                this.rubble.add(mob.npc);
                const dead = DEAD[mob.npc.type];
                this.region.addMob(new UseMob(this.region, toTrainer(mob.npc.tile), { name: "Guardian", size: GUARDIAN_SIZE, option: () => null, use: () => {}, model: () => dead }));
            }
        }
        this.bridge.apply(this.fx.drain());
        if (this.fight.cleared) {
            this.done = true;
            chat.push(`Guardians destroyed in ${(this.ticks * 0.6).toFixed(1)}s.`, "00ff00");
            raidEvents.cleared();
        }
    }

    /** Three cleaves to every stomp; the stomp's rock falls where the player stood. */
    private attack(mob: GuardianMob): boolean {
        if (this.fight.chooseAttack() === "cleave") {
            this.bridge.npcHit(mob, this.cleave, "slash", "melee", 0);
            return true;
        }
        this.fight.stomp(toSim(this.player.location), this.bridge.sim);
        this.bridge.apply(this.fx.drain());
        return true;
    }
}

/** The Guardians' corridor (layout 0): two statues side by side, the way on behind them. */
export class GuardiansRegion extends RoomRegion {
    controller: GuardiansController | null = null;

    constructor(loadouts: Loadout[] = [guardiansLoadout]) {
        super(loadouts, "guardians", "Chambers of Xeric: Guardians");
    }

    protected get start() {
        return this.roomTile(15, 1);
    }

    protected setup(player: Player) {
        const spots = [this.roomTile(12, 21), this.roomTile(12, 17)];
        this.controller = new GuardiansController(this, player, spots, this.seed);
        this.addEntity(this.controller);
    }
}
