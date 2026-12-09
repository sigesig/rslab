import { DelayedAction, Manticore, Random } from "osrs-sdk";
import { ColosseumPlayer } from "../ColosseumPlayer";
import { hostOf } from "../host";
import { level } from "../modifiers";

type Internals = {
    attackStyles: number[] | null;
    weapons: Record<string, { isBlockable(from: unknown, to: unknown, bonuses: unknown): boolean; damage: number }>;
    aggro: unknown;
};

const STYLE_OF = (orb: number) => (orb === 0 ? "range" : orb === 1 ? "magic" : "crush");

const baseFire = (Manticore.prototype as unknown as { fireProjectile(index: number): void }).fireProjectile;
const baseSelect = (Manticore.prototype as unknown as { selectAttackStyle(): number[] }).selectAttackStyle;

/**
 * The engine's manticore under Mantimayhem: two projectiles per orb (I), venom from a hit you don't pray
 * against (II), orbs in any order (III).
 */
export class ColosseumManticore extends Manticore {
    private get mayhem() {
        return level(hostOf(this.region)?.levels() ?? {}, "mantimayhem");
    }

    /** Replaces the engine's private fireProjectile (installed below): the triple throw calls it per orb. */
    mayhemFire(index: number) {
        const self = this as unknown as Internals;
        const fire = () => {
            const orb = self.attackStyles?.[index];
            const target = this.aggro;
            const style = orb === undefined ? null : STYLE_OF(orb);
            const blocked = style && target ? self.weapons[style].isBlockable(this, target, { attackStyle: style }) : true;
            baseFire.call(this, index);
            if (this.mayhem >= 2 && style && !blocked && self.weapons[style].damage > 0 && target instanceof ColosseumPlayer) {
                DelayedAction.registerDelayedNpcAction(new DelayedAction(() => target.poison.envenom(), 2));
            }
        };
        fire();
        if (this.mayhem >= 1) fire();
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
