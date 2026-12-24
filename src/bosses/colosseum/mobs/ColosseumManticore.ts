import { DelayedAction, Manticore, MagicWeapon, MeleeWeapon, Mob, Random, RangedWeapon } from "osrs-sdk";
import type { Unit } from "osrs-sdk";
import { npcShotOptions } from "../../../boss-kit/npcShot";
import { COLOSSEUM_ASSETS } from "../assets";
import { colosseumSound, playColosseumSound } from "../audio";
import { ColosseumPlayer } from "../ColosseumPlayer";
import { hostOf } from "../host";
import { level } from "../modifiers";
import { orbShot } from "../shots";

type Internals = { attackStyles: number[] | null };

const { rangeOrb, mageOrb, meleeOrb, rangeOrbImpact, mageOrbImpact, meleeOrbImpact } = COLOSSEUM_ASSETS.spotAnims;

/** The engine numbers its orbs 0 ranged, 1 magic, 2 melee. */
const ORBS = [
    { style: "range", projectile: rangeOrb.id, impact: rangeOrbImpact.id },
    { style: "magic", projectile: mageOrb.id, impact: mageOrbImpact.id },
    { style: "stab", projectile: meleeOrb.id, impact: meleeOrbImpact.id },
] as const;
const ORB_IMPACT_HEIGHT = 100 / 128;

const baseSelect = (Manticore.prototype as unknown as { selectAttackStyle(): number[] }).selectAttackStyle;

/**
 * The engine's manticore with its orbs as recorded in the game (Scim.GG, MIT: fortis-colosseum-facts-spec.md 6.8),
 * and under Mantimayhem: two projectiles per orb (I), venom from a hit you don't pray against (II), orbs in any order (III).
 */
export class ColosseumManticore extends Manticore {
    private get mayhem() {
        return level(hostOf(this.region)?.levels() ?? {}, "mantimayhem");
    }

    override setStats() {
        super.setStats();
        this.weapons = { stab: new MeleeWeapon(), range: new RangedWeapon(), magic: new MagicWeapon() };
    }

    override canMeleeIfClose() {
        return "" as never;
    }

    /** It doesn't start charging on its first ticks in the arena. */
    override attackStep() {
        if (!(this as unknown as Internals).attackStyles && this.attackDelay > 0) Mob.prototype.attackStep.call(this);
        else super.attackStep();
    }

    override dead() {
        super.dead();
        playColosseumSound("manticoreDeath");
    }

    override get deathAnimationLength() {
        return 5;
    }

    override hitSound(damaged: boolean) {
        return damaged ? colosseumSound("manticoreHurt") : null;
    }

    /** Replaces the engine's private fireProjectile (installed below): the triple throw calls it per orb. */
    mayhemFire(index: number) {
        const orb = (this as unknown as Internals).attackStyles?.[index];
        const target = this.aggro;
        if (orb === undefined || !target || this.dying >= 0) return;
        if (index === 0) playColosseumSound("manticoreThrow");
        this.throwOrb(index, ORBS[orb], target);
        if (this.mayhem >= 1) this.throwOrb(index, ORBS[orb], target);
    }

    private throwOrb(index: number, { style, projectile, impact }: (typeof ORBS)[number], target: Unit) {
        const weapon = this.weapons[style];
        const flight = npcShotOptions(orbShot(index), this, target);
        const blocked = weapon.isBlockable(this, target, { attackStyle: style });
        weapon.attack(
            this,
            target,
            { attackStyle: style, magicBaseSpellDamage: style === "magic" ? this.magicMaxHit() : undefined },
            { ...flight, cancelOnDeath: true, visuals: { ...flight.visuals, spotAnim: { id: projectile } } },
        );
        if (blocked || !weapon.lastHitHit) return;
        const damage = weapon.damage;
        DelayedAction.registerDelayedNpcAction(
            new DelayedAction(() => {
                if (this.dying >= 0) return;
                target.addSpotAnim({ id: impact, channel: "impact", height: ORB_IMPACT_HEIGHT });
                playColosseumSound("orbLand");
                if (this.mayhem >= 2 && damage > 0 && target instanceof ColosseumPlayer) target.poison.envenom();
            }, 1),
        );
    }

    /** Replaces the engine's private selectAttackStyle. */
    mayhemSelect(): number[] {
        const self = this as unknown as Internals;
        const known = self.attackStyles;
        const styles = baseSelect.call(this);
        if (!known && this.mayhem >= 3) {
            const shuffled = [0, 1, 2];
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = Math.floor(Random.get() * (i + 1));
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            const coordinated = this.region.mobs.some(
                (mob) => mob instanceof Manticore && (mob as unknown) !== this && mob.dying < 0 && (mob as unknown as Internals).attackStyles !== null,
            );
            if (!coordinated) {
                self.attackStyles = shuffled;
                return shuffled;
            }
        }
        return styles;
    }
}

const proto = ColosseumManticore.prototype as unknown as Record<string, unknown>;
proto.fireProjectile = proto.mayhemFire;
proto.selectAttackStyle = proto.mayhemSelect;
