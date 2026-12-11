import { CacheRenderModel, CacheRenderReferences, Location, MeleeWeapon, Mob, Pathing, Projectile, Region, Unit, UnitBonuses } from "osrs-sdk";
import { CombatStyle, SimPlayer } from "../../core/actors";
import { TEKTON_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { TEKTON_SIZE, TektonFight } from "../rooms/tekton";
import { CoxScaling } from "../scaling";
import { uncapped } from "./RoomMob";

/** Pose indices: 0 and 1 are the npc's own stand and walk; extracted sequences follow from 2. */
const pose = (seq: Gameval) => 2 + TEKTON_SEQS.indexOf(seq as (typeof TEKTON_SEQS)[number]);

const BASE = { attack: 390, strength: 390, defence: 205, magic: 205 };
const STAT_REGEN_TICKS = 15;
const FACING_ANVIL = -Pathing.angle(0, 0, 0, -1);

/**
 * Tekton as an engine unit. [TektonFight] decides what he does; this mob walks where the fight
 * says, holds still otherwise, shows the right stance and swaps to the enraged bonuses (wiki values).
 */
export class TektonMob extends Mob {
    private regenTicks = 0;

    constructor(
        region: Region,
        location: Location,
        readonly fight: TektonFight,
        private readonly scaling: CoxScaling,
        private readonly simOf: (unit: unknown) => SimPlayer | undefined,
    ) {
        super(region, location);
        this.autoRetaliate = false;
        this.setRotationImmediate(FACING_ANVIL);
    }

    override mobName() {
        return this.fight?.enraged ? "Tekton (enraged)" : "Tekton";
    }

    override get combatLevel() {
        return 0;
    }

    override setStats() {
        this.weapons = { stab: new TektonSwing(), slash: new TektonSwing(), crush: new TektonSwing() };
        if (!this.scaling) {
            super.setStats();
            return;
        }
        const s = this.scaling;
        this.stats = {
            attack: s.offence(BASE.attack),
            strength: s.offence(BASE.strength),
            defence: s.defence(BASE.defence),
            range: 1,
            magic: s.defence(BASE.magic),
            hitpoint: this.fight.npc.maxHp,
        };
        this.currentStats = { ...this.stats, hitpoint: this.fight.npc.hp };
    }

    override get bonuses(): UnitBonuses {
        const enraged = this.fight?.enraged ?? false;
        return {
            attack: { stab: 64, slash: 64, crush: 64, magic: 0, range: 0 },
            defence: enraged
                ? { stab: 280, slash: 290, crush: 180, magic: 0, range: 0 }
                : { stab: 155, slash: 165, crush: 105, magic: 0, range: 0 },
            other: { meleeStrength: enraged ? 30 : 20, rangedStrength: 0, magicDamage: 1, prayer: 0 },
        };
    }

    override get size() {
        return TEKTON_SIZE;
    }

    /** Wiki: once he stops in his combat stance "it is not possible to walk under him". */
    override get blocksPlayers() {
        return this.fight?.mode === "stance";
    }

    override get attackSpeed() {
        return 3;
    }

    override get attackRange() {
        return 1;
    }

    override canMove() {
        if (!this.fight || this.currentStats.hitpoint <= 0 || this.isDying()) return false;
        if (this.fight.mode === "return") return true;
        return this.fight.mode === "approach" && super.canMove();
    }

    override getNextMovementStep() {
        const goal = this.fight.moveGoal;
        if (this.fight.mode === "approach" || !goal) return super.getNextMovementStep();
        const home = { x: goal.x, y: 63 - goal.z };
        return {
            dx: this.location.x + Math.sign(home.x - this.location.x),
            dy: this.location.y + Math.sign(home.y - this.location.y),
        };
    }

    /** Swings come from [TektonFight]; the engine's own attack loop stays out of it. */
    override attackIfPossible() {
        this.setHasLOS();
    }

    override attackStep() {
        super.attackStep();
        if (++this.regenTicks % STAT_REGEN_TICKS === 0) {
            for (const stat of ["attack", "strength", "defence", "magic"] as const)
                if (this.currentStats[stat] < this.stats[stat]) this.currentStats[stat]++;
        }
    }

    override getPerceivedRotation(tickPercent: number) {
        if (this.fight?.mode === "asleep" || this.fight?.mode === "anvil") return FACING_ANVIL;
        if (this.fight?.mode !== "return") return super.getPerceivedRotation(tickPercent);
        const home = this.fight.home;
        const dx = Math.sign(home.x - this.location.x);
        const dy = Math.sign(63 - home.z - this.location.y);
        if (dx === 0 && dy === 0) return super.getPerceivedRotation(tickPercent);
        return -Pathing.angle(0, 0, dx, dy);
    }

    override get idlePoseId() {
        if (!this.fight) return 0;
        switch (this.fight.mode) {
            case "asleep":
            case "anvil":
                return pose("seq.tekton_spawn");
            case "return":
                return pose(this.fight.enraged ? "seq.tekton_idle_enraged" : "seq.tekton_idle");
            default:
                return pose(this.fight.enraged ? "seq.tekton_ready_enraged" : "seq.tekton_ready");
        }
    }

    override get walkingPoseId() {
        return pose(this.fight?.enraged ? "seq.tekton_walk_enraged" : "seq.tekton_walk");
    }

    override get deathAnimationId() {
        return pose("seq.tekton_death");
    }

    override get deathAnimationLength() {
        return 5;
    }

    play(seq: string) {
        const index = TEKTON_SEQS.indexOf(seq as (typeof TEKTON_SEQS)[number]);
        if (index >= 0 && seq !== "seq.tekton_death") this.playAnimation(2 + index);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.fight.npc.hp;
    }

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const dealt = this.fight.hit(uncapped(projectile, this.currentStats.hitpoint), styleOf(projectile.attackStyle), this.simOf(projectile.from));
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.fight.npc.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(gv("npc.raids_tekton_fighting_standard")));
    }
}

/** Npc melee uses level + 9 (wiki max hits 52 / 59 enraged); the engine's player formula adds 8. */
class TektonSwing extends MeleeWeapon {
    override _strengthLevel(from: Unit) {
        return from.currentStats.strength + 9;
    }

    override _attackLevel(from: Unit) {
        return from.currentStats.attack + 9;
    }
}

function styleOf(attackStyle: string): CombatStyle {
    if (attackStyle === "magic") return "magic";
    if (attackStyle === "range" || attackStyle === "ranged") return "ranged";
    return "melee";
}
