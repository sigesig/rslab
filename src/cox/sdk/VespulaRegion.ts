import {
    CacheRenderModel,
    CacheRenderReferences,
    CollisionType,
    Entity,
    ImageLoader,
    Item,
    LineOfSightMask,
    Location,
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
import type { ItemName, Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Fx } from "../../core/fx";
import { VESPULA_FLYING } from "../projectiles";
import { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { GRUB_SEQS, SOLDIER_SEQS, VESPULA_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { raidEvents } from "../../app/raidEvents";
import { GRUB_METER, GRUB_SIZE, Grub, PORTAL_SIZE, SOLDIER_SIZE, VESPULA_SIZE, VespulaFight } from "../rooms/vespula";
import { CoxScaling } from "../scaling";
import { vespulaLoadout } from "./CoxLoadout";
import { toSim, toTrainer, locFacing } from "./coords";
import { Errands } from "./Errand";
import { FxBridge } from "./FxBridge";
import { LocEntity } from "./LocEntity";
import { RoomMob, styleOf } from "./RoomMob";
import { RoomRegion } from "./RoomRegion";
import { UseMob } from "./UseMob";

const SPIT_MAX = 14;
const PORTAL_SIGHT = 10;
const SPIT_POISON = 20;
const SPIT_REACH = 10;
const SPIT_TRAVEL = 2;
const BITE_MAX = 14;
const BITE_POISON = 15;
const BLOSSOM_ICON = `item-icons/${gv("obj.raids_vespula_herb")}.png`;

const vespulaPose = (seq: Gameval) => 2 + VESPULA_SEQS.indexOf(seq as (typeof VESPULA_SEQS)[number]);
const grubPose = (seq: Gameval) => 2 + GRUB_SEQS.indexOf(seq as (typeof GRUB_SEQS)[number]);
const soldierPose = (seq: Gameval) => 2 + SOLDIER_SEQS.indexOf(seq as (typeof SOLDIER_SEQS)[number]);

function fixedMax<T extends { _maxHit(from: Unit, to: Unit, bonuses: unknown): number }>(weapon: T, max: number): T {
    weapon._maxHit = () => max;
    return weapon;
}

/** A medivaemia blossom, picked from the roots round the room and fed to lux grubs. */
class Blossom extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(BLOSSOM_ICON);
    }

    override get itemName(): ItemName {
        return "Medivaemia blossom" as ItemName;
    }

    override get inventoryImage() {
        return BLOSSOM_ICON;
    }
}

const hasBlossom = (player: Player) => player.inventory.some((item) => item instanceof Blossom);

/** Walks [player] next to a [size] target at [at] and runs [act] once there. */

const BLOSSOM_REGROW = 20;

interface Root {
    at: Location;
    rotation: number;
    regrowAt: number;
}

/**
 * Vespula as an engine unit: flies (or, grounded, walks) in the model the fight's mode calls for,
 * spits every three ticks once provoked and sweeps in front of the portal while enraged.
 */
class VespulaMob extends Mob {
    private shownAs: Gameval | null = null;

    constructor(
        region: Region,
        location: Location,
        private readonly fight: VespulaFight,
        private readonly scaling: CoxScaling,
        private readonly spit: (mob: VespulaMob) => void,
        private readonly halberd: () => boolean,
    ) {
        super(region, location);
        this.autoRetaliate = false;
        this.setStats();
    }

    get npcType(): Gameval {
        if (!this.fight) return "npc.raids_vespula_flying";
        if (this.fight.mode === "grounded") return "npc.raids_vespula_walking";
        return this.fight.mode === "enraged" ? "npc.raids_vespula_enraged" : "npc.raids_vespula_flying";
    }

    override mobName() {
        return "Vespula";
    }

    override get combatLevel() {
        return 0;
    }

    override setStats() {
        if (!this.scaling) {
            super.setStats();
            return;
        }
        this.weapons = { range: fixedMax(new RangedWeapon(), SPIT_MAX) };
        const s = this.scaling;
        this.stats = {
            attack: s.offence(150),
            strength: s.offence(150),
            defence: s.defence(88),
            range: s.offence(150),
            magic: s.defence(88),
            hitpoint: this.fight.vespula.maxHp,
        };
        this.currentStats = { ...this.stats, hitpoint: this.fight.vespula.hp };
    }

    override get bonuses(): UnitBonuses {
        return {
            attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
            defence: { stab: 0, slash: 0, crush: 0, magic: 70, range: 60 },
            other: { meleeStrength: -8, rangedStrength: -8, magicDamage: 1, prayer: 0 },
        };
    }

    override get size() {
        return VESPULA_SIZE;
    }

    override get attackSpeed() {
        return 3;
    }

    override get attackRange() {
        return SPIT_REACH;
    }

    override attackStyleForNewAttack() {
        return "range";
    }

    override canMove() {
        return !!this.fight?.moveGoal && this.currentStats.hitpoint > 0;
    }

    /** She flies, so she crosses the hive in straight steps. */
    override getNextMovementStep() {
        const goal = toTrainer(this.fight.moveGoal!);
        return { dx: this.location.x + Math.sign(goal.x - this.location.x), dy: this.location.y + Math.sign(goal.y - this.location.y) };
    }

    /** Enraged she flies over the hive, which the engine's walking rules would stop. */
    override movementStep() {
        if (this.fight?.mode !== "enraged" || this.currentStats.hitpoint <= 0) {
            super.movementStep();
            return;
        }
        this.setHasLOS();
        const { dx, dy } = this.getNextMovementStep();
        if (dx === this.location.x && dy === this.location.y) return;
        this.location = { x: dx, y: dy };
        this.visualPath.push({ ...this.location, run: false });
        this.visualMovementActive = true;
    }

    override attackIfPossible() {
        if (this.fight.mode !== "flying" || !this.fight.provoked) {
            this.setHasLOS();
            return;
        }
        super.attackIfPossible();
    }

    override attack() {
        if (!this.aggro || this.aggro.dying >= 0) return false;
        this.spit(this);
        this.playAnimation(vespulaPose("seq.vespula_attack_ranged_flying"));
        return true;
    }

    override attackStep() {
        super.attackStep();
        if (this.shownAs !== this.npcType) {
            if (this.shownAs) this.invalidateModel();
            this.shownAs = this.npcType;
        }
    }

    override getPerceivedRotation(tickPercent: number) {
        const goal = this.fight?.moveGoal;
        if (goal) {
            const t = toTrainer(goal);
            const dx = Math.sign(t.x - this.location.x), dy = Math.sign(t.y - this.location.y);
            if (dx || dy) return -Pathing.angle(0, 0, dx, dy);
        }
        return super.getPerceivedRotation(tickPercent);
    }

    override get idlePoseId() {
        if (this.fight?.mode === "grounded") return vespulaPose("seq.vespula_idle");
        return vespulaPose("seq.vespula_flying");
    }

    override get walkingPoseId() {
        return this.fight?.mode === "grounded" ? vespulaPose("seq.vespula_walk") : vespulaPose("seq.vespula_flying");
    }

    override get deathAnimationId() {
        return this.fight?.mode === "grounded" ? vespulaPose("seq.vespula_death_walking") : vespulaPose("seq.vespula_death_flying");
    }

    override get deathAnimationLength() {
        return 5;
    }

    play(seq: string) {
        const index = VESPULA_SEQS.indexOf(seq as (typeof VESPULA_SEQS)[number]);
        if (index >= 0) this.playAnimation(2 + index);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.fight.vespula.hp;
    }

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const dealt = this.fight.hit(this.fight.vespula, projectile.damage, styleOf(projectile.attackStyle), this.halberd());
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.fight.vespula.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(gv(this.npcType)));
    }
}

/** A vespine soldier: chases the player and bites (poison 15) until it dies or explodes. */
class SoldierMob extends Mob {
    constructor(
        region: Region,
        location: Location,
        readonly npc: SimNpc,
        private readonly fight: VespulaFight,
        private readonly scaling: CoxScaling,
        private readonly bite: (mob: SoldierMob) => void,
    ) {
        super(region, location);
        this.autoRetaliate = true;
        this.setStats();
    }

    override mobName() {
        return "Vespine soldier";
    }

    override get combatLevel() {
        return 0;
    }

    override setStats() {
        if (!this.scaling) {
            super.setStats();
            return;
        }
        this.weapons = { stab: fixedMax(new MeleeWeapon(), BITE_MAX) };
        const s = this.scaling;
        this.stats = { attack: s.offence(150), strength: s.offence(150), defence: s.defence(40), range: 1, magic: s.defence(40), hitpoint: this.npc.maxHp };
        this.currentStats = { ...this.stats, hitpoint: this.npc.hp };
    }

    override get bonuses(): UnitBonuses {
        return {
            attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
            defence: { stab: 0, slash: 0, crush: 0, magic: 30, range: 0 },
            other: { meleeStrength: -8, rangedStrength: 0, magicDamage: 1, prayer: 0 },
        };
    }

    override get size() {
        return SOLDIER_SIZE;
    }

    override get attackSpeed() {
        return 4;
    }

    override get attackRange() {
        return 1;
    }

    override attackStyleForNewAttack() {
        return "stab";
    }

    override attack() {
        if (!this.aggro || this.aggro.dying >= 0) return false;
        if (!this.grounded) this.play("seq.vespula_attack_melee_flying");
        this.bite(this);
        return true;
    }

    get grounded(): boolean {
        return !!this.fight && this.fight.soldierGrounded(this.npc);
    }

    override get idlePoseId() {
        return soldierPose(this.grounded ? "seq.vespula_idle" : "seq.vespula_flying");
    }

    override get walkingPoseId() {
        return soldierPose(this.grounded ? "seq.vespine_walk" : "seq.vespula_flying");
    }

    override get deathAnimationId() {
        return soldierPose("seq.vespine_explode");
    }

    override get deathAnimationLength() {
        return 3;
    }

    play(seq: string) {
        const index = SOLDIER_SEQS.indexOf(seq as (typeof SOLDIER_SEQS)[number]);
        if (index >= 0) this.playAnimation(2 + index);
    }

    syncHitpoints() {
        this.currentStats.hitpoint = this.npc.hp;
    }

    override addProjectile(projectile: Projectile) {
        const beforeHit = projectile.beforeHit.bind(projectile);
        projectile.beforeHit = () => {
            beforeHit();
            const dealt = this.fight.hit(this.npc, projectile.damage, styleOf(projectile.attackStyle));
            projectile.damage = dealt;
            this.currentStats.hitpoint = this.npc.hp + dealt;
        };
        super.addProjectile(projectile);
    }

    private shownGrounded: boolean | null = null;

    /** Drops the flying model for the walking one once the soldier lands. */
    syncModel() {
        const grounded = this.grounded;
        if (this.shownGrounded !== null && grounded !== this.shownGrounded) this.invalidateModel();
        this.shownGrounded = grounded;
    }

    override create3dModel() {
        const npc = this.grounded ? "npc.raids_vespula_vespine_walking" : "npc.raids_vespula_vespine_flying";
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(gv(npc)));
    }
}

const GRUB_MODEL: Record<string, Gameval> = {
    healthy: "npc.raids_vespula_caterpillar_healthy",
    sickly: "npc.raids_vespula_caterpillar_healthy",
    infected: "npc.raids_vespula_caterpillar_healthy",
    dead: "npc.raids_vespula_caterpillar_dead",
};
const GRUB_IDLE: Record<string, Gameval> = {
    healthy: "seq.luxgrub_idle_healthy",
    sickly: "seq.luxgrub_idle_sickly",
    infected: "seq.luxgrub_idle_infected",
    dead: "seq.luxgrub_dead",
};

/** Runs [VespulaFight] against the engine: grubs, roots, soldiers, the portal and her spit. */
class VespulaController extends Entity {
    readonly fight: VespulaFight;
    private readonly fx: Fx;
    private readonly bridge: FxBridge;
    private readonly vespula: VespulaMob;
    private readonly portal: RoomMob;
    private readonly grubMobs = new Map<Grub, UseMob>();
    private readonly soldiers = new Map<SimNpc, SoldierMob>();
    private readonly spitWeapon = fixedMax(new RangedWeapon(), SPIT_MAX);
    private readonly biteWeapon = fixedMax(new MeleeWeapon(), BITE_MAX);
    private readonly errands: Errands;
    private ticks = 0;
    private done = false;

    constructor(
        region: RoomRegion,
        private readonly player: Player,
        spots: { portal: Tile; vespula: Tile; grubs: Tile[] },
        roots: { tile: Tile; ori: number }[],
        seed: number,
    ) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        const scaling = CoxScaling.SOLO_MAXED;
        this.bridge = new FxBridge(region, player, (npc) => this.unitOf(npc));
        this.errands = new Errands(region, player);
        this.fight = new VespulaFight(this.fx, scaling, spots, {
            freeNear: (t, r) => {
                for (let d = 0; d <= r; d++)
                    for (let dx = -d; dx <= d; dx++)
                        for (let dz = -d; dz <= d; dz++) {
                            const at = { x: t.x + dx, z: t.z + dz };
                            const l = toTrainer(at);
                            if (!region.isMapBlocked(l.x, l.y, SOLDIER_SIZE)) return at;
                        }
                return t;
            },
        });
        const fight = this.fight;
        const halberd = () => /halberd/i.test(player.equipment.weapon?.itemName ?? "");
        this.vespula = new VespulaMob(region, toTrainer(fight.vespula.tile), fight, scaling, (mob) => this.spit(mob), halberd);
        region.addMob(this.vespula);
        this.portal = new RoomMob(region, fight.portal, {
            name: "Abyssal portal",
            npc: "npc.raids_vespula_portal",
            seqs: [],
            size: PORTAL_SIZE,
            stats: { attack: 1, strength: 1, defence: scaling.defence(176), range: 1, magic: scaling.defence(176) },
            bonuses: () => ({
                attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                defence: { stab: 0, slash: 0, crush: 0, magic: 60, range: 140 },
                other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
            }),
            hit: (rolled, style) => fight.hit(fight.portal, rolled, style),
            regenTicks: 45,
        }, toTrainer(fight.portal.tile));
        region.addMob(this.portal);
        for (const grub of fight.grubs) {
            const mob = new UseMob(region, toTrainer(grub.home), {
                name: "Lux grub",
                size: GRUB_SIZE,
                option: () => (grub.state !== "dead" && grub.state !== "healthy" ? "Feed" : null),
                use: () => this.goFeed(grub),
                model: () => GRUB_MODEL[grub.state],
                pose: () => grubPose(GRUB_IDLE[grub.state]),
                bar: () => ({ now: grub.state === "dead" ? 0 : grub.meter, max: GRUB_METER }),
            });
            region.addMob(mob);
            this.grubMobs.set(grub, mob);
        }
        for (const spot of roots) {
            const root: Root = { at: toTrainer(spot.tile), rotation: locFacing(spot.ori), regrowAt: 0 };
            region.addMob(
                new UseMob(region, root.at, {
                    name: "Medivaemia root",
                    size: 2,
                    option: () => (this.ticks >= root.regrowAt ? "Pick" : null),
                    use: () => this.goPick(root),
                    model: () => (this.ticks >= root.regrowAt ? "loc.raids_vespula_herb" : "loc.raids_vespula_herb_empty"),
                    rotation: root.rotation,
                }),
            );
        }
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
        if (npc === this.fight.vespula) return this.vespula;
        if (npc === this.fight.portal) return this.portal;
        const grub = this.fight.grubs.find((g) => g.npc === npc);
        if (grub) return this.grubMobs.get(grub);
        return this.soldiers.get(npc);
    }

    private goFeed(grub: Grub) {
        this.errands.start({
            at: toTrainer(grub.home),
            size: GRUB_SIZE,
            act: () => {
                const slot = this.player.inventory.findIndex((item) => item instanceof Blossom);
                if (slot < 0) {
                    chat.push("You need a medivaemia blossom to feed the grub.");
                    return 0;
                }
                if (this.fight.feed(grub)) this.player.inventory[slot] = null as never;
                return 0;
            },
        });
    }

    private goPick(root: Root) {
        this.errands.start({
            at: root.at,
            size: 2,
            act: () => {
                if (this.ticks < root.regrowAt) return 0;
                const free = this.player.openInventorySlots();
                if (free.length === 0) {
                    chat.push("You don't have enough inventory space.");
                    return 0;
                }
                this.player.inventory[free[0]] = new Blossom();
                this.player.playAnimation(gv("seq.human_pickuptable"));
                chat.push("You pick a medivaemia blossom.");
                root.regrowAt = this.ticks + BLOSSOM_REGROW;
                return 0;
            },
        });
    }

    override tick() {
        if (this.done) return;
        this.ticks++;
        this.errands.tick();
        this.fight.vespula.tile = toSim(this.vespula.location);
        for (const [npc, mob] of this.soldiers) npc.tile = toSim(mob.location);
        this.bridge.pull();
        this.fx.tick();
        const cleared = this.fight.tick([this.bridge.sim]);
        const fight = this.fight;
        const hunting = (fight.mode === "flying" && fight.provoked) || fight.mode === "enraged";
        this.vespula.aggro = hunting && fight.vespula.alive ? this.player : undefined;
        this.vespula.syncHitpoints();
        this.portal.syncHitpoints();
        this.reconcileSoldiers();
        this.bridge.apply(this.fx.drain());
        if (cleared) {
            this.done = true;
            this.vespula.syncHitpoints();
            chat.push(`Vespula's portal destroyed in ${(this.ticks * 0.6).toFixed(1)}s.`, "00ff00");
            raidEvents.cleared();
        }
    }

    private reconcileSoldiers() {
        for (const soldier of this.fight.soldiers) {
            if (this.soldiers.has(soldier)) continue;
            const mob = new SoldierMob(this.region, toTrainer(soldier.tile), soldier, this.fight, CoxScaling.SOLO_MAXED, (m) => this.bitePlayer(m));
            mob.aggro = this.player;
            this.region.addMob(mob);
            this.soldiers.set(soldier, mob);
        }
        for (const [npc, mob] of this.soldiers) {
            mob.syncHitpoints();
            mob.syncModel();
            if (!npc.alive && !this.fight.soldiers.includes(npc)) this.soldiers.delete(npc);
        }
    }

    private spit(mob: VespulaMob) {
        this.fx.projectile(this.fight.vespula, this.bridge.sim, "spotanim.raids_vespula_poison", SPIT_TRAVEL, VESPULA_FLYING);
        const damage = this.bridge.npcHit(mob, this.spitWeapon, "range", "missiles", 0, SPIT_TRAVEL);
        if (damage > 0) this.bridge.poison.apply(SPIT_POISON);
        this.bridge.apply(this.fx.drain());
    }

    private bitePlayer(mob: SoldierMob) {
        const damage = this.bridge.npcHit(mob, this.biteWeapon, "stab", "melee", 0);
        if (damage > 0) this.bridge.poison.apply(BITE_POISON);
    }
}

/** Vespula's chamber (layout 0): the hive in the middle, the portal on it, roots down the west side. */
export class VespulaRegion extends RoomRegion {
    controller: VespulaController | null = null;

    constructor(loadouts: Loadout[] = [vespulaLoadout]) {
        super(loadouts, "vespula", "Chambers of Xeric: Vespula");
    }

    protected get start() {
        return this.roomTile(17, 2);
    }

    /** The server clears projectile blockers within 10 tiles of the portal so it can be shot from the walkway. */
    protected override seeThrough(x: number, y: number) {
        const portal = toTrainer(this.roomTile(17, 21));
        return Math.max(Math.abs(x - portal.x), Math.abs(y - portal.y)) <= PORTAL_SIGHT;
    }

    protected setup(player: Player) {
        const spots = {
            portal: this.roomTile(17, 21),
            vespula: this.roomTile(16, 8),
            grubs: [this.roomTile(13, 13), this.roomTile(20, 13), this.roomTile(12, 5), this.roomTile(22, 8)],
        };
        const roots = [
            { tile: this.roomTile(2, 4), ori: 0 },
            { tile: this.roomTile(2, 7), ori: 2 },
            { tile: this.roomTile(2, 21), ori: 3 },
            { tile: this.roomTile(3, 23), ori: 3 },
            { tile: this.roomTile(4, 2), ori: 3 },
            { tile: this.roomTile(5, 23), ori: 2 },
        ];
        this.controller = new VespulaController(this, player, spots, roots, this.seed);
        this.addEntity(this.controller);
    }
}
