import { CacheRenderModel, CacheRenderReferences, Location, MagicWeapon, MeleeWeapon, Mob, Pathing, Projectile, RangedWeapon, Region, Unit, UnitBonuses } from "osrs-sdk";
import type { IncomingAttackRoll, IncomingAttackRollModifiers } from "osrs-sdk";
import { CombatStyle, SimNpc } from "../../core/actors";
import type { Gameval } from "../../generated/gamevals";
import { gv, npcLevel, npcTurnRate } from "../../assets";
import { styleOf, uncapped } from "./RoomMob";

/** Makes [weapon] roll 0..[max] on a hit, as the server does for CoX npcs whatever their strength. */
export function fixedMax<T extends { _maxHit(from: Unit, to: Unit, bonuses: never): number }>(weapon: T, max: number): T {
    weapon._maxHit = () => max;
    return weapon;
}

/** Makes [weapon] land exactly [damage] whenever its accuracy roll succeeds (ToA crocodile bites). */
export function fixedHit<T extends { _calculateHitDamage(from: Unit, to: Unit, bonuses: never): number; lastHitHit: boolean }>(weapon: T, damage: number): T {
    weapon._calculateHitDamage = function (this: T) {
        this.lastHitHit = true;
        return damage;
    };
    return weapon;
}

/** Whether [target] stands next to [mob] on one side, where a melee swing reaches. */
export function beside(mob: Unit, target: Unit): boolean {
    const t = target.location;
    const { x, y } = mob.location;
    const size = mob.size;
    const insideX = t.x >= x && t.x < x + size;
    const insideY = t.y <= y && t.y > y - size;
    return (insideY && (t.x === x - 1 || t.x === x + size)) || (insideX && (t.y === y + 1 || t.y === y - size));
}

/** Moves [mob] one tile the room's logic moved it, drawn as a step rather than a jump. */
export function stepMob(mob: Mob, at: Location) {
    mob.location = { ...at };
    mob.visualPath.push({ ...at, run: false });
    (mob as unknown as { visualMovementActive: boolean }).visualMovementActive = true;
}

/** The combat style of an attack on a unit, from its weapon's kind. */
function weaponStyle({ weapon, bonuses }: IncomingAttackRoll): CombatStyle {
    if (weapon instanceof MagicWeapon) return "magic";
    if (weapon instanceof RangedWeapon) return "ranged";
    return bonuses.attackStyle ? styleOf(bonuses.attackStyle) : "melee";
}

export interface MonsterSpec {
    name: string;
    npc: Gameval;
    /** The npc asset's extra sequences, in manifest order (pose index = 2 + position). */
    seqs: readonly Gameval[];
    size: number;
    stats: { attack: number; strength: number; defence: number; range: number; magic: number };
    bonuses: UnitBonuses;
    attackSpeed: number;
    /** Tiles it attacks from; a function when it changes with the fight (Akkha's melee vs. ranged). */
    reach: number | (() => number);
    /** Its standing pose; a function when it changes with the fight (Kephri stunned, then dead). */
    idle: Gameval | (() => Gameval);
    /** Its walk; a function when it changes with the fight (Dusk guarded or not). */
    walk: Gameval | (() => Gameval);
    death: Gameval;
    /** Ticks per drained stat point recovered (CoX npcs: Mod Ash's per-npc rates). */
    regenTicks: number;
    /** Runs one attack on the mob's target; false holds it. */
    attack: (mob: MonsterMob) => boolean;
    /** Still swings at a target standing under it, where the engine would hold the attack (Akkha). */
    hitsUnder?: boolean;
    /** Never walks: it fights from where it stands (the tightrope guardians on their ledges). */
    stationary?: boolean | (() => boolean);
    /** A unit the room's logic has it turn to face while the engine has no target for it (a crab after its raider). */
    faces?: () => Unit | null;
    /** False for npcs with no Attack option (shaman spawn, a frozen demon). */
    targetable?: boolean | (() => boolean);
    /** The model to show when it changes with the fight (frozen, thawed); defaults to [npc]. */
    model?: () => Gameval;
    /** No health bar over it (crabs never lose hitpoints; an immune shadow loses its bar). */
    noHealthBar?: boolean | (() => boolean);
    /** A meter drawn in place of its health bar, even when it can't be attacked (a warden's charge or shield); null hides it. */
    meter?: () => { now: number; max: number } | null;
    /** The protection prayers it has up, drawn over its head like a player's (Akkha). */
    overheads?: () => readonly ("Protect from Melee" | "Protect from Range" | "Protect from Magic")[];
    /** Extra right-click options after Attack (a crab's Smash). */
    options?: () => { option: string; use: () => void }[];
    /** Tiles from the floor to the top of its model: where its health bar sits and its projectiles start. Defaults to its size, at most [MAX_MOB_HEIGHT]. */
    height?: number;
    /** The style whose every attack lands the attacker's max hit (Apmeken's baboons). */
    weakTo?: CombatStyle;
    /** Applies the room's hit rules; defaults to plain damage. */
    hit?: (rolled: number, style: CombatStyle, by: Unit) => number;
    /** [hit] gets the roll before the engine capped it at the hitpoints left; set when [hit] cuts hits down. */
    uncappedHits?: boolean;
}

const MAX_MOB_HEIGHT = 4;

/** Npcs spawn facing south, the game's default, until something turns them (engine rotation: 0 east, -PI/2 south). */
const SPAWN_FACING = -Math.PI / 2;

/**
 * An ordinary raid monster (mystic, shaman, ice demon): walks at its target the engine's way, attacks
 * through the room's logic, mirrors one [SimNpc]'s hitpoints.
 */
export class MonsterMob extends Mob {
    private regen = 0;
    private shown: Gameval | null = null;
    /** Ticks it stays where it is, not walking or attacking (a shaman mid-leap). */
    busy = 0;
    /** Set once the fight is won: it never attacks again. */
    calm = false;

    constructor(
        region: Region,
        location: Location,
        readonly npc: SimNpc,
        readonly spec: MonsterSpec,
    ) {
        super(region, location);
        this.autoRetaliate = true;
        this.setStats();
        this.setRotationImmediate(SPAWN_FACING);
    }

    override mobName() {
        return this.spec?.name ?? "";
    }

    /** The engine puts a unit's health bar [size] tiles up; a 5x5 boss is far shorter than that. */
    override get height() {
        return this.spec?.height ?? Math.min(this.size, MAX_MOB_HEIGHT);
    }

    override get combatLevel() {
        return this.spec ? npcLevel(this.spec.npc) : 0;
    }

    /** The cache turn speed of the npc it shows now (Duke and the Hueycoatl never turn, the Leviathan turns slowly). */
    override get turnRate() {
        return this.spec ? npcTurnRate(this.spec.model?.() ?? this.spec.npc) : super.turnRate;
    }

    override setStats() {
        this.weapons = { crush: new MeleeWeapon() };
        if (!this.spec) {
            super.setStats();
            return;
        }
        this.stats = { ...this.spec.stats, hitpoint: this.npc.maxHp };
        this.currentStats = { ...this.stats, hitpoint: this.npc.hp };
    }

    override get bonuses(): UnitBonuses {
        return this.spec ? this.spec.bonuses : super.bonuses;
    }

    override get size() {
        return this.spec?.size ?? 1;
    }

    override get attackSpeed() {
        return this.spec?.attackSpeed ?? 4;
    }

    override get attackRange() {
        const reach = this.spec?.reach ?? 1;
        return typeof reach === "function" ? reach() : reach;
    }

    override attackStyleForNewAttack() {
        return "crush";
    }

    override canBeAttacked() {
        const targetable = this.spec?.targetable;
        const allowed = typeof targetable === "function" ? targetable() : targetable !== false;
        return allowed && super.canBeAttacked();
    }

    override contextActions(region: Region, x: number, y: number) {
        const attack = this.canBeAttacked() ? super.contextActions(region, x, y) : [];
        const extra = (this.spec?.options?.() ?? []).map(({ option, use }) => ({
            text: [
                { text: `${option} `, fillStyle: "white" },
                { text: this.mobName(), fillStyle: "yellow" },
            ],
            action: use,
        }));
        return [...attack, ...extra];
    }

    override incomingAttackRollModifiers(attack: IncomingAttackRoll): IncomingAttackRollModifiers {
        const weakTo = this.spec?.weakTo;
        if (weakTo && weaponStyle(attack) === weakTo) return { guaranteedHit: true, maxDamage: true };
        return super.incomingAttackRollModifiers(attack);
    }

    override canMove() {
        const stationary = this.spec?.stationary;
        return !(typeof stationary === "function" ? stationary() : stationary) && this.busy <= 0 && this.currentStats.hitpoint > 0 && !this.isDying();
    }

    override attackIfPossible() {
        if (this.busy > 0) {
            this.setHasLOS();
            return;
        }
        if (this.calm) {
            this.aggro = undefined;
            return;
        }
        if (this.spec?.hitsUnder && this.aggro && this.canAttack() !== false && this.attackDelay <= 0 && this.covers(this.aggro)) {
            this.setHasLOS();
            this.attack() && this.didAttack();
            return;
        }
        super.attackIfPossible();
    }

    /** Whether [target] stands on one of this mob's tiles. */
    covers(target: Unit): boolean {
        const t = target.location;
        const { x, y } = this.location;
        return t.x >= x && t.x < x + this.size && t.y <= y && t.y > y - this.size;
    }

    override attack() {
        if (this.calm || !this.aggro || this.aggro.dying >= 0) return false;
        return this.spec.attack(this);
    }

    override attackStep() {
        super.attackStep();
        const facing = this.aggro ? null : this.spec.faces?.();
        if (facing) {
            const from = this.location;
            const to = facing.location;
            if (from.x !== to.x || from.y !== to.y) this.lastRotation = -Pathing.angle(from.x + this.size / 2, from.y - this.size / 2, to.x + facing.size / 2, to.y - facing.size / 2);
        }
        if (this.busy > 0) this.busy--;
        this.syncModel();
        if (++this.regen % this.spec.regenTicks === 0) {
            for (const stat of ["attack", "strength", "defence", "range", "magic"] as const)
                if (this.currentStats[stat] < this.stats[stat]) this.currentStats[stat]++;
        }
    }

    /** Swaps in the model the fight shows now; a new model drops a running animation, so this goes before playing one. */
    private syncModel() {
        const model = this.spec.model?.() ?? this.spec.npc;
        if (this.shown !== null && model !== this.shown) this.invalidateModel();
        this.shown = model;
    }

    private pose(seq: Gameval): number {
        const index = this.spec.seqs.indexOf(seq);
        return index < 0 ? 0 : 2 + index;
    }

    override get idlePoseId() {
        if (!this.spec) return 0;
        const idle = this.spec.idle;
        return this.pose(typeof idle === "function" ? idle() : idle);
    }

    override get walkingPoseId() {
        if (!this.spec) return 1;
        const walk = this.spec.walk;
        return this.pose(typeof walk === "function" ? walk() : walk);
    }

    override get deathAnimationId() {
        return this.spec ? this.pose(this.spec.death) : null;
    }

    override get deathAnimationLength() {
        return 4;
    }

    play(seq: string) {
        if (seq === this.spec.death) return;
        const index = this.spec.seqs.indexOf(seq as Gameval);
        if (index < 0) return;
        this.syncModel();
        this.playAnimation(2 + index);
    }

    override drawHPBar(context: OffscreenCanvasRenderingContext2D, scale: number, verticalOffset?: number) {
        if (this.spec?.meter) {
            const meter = this.spec.meter();
            if (!meter) return;
            const [kept, keptMax] = [this.currentStats.hitpoint, this.stats.hitpoint];
            this.stats.hitpoint = meter.max;
            this.currentStats.hitpoint = Math.max(0, meter.now);
            super.drawHPBar(context, scale, verticalOffset);
            this.currentStats.hitpoint = kept;
            this.stats.hitpoint = keptMax;
            return;
        }
        const hidden = this.spec?.noHealthBar;
        if ((typeof hidden === "function" ? hidden() : hidden) || !this.canBeAttacked()) return;
        super.drawHPBar(context, scale, verticalOffset);
    }

    override drawOverheadPrayers(context: OffscreenCanvasRenderingContext2D, scale: number) {
        const names = this.spec?.overheads?.() ?? [];
        const prayers = this.region.players[0]?.prayerController;
        if (!prayers) return;
        names.forEach((name, i) => {
            const image = prayers.findPrayerByName(name)?.overheadImage();
            if (image) context.drawImage(image, -scale / 2 + (i - (names.length - 1) / 2) * scale, -scale * 2, scale, scale);
        });
    }

    /** Walks one tile the room's logic moved it, drawn as a step rather than a jump. */
    stepTo(at: Location) {
        stepMob(this, at);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.npc.hp;
    }

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const style = styleOf(projectile.attackStyle);
            const rolled = this.spec.uncappedHits ? uncapped(projectile, this.currentStats.hitpoint) : Math.max(0, projectile.damage);
            const dealt = this.spec.hit ? this.spec.hit(rolled, style, projectile.from) : Math.min(this.npc.hp, rolled);
            if (!this.spec.hit) this.npc.hp -= dealt;
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.npc.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    /** Shows [damage] the room's logic already took off its hitpoints (a siphon bouncing back). */
    splat(damage: number) {
        const projectile = new Projectile(null, damage, this, this, "typeless", { setDelay: 0 });
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            this.currentStats.hitpoint = this.npc.hp + damage;
        };
        super.addProjectile(projectile);
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(gv(this.spec.model?.() ?? this.spec.npc)));
    }
}
