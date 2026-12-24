import { MagicWeapon, MeleeWeapon, Player, Projectile, RangedWeapon, Region } from "osrs-sdk";
import type { IncomingAttackRoll, IncomingAttackRollModifiers, Loadout, Weapon } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { FxEvent } from "../../core/fx";
import { Tile, tileKey } from "../../core/tile";
import { toTrainer, locFacing } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { PropMob } from "../../boss-kit/PropMob";
import { LocOps, besideFootprint } from "../../boss-kit/LocOp";
import type { Gameval } from "../../generated/gamevals";
import { gv } from "../../assets";
import { DOOM_SEQS, DoomNpc, LARVA_SEQS, NODE_SEQS, SHIELD_SEQS, doomNpcFor } from "./assets";
import { DoomFight, EarthNode, Larva, LARVA_NPC, LARVA_PRAYS, LarvaKind, OrbStyle, PLAYER_START, SIZE, combatLevelOf, isGiant, onFloor } from "./doom";

/** Infobox (Doom of Mokhaiotl, every delve): +210 melee, +125 magic, +120 ranged attack; 300 stab/slash, 60 crush, 160 magic and ranged defence. */
const BONUSES = {
    attack: { stab: 210, slash: 210, crush: 210, magic: 125, range: 120 },
    defence: { stab: 300, slash: 300, crush: 60, magic: 160, range: 160 },
    other: { meleeStrength: 45, rangedStrength: 50, magicDamage: 1.3, prayer: 0 },
};
const STATS = { attack: 300, strength: 190, defence: 90, range: 110, magic: 275 };

const NO_BONUSES = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};
const NO_STATS = { attack: 1, strength: 1, defence: 1, range: 1, magic: 1 };

/** Demonbane weapons and spells (wiki "Demonbane weapons"); holy water doesn't touch the Doom's shield. */
const DEMONBANE = /^(silverlight|darklight|arclight|emberlight|scorching bow|burning claws|purging staff|inferior demonbane|superior demonbane|dark demonbane|demonbane)/i;
/** The Eye of Ayak kills larvae like demonbane, but doesn't stop the shield's charge (wiki). */
const AYAK = /^eye of ayak/i;
const HOLY_WATER = /^holy water/i;

const nameOf = (weapon: unknown) => {
    const w = weapon as { itemName?: string; spellName?: string; name?: string } | null;
    return String(w?.itemName ?? w?.spellName ?? w?.name ?? "");
};

const LARVA_NAMES: Record<LarvaKind, string> = {
    plain: "Demonic larva",
    praysMelee: "Demonic larva",
    praysMissiles: "Demonic larva",
    praysMagic: "Demonic larva",
    melee: "Demonic melee larva",
    magic: "Demonic magic larva",
    ranged: "Demonic range larva",
    giantMagic: "Giant demonic magic larva",
    giantRanged: "Giant demonic range larva",
};

const OVERHEAD: Record<OrbStyle, "Protect from Melee" | "Protect from Range" | "Protect from Magic"> = {
    melee: "Protect from Melee",
    ranged: "Protect from Range",
    magic: "Protect from Magic",
};

/** What a player's hit carried while it flew: whether it was demonbane (for the shield) and whether it kills larvae like demonbane. */
/** The player's attack delay once the engine has counted a tick off a delay set to 0. */
const PASSED_DELAY = -1;

interface Incoming {
    bane: boolean;
    larvaBane: boolean;
}

function incomingOf(projectile: Projectile): Incoming {
    const name = nameOf(projectile.weapon);
    const bane = DEMONBANE.test(name);
    return { bane, larvaBane: bane || AYAK.test(name) || HOLY_WATER.test(name) };
}

/** Remembers what each hit on [mob] carried until it lands, and tells [fired] an attack was launched. */
function trackIncoming(mob: { current: Incoming | null; fired?: (incoming: Incoming) => void }, projectile: Projectile) {
    const incoming = incomingOf(projectile);
    mob.fired?.(incoming);
    const beforeHit = projectile.beforeHit.bind(projectile);
    projectile.beforeHit = () => {
        mob.current = incoming;
        beforeHit();
    };
}

/** The Doom: moved only by the fight (its car-phase zooms), turns slowly at the player, and swaps its npc bundle with its form. */
const SHIELD_BLUE = "#2f7dff";

class DoomMob extends MonsterMob {
    /** Which npc bundle is drawn: the one holding the sequence it last started (see DOOM_GROUPS). */
    bundle: DoomNpc = "npc.dom_boss";
    current: Incoming | null = null;
    fired?: (incoming: Incoming) => void;

    constructor(
        region: Region,
        readonly fight: DoomFight,
        spec: MonsterSpec,
    ) {
        super(region, toTrainer(fight.boss.tile), fight.boss, spec);
    }

    override mobName() {
        const form = this.fight?.form;
        return form === "shielded" ? "Doom of Mokhaiotl (Shielded)" : form === "burrowed" ? "Doom of Mokhaiotl (Burrowed)" : "Doom of Mokhaiotl";
    }

    /** Shielded, the boss health overlay turns blue and shows the shield (wiki). */
    bossBar() {
        return this.fight?.form === "shielded" ? { ...this.fight.shownHp, fill: SHIELD_BLUE } : null;
    }

    override drawHPBar(context: OffscreenCanvasRenderingContext2D, scale: number, verticalOffset?: number) {
        if (this.fight?.form !== "shielded" || !this.fight.present) return super.drawHPBar(context, scale, verticalOffset);
        const { now, max } = this.fight.shownHp;
        const width = this.healthBarWidth;
        const y = verticalOffset ?? -(this.size / 2) * scale;
        context.fillStyle = "red";
        context.fillRect(-width / 2, y, width, 5);
        context.fillStyle = SHIELD_BLUE;
        context.fillRect(-width / 2, y, (Math.max(0, now) / max) * width, 5);
    }

    override get combatLevel() {
        return this.fight ? combatLevelOf(this.fight.level) : 0;
    }

    override canMove() {
        return false;
    }

    /** Its despawn runs 7 ticks (210 client cycles). */
    override get deathAnimationLength() {
        return 7;
    }

    override play(seq: string) {
        this.bundle = doomNpcFor(seq) ?? this.bundle;
        super.play(seq);
    }

    override dead() {
        this.bundle = "npc.dom_boss";
        this.invalidateModel();
        super.dead();
    }

    /** Charging, shielded and burrowed it never dodges (wiki: guaranteed accuracy on those phases). */
    override incomingAttackRollModifiers(attack: IncomingAttackRoll): IncomingAttackRollModifiers {
        if (this.fight.alwaysHits) return { guaranteedHit: true, maxDamage: false };
        return super.incomingAttackRollModifiers(attack);
    }

    override addProjectile(projectile: Projectile) {
        trackIncoming(this, projectile);
        super.addProjectile(projectile);
    }

    /** Drawn sliding a whole zoom's chunk in one tick. */
    glide(at: { x: number; y: number }) {
        const tiles = Math.max(Math.abs(at.x - this.location.x), Math.abs(at.y - this.location.y));
        this.location = { ...at };
        this.visualPath.push({ ...at, run: tiles > 1 });
        (this as unknown as { visualMovementActive: boolean }).visualMovementActive = true;
    }

    readonly isDemon = true;
}

/** A demonic larva: crawls where the fight moves it, prays what its colour says, dies to two hits (one demonbane). */
class LarvaMob extends MonsterMob {
    current: Incoming | null = null;
    fired?: (incoming: Incoming) => void;

    constructor(
        region: Region,
        readonly larva: Larva,
        spec: MonsterSpec,
    ) {
        super(region, toTrainer(larva.npc.tile), larva.npc, spec);
    }

    override incomingAttackRollModifiers(): IncomingAttackRollModifiers {
        return { guaranteedHit: true, maxDamage: false };
    }

    override addProjectile(projectile: Projectile) {
        trackIncoming(this, projectile);
        super.addProjectile(projectile);
    }

    /** Whether the hits in the air will kill it. */
    get doomed(): boolean {
        const coming = this.incomingProjectiles.reduce((sum, p) => {
            const style: OrbStyle = p.weapon instanceof MagicWeapon ? "magic" : p.weapon instanceof RangedWeapon ? "ranged" : "melee";
            return sum + (LARVA_PRAYS[this.larva.kind].includes(style) ? 0 : incomingOf(p).larvaBane ? 2 : 1);
        }, 0);
        return coming >= this.larva.npc.hp;
    }

    readonly isDemon = true;
}

/** Volatile earth: any hit destroys it. */
class NodeMob extends MonsterMob {
    fired?: (incoming: Incoming) => void;

    override incomingAttackRollModifiers(): IncomingAttackRollModifiers {
        return { guaranteedHit: true, maxDamage: false };
    }

    override addProjectile(projectile: Projectile) {
        this.fired?.(incomingOf(projectile));
        super.addProjectile(projectile);
    }

    get doomed(): boolean {
        return this.incomingProjectiles.length > 0;
    }
}

export class DoomController extends MonsterRoomController {
    readonly fight: DoomFight;
    boss: DoomMob | null = null;
    private readonly weapons: Record<OrbStyle | "slash", Weapon> = { melee: new MeleeWeapon(), slash: new MeleeWeapon(), ranged: new RangedWeapon(), magic: new MagicWeapon() };
    private readonly larvaMobs = new Map<Larva, LarvaMob>();
    private readonly nodeMobs = new Map<EarthNode, MonsterMob>();
    private shieldMob: PropMob | null = null;
    private readonly rockMobs = new Map<string, { mob: UseMob; move: number }>();
    private readonly acidMobs = new Map<string, UseMob>();
    private hole: { mob: UseMob; at: Tile; move: number[] } | null = null;
    private readonly ops: LocOps;
    private readonly walls: (t: Tile) => boolean;

    constructor(region: RoomRegion, player: Player, seed: number, startLevel: number) {
        super(region, player, seed, "Doom of Mokhaiotl");
        this.ops = new LocOps(region, player);
        const grid = region as unknown as { mapMove: Uint8Array; tileCollisionFlagIndex(x: number, y: number): number };
        const baseMove = grid.mapMove.slice();
        this.walls = (t: Tile) => {
            if (t.x < 0 || t.z < 0 || t.x >= 64 || t.z >= 64) return true;
            return (baseMove[grid.tileCollisionFlagIndex(t.x, 63 - t.z)] & Region.MAP_FULL) !== 0;
        };
        this.fight = new DoomFight(
            this.fx,
            this.bridge.sim,
            {
                walkable: (t) => onFloor(t) && !this.walls(t),
                roll: (style, max, sure) => (sure ? Math.max(1, this.fx.random.nextInt(max + 1)) : this.roll(style, max)),
                doomed: (npc) => {
                    const mob = this.mobs.get(npc);
                    return mob instanceof LarvaMob && mob.doomed;
                },
                envenom: () => this.bridge.poison.envenom(),
                strengthBonus: () => player.bonuses?.other?.meleeStrength ?? 0,
                restore: (hitpoints, prayer, special) => {
                    const stats = player.currentStats;
                    stats.hitpoint = Math.min(player.stats.hitpoint, stats.hitpoint + hitpoints);
                    stats.prayer = Math.min(player.stats.prayer ?? 99, (stats.prayer ?? 0) + prayer);
                    stats.specialAttack = Math.min(100, stats.specialAttack + special);
                },
                bossSpot: (spot) => this.boss?.addSpotAnim({ id: gv(spot as Gameval), channel: "doom" }),
                playOn: (npc, seq) => this.mobs.get(npc)?.play(seq),
            },
            startLevel,
        );
    }

    /** One run of delves never ends; the room stands down while the Doom is dead and wakes when it digs out again. */
    protected get cleared() {
        return false;
    }

    protected override get won() {
        return this.fight.dead;
    }

    protected override awake(mob: MonsterMob) {
        return mob === this.boss && this.fight.present;
    }

    /** One of its attacks through the engine's accuracy against the player, for 0..[max]. */
    private roll(style: OrbStyle | "slash", max: number): number {
        const boss = this.boss;
        if (!boss) return 0;
        const weapon = this.weapons[style];
        weapon._maxHit = () => max;
        const bonuses = {
            attackStyle: style === "slash" ? "slash" : style === "melee" ? "crush" : style === "ranged" ? "range" : "magic",
            styleBonus: 0,
            voidMultiplier: 1,
            gearMeleeMultiplier: 1,
            gearMageMultiplier: 1,
            gearRangeMultiplier: 1,
            overallMultiplier: 1,
        };
        weapon._calculatePrayerEffects(boss, this.player, bonuses);
        weapon.rollDamage(boss, this.player, bonuses);
        return Math.max(0, weapon.damage);
    }

    /** The delay the player had left when an attack was let through it, or null when none was. */
    private heldDelay: number | null = null;
    private letThrough: Incoming | null = null;
    /** The charge whose one early punish was used. */
    private punishedCharge = -1;

    /**
     * Larvae, volatile earth and the melee punish can be attacked while an earlier attack's delay runs (wiki). A
     * demonbane weapon or the Eye of Ayak adds none of its own on a larva or volatile earth; anything else restarts
     * the delay. Hits already on their way to finish the target hold the player's fire.
     */
    private attacksThroughDelay() {
        const player = this.player;
        if (this.heldDelay !== null) {
            const left = this.heldDelay - 1;
            if (!this.letThrough) player.attackDelay = left + (player.attackDelay - PASSED_DELAY);
            else if (this.letThrough.larvaBane) player.attackDelay = left + Math.max(0, player.attackDelay - player.attackSpeed);
            this.heldDelay = null;
            this.letThrough = null;
        }
        const target = player.aggro;
        const small = target instanceof LarvaMob || target instanceof NodeMob;
        if (small && target.doomed) {
            player.attackDelay = Math.max(player.attackDelay, 2);
            return;
        }
        const charge = this.fight.charge;
        const punish = target !== null && target === this.boss && charge?.kind === "melee" && charge.startedAt !== this.punishedCharge && player.equipment.weapon instanceof MeleeWeapon && !player.manualSpellCastSelection;
        if (!small && !punish) return;
        this.heldDelay = Math.max(1, player.attackDelay);
        player.attackDelay = 0;
        (target as LarvaMob | NodeMob | DoomMob).fired = (incoming) => {
            this.letThrough = punish ? { bane: false, larvaBane: false } : incoming;
            if (punish) this.punishedCharge = charge!.startedAt;
        };
    }

    protected step() {
        this.ops.tick();
        this.fight.tick();
        this.attacksThroughDelay();
        this.syncBoss();
        this.syncLarvae();
        this.syncNodes();
        this.syncShield();
        this.syncRocks();
        this.syncAcid();
        this.syncHole();
        const boss = this.boss;
        if (boss) {
            for (const damage of this.fight.bossSplats.splice(0)) boss.splat(damage);
            for (const healed of this.fight.bossHeals.splice(0)) boss.splat(-healed);
        }
        this.bridge.apply(this.fx.drain().filter((e: FxEvent) => e.kind !== "npc-anim" || this.mobs.has(e.npc)));
    }

    private bossSpec(fight: DoomFight): MonsterSpec {
        let mob: DoomMob | null = null;
        return {
            name: "Doom of Mokhaiotl",
            npc: "npc.dom_boss",
            seqs: DOOM_SEQS,
            size: SIZE,
            stats: STATS,
            bonuses: BONUSES,
            attackSpeed: 1,
            reach: 40,
            idle: () => (mob?.bundle === "npc.dom_boss_burrowed" ? "seq.dom_burrow_idle" : "seq.dom_idle"),
            walk: "seq.dom_burrowed_movement",
            death: "seq.dom_despawn",
            regenTicks: 1_000_000,
            stationary: true,
            targetable: () => fight.present && !fight.shieldBroken,
            model: () => mob?.bundle ?? "npc.dom_boss",
            meter: () => (fight.present ? fight.shownHp : null),
            overheads: () => (fight.praysDistance ? ["Protect from Range", "Protect from Magic"] : []),
            attack: () => false,
            height: 4,
            uncappedHits: true,
            hit: (rolled, style) => {
                const incoming = mob?.current ?? null;
                if (mob) mob.current = null;
                return fight.bossHit(rolled, style === "melee" ? "melee" : style === "ranged" ? "ranged" : "magic", incoming?.bane ?? false);
            },
            bind: (m: DoomMob) => (mob = m),
        } as MonsterSpec & { bind: (m: DoomMob) => void };
    }

    /** A fresh Doom each delve (the engine removes the last one after its despawn), turned at the player. */
    private syncBoss() {
        const fight = this.fight;
        if (fight.present && (!this.boss || this.boss.npc !== fight.boss)) {
            if (this.boss) this.remove(this.boss.npc);
            const spec = this.bossSpec(fight);
            const mob = new DoomMob(this.region, fight, spec);
            (spec as MonsterSpec & { bind: (m: DoomMob) => void }).bind(mob);
            this.boss = this.add(mob);
            this.region.setBoss(mob);
            mob.play("seq.dom_burrowed_emerge");
        }
        const boss = this.boss;
        if (!boss || boss.dying >= 0 || boss.npc !== fight.boss) return;
        if (fight.present) boss.aggro = this.player;
        const at = toTrainer(fight.boss.tile);
        if (at.x !== boss.location.x || at.y !== boss.location.y) boss.glide(at);
    }

    private larvaSpec(larva: Larva): MonsterSpec {
        const fight = this.fight;
        let mob: LarvaMob | null = null;
        const spec: MonsterSpec = {
            name: LARVA_NAMES[larva.kind],
            npc: LARVA_NPC[larva.kind] as Gameval,
            seqs: LARVA_SEQS,
            size: larva.size,
            stats: NO_STATS,
            bonuses: NO_BONUSES,
            attackSpeed: 4,
            reach: 1,
            idle: "seq.npc_demonic_grub_walk",
            walk: "seq.npc_demonic_grub_walk",
            death: "seq.npc_demonic_grub_death",
            regenTicks: 1_000_000,
            stationary: true,
            attack: () => false,
            height: isGiant(larva.kind) ? 2 : 1,
            overheads: () => LARVA_PRAYS[larva.kind].map((s) => OVERHEAD[s]),
            hit: (_rolled, style) => {
                const incoming = mob?.current ?? null;
                if (mob) mob.current = null;
                const dealt = fight.larvaHit(larva, style === "melee" ? "melee" : style === "ranged" ? "ranged" : "magic", incoming?.larvaBane ?? false);
                return dealt;
            },
        };
        return Object.assign(spec, { bind: (m: LarvaMob) => (mob = m) });
    }

    private syncLarvae() {
        for (const larva of this.fight.larvae) {
            if (this.larvaMobs.has(larva) || larva.gone) continue;
            const spec = this.larvaSpec(larva) as MonsterSpec & { bind: (m: LarvaMob) => void };
            const mob = new LarvaMob(this.region, larva, spec);
            spec.bind(mob);
            this.add(mob);
            this.larvaMobs.set(larva, mob);
            mob.play("seq.npc_demonic_grub_spawn");
        }
        for (const [larva, mob] of [...this.larvaMobs]) {
            if (!larva.gone) continue;
            if (larva.npc.alive) this.remove(larva.npc);
            else if (this.region.mobs.includes(mob)) continue;
            this.mobs.delete(larva.npc);
            this.larvaMobs.delete(larva);
        }
    }

    private syncNodes() {
        const fight = this.fight;
        for (const node of fight.nodes) {
            if (this.nodeMobs.has(node) || node.gone || node.popped) continue;
            const mob = new NodeMob(this.region, toTrainer(node.npc.tile), node.npc, {
                name: "Volatile earth",
                npc: "npc.dom_shockwave_path_node",
                seqs: NODE_SEQS,
                size: 1,
                stats: NO_STATS,
                bonuses: NO_BONUSES,
                attackSpeed: 4,
                reach: 1,
                idle: "seq.area_node_idle",
                walk: "seq.area_node_idle",
                death: "seq.area_node_pop",
                regenTicks: 1_000_000,
                stationary: true,
                targetable: () => !node.popped && !node.gone && !fight.earthShield,
                noHealthBar: true,
                attack: () => false,
                hit: () => fight.nodeHit(node),
            });
            this.add(mob);
            this.nodeMobs.set(node, mob);
            mob.play("seq.area_node_spawn");
        }
        for (const [node, mob] of [...this.nodeMobs]) {
            if (!node.gone || node.popped) {
                if (node.popped && !this.region.mobs.includes(mob)) {
                    this.mobs.delete(node.npc);
                    this.nodeMobs.delete(node);
                }
                continue;
            }
            this.remove(node.npc);
            this.nodeMobs.delete(node);
        }
    }

    private syncShield() {
        const shield = this.fight.earthShield;
        if (!shield) {
            if (this.shieldMob) this.region.removeMob(this.shieldMob);
            this.shieldMob = null;
            return;
        }
        const at = toTrainer(shield.tile);
        if (!this.shieldMob) {
            this.shieldMob = new PropMob(this.region, at, { name: "Earthen shield", npc: "npc.dom_shockwave_shield", seqs: SHIELD_SEQS, size: 3, idle: "seq.shield_idle" });
            this.region.addMob(this.shieldMob);
            this.shieldMob.play("seq.shield_spawn");
            this.shieldShown = false;
        } else if (this.shieldMob.location.x !== at.x || this.shieldMob.location.y !== at.y) this.shieldMob.glide(at);
        if (shield.dissolving && !this.shieldShown) {
            this.shieldShown = true;
            this.shieldMob.play("seq.shield_death");
        }
    }

    private shieldShown = false;

    /** Rocks: drawn, and solid to the player until a car zoom or a slam breaks them. */
    private syncRocks() {
        const grid = this.region as unknown as { mapMove: Uint8Array; tileCollisionFlagIndex(x: number, y: number): number };
        for (const [key, rock] of this.fight.rocks) {
            if (this.rockMobs.has(key)) continue;
            const at = toTrainer(rock);
            const mob = new UseMob(this.region, at, {
                name: "Rock",
                size: 1,
                option: () => null,
                use: () => {},
                model: () => "loc.dom_rock",
                rotation: locFacing((rock.x * 7 + rock.z * 3) % 4),
                noOutline: true,
                passable: true,
            });
            const index = grid.tileCollisionFlagIndex(at.x, at.y);
            this.rockMobs.set(key, { mob, move: grid.mapMove[index] });
            grid.mapMove[index] |= Region.MAP_FULL;
            this.region.addMob(mob);
        }
        for (const [key, shown] of [...this.rockMobs]) {
            if (this.fight.rocks.has(key)) continue;
            const index = grid.tileCollisionFlagIndex(shown.mob.location.x, shown.mob.location.y);
            grid.mapMove[index] = shown.move;
            this.region.removeMob(shown.mob);
            this.rockMobs.delete(key);
        }
    }

    /** Acid blood: walkable, drawn where it lies unless a rock covers it. */
    private syncAcid() {
        for (const [key, acid] of this.fight.acid) {
            if (acid.hidden || this.acidMobs.has(key)) continue;
            const mob = new UseMob(this.region, toTrainer(acid.tile), {
                name: "Acid blood",
                size: 1,
                option: () => null,
                use: () => {},
                model: () => "loc.dom_acidpool",
                rotation: locFacing(acid.rotation),
                noOutline: true,
                passable: true,
            });
            this.acidMobs.set(key, mob);
            this.region.addMob(mob);
        }
        for (const [key, mob] of [...this.acidMobs]) {
            const acid = this.fight.acid.get(key);
            if (acid && !acid.hidden) continue;
            this.region.removeMob(mob);
            this.acidMobs.delete(key);
        }
    }

    /** The burrow hole the dead Doom leaves: solid, Descend from beside it for the next delve. */
    private syncHole() {
        const grid = this.region as unknown as { mapMove: Uint8Array; tileCollisionFlagIndex(x: number, y: number): number };
        const at = this.fight.hole;
        if (this.hole && (!at || tileKey(at) !== tileKey(this.hole.at))) {
            this.footprint(this.hole.at).forEach((t, i) => (grid.mapMove[grid.tileCollisionFlagIndex(t.x, t.y)] = this.hole!.move[i]));
            this.region.removeMob(this.hole.mob);
            this.hole = null;
        }
        if (!at || this.hole) return;
        const from = () => besideFootprint(at.x, at.z, SIZE, SIZE).map(toTrainer);
        const mob = new UseMob(this.region, toTrainer(at), {
            name: "Burrow hole",
            size: SIZE,
            option: () => "Investigate",
            use: () => {},
            options: () => [
                { option: "Investigate", use: () => this.ops.start(from(), () => this.fx.message("The burrow leads deeper. Descend for the next delve level; the sim keeps no loot.")) },
                { option: "Descend", use: () => this.ops.start(from(), () => this.fight.descend()) },
            ],
            model: () => "loc.dom_descend_hole",
            noOutline: false,
            passable: true,
        });
        const tiles = this.footprint(at);
        const move = tiles.map((t) => grid.mapMove[grid.tileCollisionFlagIndex(t.x, t.y)]);
        for (const t of tiles) grid.mapMove[grid.tileCollisionFlagIndex(t.x, t.y)] |= Region.MAP_FULL;
        this.hole = { mob, at, move };
        this.region.addMob(mob);
    }

    private footprint(sw: Tile): { x: number; y: number }[] {
        const out: { x: number; y: number }[] = [];
        for (let dx = 0; dx < SIZE; dx++) for (let dz = 0; dz < SIZE; dz++) out.push(toTrainer({ x: sw.x + dx, z: sw.z + dz }));
        return out;
    }

    /** Seconds since the first delve began, for the run time. */
    get runSeconds(): number {
        return this.fight.startedAt === 0 ? 0 : (this.fight.ticks - this.fight.startedAt) * 0.6;
    }
}

/** The Doom's arena under the Tlati rainforest (region 14180): the player lands by the south wall, it digs out in the middle. */
export class DoomRegion extends RoomRegion {
    controller: DoomController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly startLevel = 1,
    ) {
        super(loadouts, "doom", "Doom of Mokhaiotl");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new DoomController(this, player, this.seed, this.startLevel);
        this.addEntity(this.controller);
        this.controller.fx.message(
            "Doom of Mokhaiotl: pray against each orb as it lands, punish its beam charge with melee, kill larvae before they reach it and bring demonbane for its shield.",
            "ff981f",
        );
    }
}
