import {
    CacheRenderModel,
    CacheRenderReferences,
    Location,
    Mob,
    Projectile,
    Region,
    UnitBonuses,
} from "osrs-sdk";
import { CombatStyle, SimNpc } from "../../core/actors";
import { OlmFight, OlmPart, Side } from "../olm/olm";
import { OLM_HEAD_SEQS, OLM_LEFT_SEQS, OLM_RIGHT_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";

const SEQS: Record<OlmPart, readonly Gameval[]> = { head: OLM_HEAD_SEQS, left: OLM_LEFT_SEQS, right: OLM_RIGHT_SEQS };
const LOCS: Record<OlmPart, Gameval> = { head: "loc.olm_head", left: "loc.olm_hand_left", right: "loc.olm_hand_right" };
const NAMES: Record<OlmPart, string> = { head: "Great Olm", left: "Great Olm (Left claw)", right: "Great Olm (Right claw)" };

/** The cache locs are eight tiles deep, so each model sits deeper in the wall than the unit's own tiles. */
const WALL_DEPTH_SHIFT: Record<OlmPart, number> = { head: 0.5, left: 1.5, right: 0.5 };
const ROTATION_EAST = -Math.PI / 2;
const ROTATION_WEST = Math.PI / 2;

/** Olm's footprint in the cache: 5 tiles deep from the wall, 8 tiles along it. */
export const OLM_PART_WIDTH = 5;

/**
 * One Olm part (head or claw) as an attackable, unmoving engine unit. The fight in [OlmFight] owns
 * hitpoints and hit rules; this mob mirrors them and routes every landing hit through the fight.
 */
/** Wiki infobox defence bonuses: each part is weak only to the style that is meant to kill it. */
const PART_DEFENCE: Record<OlmPart, { stab: number; slash: number; crush: number; magic: number; range: number }> = {
    head: { stab: 200, slash: 200, crush: 200, magic: 200, range: 50 },
    left: { stab: 50, slash: 50, crush: 50, magic: 200, range: 200 },
    right: { stab: 200, slash: 200, crush: 200, magic: 50, range: 200 },
};

export class OlmPartMob extends Mob {
    private idleIndex = 0;

    /** The Great Olm counts as draconic for dragonbane weapons (wiki). */
    readonly isDragon = true;

    constructor(
        region: Region,
        location: Location,
        readonly part: OlmPart,
        readonly npc: SimNpc,
        private readonly fight: OlmFight,
        private readonly side: Side,
    ) {
        super(region, location);
        this.autoRetaliate = false;
    }

    override mobName() {
        return NAMES[this.part];
    }

    override get combatLevel() {
        return this.part === "head" ? 1043 : this.part === "left" ? 750 : 549;
    }

    override setStats() {
        this.weapons = {};
        if (!this.npc) {
            super.setStats();
            return;
        }
        const defence = this.part === "head" ? 150 : 175;
        this.stats = { attack: 250, strength: 250, defence, range: 250, magic: this.part === "head" ? 250 : this.part === "left" ? 175 : 87, hitpoint: this.npc.maxHp };
        this.currentStats = { ...this.stats, hitpoint: this.npc.hp };
    }

    override get bonuses(): UnitBonuses {
        if (!this.part) return super.bonuses;
        const defence = PART_DEFENCE[this.part];
        return {
            attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
            defence,
            other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
        };
    }

    override get size() {
        return OLM_PART_WIDTH;
    }

    override get attackRange() {
        return 0;
    }

    override movementStep() {}

    override attackStep() {}

    override canMove() {
        return false;
    }

    override getPerceivedRotation() {
        return this.side === "east" ? ROTATION_EAST : ROTATION_WEST;
    }

    override getPerceivedLocation() {
        const depth = WALL_DEPTH_SHIFT[this.part] ?? 0;
        const shift = this.side === "east" ? depth : -depth;
        return { x: this.location.x + shift, y: this.location.y, z: 0 };
    }

    override get idlePoseId() {
        return this.idleIndex;
    }

    override get walkingPoseId() {
        return null;
    }

    override get deathAnimationLength() {
        return 3;
    }

    /** Plays [seq]; idle loops and the pose under the ground become the resting pose, anything else plays once. */
    play(seq: string) {
        const index = SEQS[this.part].indexOf(seq as Gameval);
        if (index < 0) return;
        if (/_(idle|initial)/.test(seq)) this.idleIndex = index + 1;
        else this.playAnimation(index + 1);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.npc.hp;
    }

    override addProjectile(projectile: Projectile) {
        this.fight.launched(this.npc, projectile.damage, styleOf(projectile.attackStyle));
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const dealt = this.fight.hit(this.npc, projectile.damage, styleOf(projectile.attackStyle));
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.npc.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.asset(`loc-${gv(LOCS[this.part])}`));
    }
}

function styleOf(attackStyle: string): CombatStyle {
    if (attackStyle === "magic") return "magic";
    if (attackStyle === "range" || attackStyle === "ranged") return "ranged";
    return "melee";
}
