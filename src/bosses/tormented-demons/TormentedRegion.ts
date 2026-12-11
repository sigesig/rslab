import { CacheRenderModel, CacheRenderReferences, MagicWeapon, MeleeWeapon, Player, PoweredStaff, Projectile, RangedWeapon, Region, Unit } from "osrs-sdk";
import type { IncomingAttackRoll, IncomingAttackRollModifiers, Loadout } from "osrs-sdk";
import { CombatStyle, SimNpc } from "../../core/actors";
import { Tile } from "../../core/tile";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController, magicDelay, thrownDelay } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { styleOf } from "../../cox/sdk/RoomMob";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { DEMON_SEQS, FLAMES_OUT_MODELS } from "./assets";
import {
    AUTO_MAX,
    ATTACK_SPEED,
    Attack,
    BOMB_LANDS,
    Demon,
    PLAYER_START,
    PROTECTION_OF,
    RANGED_REACH,
    SINGLE_BOMB_LANDS,
    SIZE,
    TormentedFight,
} from "./tormented";
import { tormentedLoadouts } from "./loadouts";

/** Infobox: +400 melee attack, +10 strength, +300 magic and ranged attack (+5 damage each); stab 75, slash 175, crush 68, magic 5, ranged 140/150/90. */
const BONUSES = {
    attack: { stab: 400, slash: 400, crush: 400, magic: 300, range: 300 },
    defence: { stab: 75, slash: 175, crush: 68, magic: 5, range: 150 },
    other: { meleeStrength: 10, rangedStrength: 5, magicDamage: 1.05, prayer: 0 },
};
const STATS = { attack: 255, strength: 255, defence: 150, range: 255, magic: 255 };

/** Wiki "demonbane weapons" plus spells: the fire shield doesn't reduce them. Abyssal weapons are matched by name. */
const DEMONBANE = /^(silverlight|darklight|arclight|emberlight|scorching bow|purging staff|burning claws|bone claws|holy water|demonbane|superior demonbane|dark demonbane|inferior demonbane)/i;
const HEAVY_RANGED = /crossbow|ballista/i;
const LIGHT_RANGED = /dart|knife|knives|thrownaxe|blowpipe/i;
/** Ranged defence by the weapon's class (infobox light 140, standard 150, heavy 90). */
const RANGED_DEFENCE = { light: 140, standard: 150, heavy: 90 } as const;

function rangedDefenceOf(name: string): number {
    if (HEAVY_RANGED.test(name)) return RANGED_DEFENCE.heavy;
    if (LIGHT_RANGED.test(name)) return RANGED_DEFENCE.light;
    return RANGED_DEFENCE.standard;
}

const nameOf = (weapon: unknown) => String((weapon as { itemName?: string } | null)?.itemName ?? "");
/** Projectile heights from the server's capture (cache units above the floor). */
const MAGIC_HEIGHTS = { start: 344, end: 120, angle: 0, progress: 160 };
const RANGED_HEIGHTS = { start: 400, end: 120, angle: 10, progress: 200 };
const BOMB_HEIGHTS = { start: 344, end: 0, delay: 45, angle: 30, progress: 128 };

const PRAYER_NAMES = { melee: "Protect from Melee", ranged: "Protect from Range", magic: "Protect from Magic" } as const;
/** The two looks the temple's demons come in; spawns alternate between them. */
const VARIANTS = ["npc.tormented_demon_1", "npc.tormented_demon_2"] as const satisfies readonly Gameval[];
export const RESPAWN_TICKS = 21;
/** The npc config's height (460 units, 128 to a tile), where the game draws its health bar and overhead prayer. */
const OVERHEAD_HEIGHT = 460 / 128;

class DemonMob extends MonsterMob {
    /** Demonbane weapons work on it (src/site/gearItems.ts). */
    readonly isDemon = true;

    constructor(
        region: Region,
        readonly demon: Demon,
        readonly controller: TormentedController,
        spec: MonsterSpec,
    ) {
        super(region, toTrainer(demon.npc.tile), demon.npc, spec);
    }

    /**
     * Flames out: the body without its back fire (a bare model with the npc's sequences). The health bar and prayer
     * sit at the npc config's height: the model's own top includes flames far above its head, off the screen.
     */
    override create3dModel() {
        const model = this.demon?.defenceless
            ? CacheRenderModel.forRenderable(this, CacheRenderReferences.model(FLAMES_OUT_MODELS[this.spec.npc as keyof typeof FLAMES_OUT_MODELS]))
            : super.create3dModel();
        model.getLogicalHeight = () => OVERHEAD_HEIGHT;
        return model;
    }

    /** Ranged defence of the weapon rolling now; the engine reads the defence bonus right after this. */
    private rangeDefence: number = RANGED_DEFENCE.standard;

    override get bonuses() {
        const bonuses = super.bonuses;
        return { ...bonuses, defence: { ...bonuses.defence, range: this.rangeDefence ?? RANGED_DEFENCE.standard } };
    }

    /** Flames out: every attack lands. */
    override incomingAttackRollModifiers(attack: IncomingAttackRoll): IncomingAttackRollModifiers {
        if (attack.weapon instanceof RangedWeapon) this.rangeDefence = rangedDefenceOf(nameOf(attack.weapon));
        if (this.demon?.defenceless) return { guaranteedHit: true };
        return super.incomingAttackRollModifiers(attack);
    }

    /** Demons stack on top of each other (Tormented Demon/Strategies): they neither block nor are blocked by one another. */
    override get consumesSpace() {
        return false;
    }

    /** Walks only while it can't hit you from where it stands (the shared mob walks into melee range otherwise). */
    override canMove() {
        return super.canMove() && !this.hasLOS && !this.isFrozen();
    }

    /** The player's attack, when thrown: shield, punish bonus and prayer decide what it will deal. */
    override addProjectile(projectile: Projectile) {
        if (projectile.from?.isPlayer && projectile.weapon) this.controller.thrown(this, projectile);
        super.addProjectile(projectile);
    }
}

class TormentedController extends MonsterRoomController {
    readonly fight: TormentedFight;
    private readonly melee = fixedMax(new MeleeWeapon(), AUTO_MAX);
    private readonly magic = fixedMax(new MagicWeapon(), AUTO_MAX);
    private readonly ranged = fixedMax(new RangedWeapon(), AUTO_MAX);
    private readonly respawnAt = new Map<number, number>();
    private lastSwing = { tick: -1, demon: null as Demon | null, shieldUp: true, bane: false };
    /** Where each demon stood last tick, to tell a demon that can't get to you from one walking. */
    private readonly lastAt = new Map<Demon, { x: number; y: number }>();
    private readonly flamesShown = new Set<Demon>();
    private runWas: boolean | null = null;
    /** Attack speed the player's current attack sets, when an unshielded demon shortened it. */
    pendingSpeed: number | null = null;
    kills: number[] = [];

    constructor(
        region: TormentedRegion,
        player: Player,
        seed: number,
        count: number,
    ) {
        super(region, player, seed, "Tormented Demons");
        const walkable = (t: Tile) => t.x >= 0 && t.z >= 0 && t.x < 64 && t.z < 64 && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new TormentedFight(this.fx, this.bridge.sim, {
            inMeleeReach: (demon) => {
                const mob = this.mobOf(demon);
                return !!mob && (beside(mob, player) || under(mob, player));
            },
            blocked: (demon) => {
                const mob = this.mobOf(demon);
                const was = this.lastAt.get(demon);
                return !!mob && !!was && was.x === mob.location.x && was.y === mob.location.y;
            },
            walkable,
        }, count);
        this.fight.demons.forEach((demon) => this.addDemon(demon));
        const didAttack = player.didAttack.bind(player);
        player.didAttack = () => {
            didAttack();
            if (this.pendingSpeed !== null) player.attackDelay = this.pendingSpeed;
            this.pendingSpeed = null;
        };
    }

    mobOf(demon: Demon): DemonMob | undefined {
        return this.mobs.get(demon.npc) as DemonMob | undefined;
    }

    private addDemon(demon: Demon) {
        const fight = this.fight;
        const mob = new DemonMob(this.region, demon, this, {
            name: "Tormented Demon",
            npc: VARIANTS[demon.index % VARIANTS.length],
            seqs: DEMON_SEQS,
            size: SIZE,
            stats: STATS,
            bonuses: BONUSES,
            attackSpeed: ATTACK_SPEED,
            reach: () => (demon.style === "melee" ? 1 : RANGED_REACH),
            idle: "seq.luc2_undead_demon_ready",
            walk: "seq.luc2_undead_demon_walk",
            death: "seq.luc2_undead_demon_death",
            regenTicks: 1_000_000,
            // Only a change marker: create3dModel swaps in the flames-out body itself.
            model: () => VARIANTS[(demon.index + (demon.defenceless ? 1 : 0)) % VARIANTS.length],
            overheads: () => [PRAYER_NAMES[demon.prayer]],
            attack: () => false,
            hit: (rolled, style) => fight.land(demon, rolled, style),
        });
        this.add(mob);
        return mob;
    }

    protected override awake(mob: MonsterMob) {
        return (mob as DemonMob).demon.engaged && (mob as DemonMob).demon.alive;
    }

    protected get cleared() {
        return false;
    }

    /** Classifies the player's attack and asks the fight what it deals; a special's extra hits ride on its first. */
    thrown(mob: DemonMob, projectile: Projectile) {
        const demon = mob.demon;
        const player = projectile.from as Player;
        const weapon = projectile.weapon!;
        const style = styleOf(projectile.attackStyle);
        const name = nameOf(weapon);
        const spell = weapon instanceof MagicWeapon && !(weapon instanceof PoweredStaff);
        const heavy = projectile.attackStyle === "crush" || (style === "ranged" && HEAVY_RANGED.test(name)) || spell;
        const bane = DEMONBANE.test(name) || /abyssal/i.test(name);
        if (this.lastSwing.tick === this.ticks && this.lastSwing.demon === demon) {
            if (demon.prayer === style) projectile.damage = 0;
            else if (this.lastSwing.shieldUp && !this.lastSwing.bane) projectile.damage = Math.floor(projectile.damage * 0.8);
            return;
        }
        this.lastSwing = { tick: this.ticks, demon, shieldUp: demon.shieldUp, bane };
        const result = this.fight.swing(demon, projectile.damage, { style, speed: player.attackSpeed, heavy, bane });
        projectile.damage = result.damage;
        this.pendingSpeed = result.speed;
        const shieldSpot: Gameval =
            result.shield === "dropped"
                ? "spotanim.luc2_undead_demon_explosion_fire_spot"
                : result.shield === "restored"
                  ? "spotanim.luc2_undead_demon_shield_restore_spot"
                  : "spotanim.luc2_undead_demon_shield_spot";
        mob.addSpotAnim({ id: gv(shieldSpot), channel: "shield" });
    }

    protected step() {
        const attacks = this.fight.tick();
        for (const attack of attacks) this.run(attack);
        this.syncRun();
        this.respawns();
        for (const demon of this.fight.demons) {
            const mob = this.mobOf(demon);
            if (!mob) continue;
            this.lastAt.set(demon, { ...mob.location });
            if (demon.defenceless && !this.flamesShown.has(demon)) {
                mob.addSpotAnim({ id: gv("spotanim.luc2_undead_accuracy_debuff"), channel: "room" });
                this.flamesShown.add(demon);
            } else if (!demon.defenceless) this.flamesShown.delete(demon);
        }
        this.bridge.apply(this.fx.drain());
    }

    private run(attack: Attack) {
        const mob = this.mobOf(attack.demon);
        if (!mob) return;
        const npc = attack.demon.npc;
        const player = this.bridge.sim;
        mob.aggro = this.player;
        switch (attack.kind) {
            case "melee": {
                mob.addSpotAnim({ id: gv("spotanim.luc2_undead_demon_melee_spot"), channel: "attack" });
                this.auto(mob, this.melee, "slash", "melee", 0);
                break;
            }
            case "magic": {
                const delay = magicDelay(this.distanceTo(mob));
                this.fx.projectile(npc, player, "spotanim.luc2_undead_demon_fireball_proj", delay, MAGIC_HEIGHTS);
                this.fx.later(delay, () => this.fx.spot("spotanim.luc2_undead_demon_fireball_impact", player, 0));
                this.auto(mob, this.magic, "magic", "magic", delay);
                break;
            }
            case "ranged": {
                const delay = thrownDelay(this.distanceTo(mob)) + 1;
                mob.addSpotAnim({ id: gv("spotanim.luc2_rib_bone_shard_spotanim"), channel: "attack" });
                this.fx.projectile(npc, player, "spotanim.luc2_rib_bone_shard_projectile", delay, RANGED_HEIGHTS);
                this.auto(mob, this.ranged, "range", "ranged", delay);
                break;
            }
            case "bomb":
            case "single-bomb": {
                mob.addSpotAnim({ id: gv("spotanim.luc2_undead_demon_explosion_fire_spot"), channel: "attack" });
                const lands = attack.kind === "bomb" ? BOMB_LANDS : SINGLE_BOMB_LANDS;
                for (const t of attack.tiles) {
                    this.fx.spot("spotanim.gargboss_debris_shadow_90", t, 0, 30);
                    this.fx.projectile(npc, t, "spotanim.luc2_undead_demon_fireball_large_proj", lands, { ...BOMB_HEIGHTS, travel: Math.min(70, lands * 30 - BOMB_HEIGHTS.delay) });
                }
                if (attack.kind === "bomb") {
                    this.player.addSpotAnim({ id: gv("spotanim.entangle_impact"), channel: "room" });
                    this.fx.message("The demon binds you in place and hurls fire bombs!", "ff3000");
                    this.player.interruptCombat();
                }
                break;
            }
        }
    }

    /** An auto attack, rolled by the engine; your protection prayer as it's thrown decides it. */
    private auto(mob: DemonMob, weapon: MeleeWeapon | MagicWeapon | RangedWeapon, attackStyle: string, style: CombatStyle, delay: number) {
        const protection = PROTECTION_OF[style];
        const prayed = this.bridge.sim.protects(protection);
        const damage = this.bridge.npcHit(mob, weapon, attackStyle, protection, 0, delay);
        this.fight.autoLanded(prayed, damage);
    }

    /** Run is off from the bind until the bombs burst (Ctrl-click running isn't in the trainer). */
    private syncRun() {
        if (this.fight.walkOnlyFor > 0) {
            if (this.runWas === null) this.runWas = this.player.running;
            this.player.running = false;
        } else if (this.runWas !== null) {
            this.player.running = this.runWas;
            this.runWas = null;
        }
    }

    /** Dead demons come back 21 ticks later where they spawned, unengaged. */
    private respawns() {
        this.fight.demons.forEach((demon, i) => {
            if (demon.alive) return;
            const due = this.respawnAt.get(i);
            if (due === undefined) {
                this.respawnAt.set(i, this.ticks + RESPAWN_TICKS);
                this.mobOf(demon)?.addSpotAnim({ id: gv("spotanim.luc2_undead_demon_death_spot"), channel: "attack" });
                if (demon.engaged) this.kills.push((this.ticks - demon.engagedAt) * 0.6);
                this.fx.message(`Tormented Demon killed in ${formatSeconds((this.ticks - demon.engagedAt) * 0.6)}.`, "00ff00");
                return;
            }
            if (due > this.ticks) return;
            this.respawnAt.delete(i);
            this.remove(demon.npc);
            const fresh = this.fight.respawn(i);
            const mob = this.addDemon(fresh);
            mob.play("seq.luc2_undead_demon_summon");
            mob.addSpotAnim({ id: gv("spotanim.wgs_undead_demon_summon_spotanim"), channel: "attack" });
        });
    }

    get killSeconds(): number {
        const live = this.fight.engaged[0];
        return live ? (this.ticks - live.engagedAt) * 0.6 : 0;
    }
}

/** Whether [player] stands under [mob]: a demon can swing at you there. */
function under(mob: Unit, player: Unit): boolean {
    const { x, y } = mob.location;
    const p = player.location;
    return p.x >= x && p.x < x + mob.size && p.y <= y && p.y > y - mob.size;
}

export function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

/** The east triple-demon room of the Ancient Guthixian Temple: one to three demons wait at their spawns, unaggressive. */
export class TormentedRegion extends RoomRegion {
    controller: TormentedController | null = null;

    constructor(
        loadouts: Loadout[] = [tormentedLoadouts[0]],
        readonly count = 1,
    ) {
        super(loadouts, "tormented", "Tormented Demons");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new TormentedController(this, player, this.seed, this.count);
        this.addEntity(this.controller);
        const many = this.count === 1 ? "A Tormented Demon waits" : `${this.count} Tormented Demons wait`;
        this.controller.fx.message(`${many} in the room. Attack one to start; they protect from the style that hurt them last.`, "ff981f");
    }
}
