import { MagicWeapon, MeleeWeapon, Player, Projectile, RangedWeapon, Region, Unit } from "osrs-sdk";
import type { IncomingAttackRoll, IncomingAttackRollModifiers, Loadout, Weapon } from "osrs-sdk";
import { Protection, SimNpc } from "../../core/actors";
import { Tile } from "../../core/tile";
import { ClientFlight } from "../../boss-kit/clientFlight";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController, thrownDelay } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { PropMob } from "../../boss-kit/PropMob";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ARAXXOR_SEQS, ARAXYTE_SEQS, BALL_SEQS, EGG_SEQS } from "./assets";
import {
    AraxxorFight,
    Attack,
    Brood,
    DRAIN,
    MAGIC_MAX,
    MELEE_MAX,
    MINION_MAX,
    PLAYER_START,
    PRAYED_MAGIC,
    PRAYED_MELEE_CAP,
    PRAYED_RANGED,
    RANGED_MAX,
    SIZE,
    VENOM_ODDS,
} from "./araxxor";

/** Infobox (Araxxor): +218 melee, +260 magic, +283 ranged attack; stab 160, slash 75, crush 15, magic 237, ranged 218. */
const BONUSES = {
    attack: { stab: 218, slash: 218, crush: 218, magic: 260, range: 283 },
    defence: { stab: 160, slash: 75, crush: 15, magic: 237, range: 218 },
    other: { meleeStrength: 10, rangedStrength: 35, magicDamage: 1.05, prayer: 0 },
};
const STATS = { attack: 320, strength: 320, defence: 135, range: 210, magic: 190 };
/** "His Defence level by 35, Magic by 28 and Ranged by 31." */
const ENRAGED_BOOST = { defence: 35, magic: 28, range: 31 } as const;

/** Infobox (the three araxytes; eggs borrow their defences): 150 attack, 120 strength, 50 defence, +450 ranged. */
const BROOD_BONUSES = {
    attack: { stab: 180, slash: 180, crush: 180, magic: 0, range: 450 },
    defence: { stab: 25, slash: 25, crush: 25, magic: -10, range: 25 },
    other: { meleeStrength: 12, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};
const BROOD_STATS = { attack: 150, strength: 120, defence: 50, range: 60, magic: 1 };

const HEAVY_RANGED = /crossbow|ballista/i;

interface Launch {
    readonly start: number;
    readonly end: number;
    readonly progress: number;
    readonly launch: number;
    readonly angle: number;
    /** Client cycles of flight after [launch]; per tile when [perTile]. */
    readonly travel: number;
    readonly perTile?: boolean;
}
/**
 * His ranged and magic throws as the server's capture sends them: start and end height, offset from his middle, the
 * 30 cycles before they show and the slope; both then fly 90 cycles, so they land 4 ticks after the throw.
 */
const RANGED_PROJECTILE: Launch = { start: 296, end: 50, progress: 0, launch: 30, angle: 35, travel: 90 };
const MAGIC_PROJECTILE: Launch = { start: 69, end: 50, progress: 62, launch: 30, angle: 35, travel: 90 };
const PROJECTILE_TICKS = 4;
/** The acidic araxyte's spit leaves low from its mouth, 39 cycles after the throw. */
const ACIDIC_PROJECTILE: Launch = { start: 32, end: 64, progress: 40, launch: 39, angle: 16, travel: 10, perTile: true };
const NO_GEAR_BONUS = { styleBonus: 0, voidMultiplier: 1, gearMeleeMultiplier: 1, gearMageMultiplier: 1, gearRangeMultiplier: 1, overallMultiplier: 1 };

class AraxxorMob extends MonsterMob {
    constructor(
        region: Region,
        npc: SimNpc,
        readonly fight: AraxxorFight,
        spec: MonsterSpec,
    ) {
        super(region, toTrainer(npc.tile), npc, spec);
    }

    /** Stands still while his cleave lands and while he enrages. */
    override canMove() {
        return super.canMove() && this.fight.lockedFor === 0 && !this.fight.enraging;
    }
}

class BroodMob extends MonsterMob {
    constructor(
        region: Region,
        readonly brood: Brood,
        spec: MonsterSpec,
    ) {
        super(region, toTrainer(brood.npc.tile), brood.npc, spec);
    }

    /**
     * Hatched araxytes always take a max hit from the noxious halberd, from crush when crush is your most accurate
     * melee style, and from heavy ranged (crossbows, ballistae) when that's your most accurate; eggs never do.
     */
    override incomingAttackRollModifiers(attack: IncomingAttackRoll): IncomingAttackRollModifiers {
        if (!this.brood.hatched) return super.incomingAttackRollModifiers(attack);
        const weapon = attack.weapon as Weapon & { itemName?: string };
        const name = String(weapon?.itemName ?? "");
        const melee = attack.attacker?.bonuses?.attack;
        if (/noxious halberd/i.test(name)) return { guaranteedHit: true, maxDamage: true };
        if (weapon instanceof RangedWeapon && HEAVY_RANGED.test(name)) return { guaranteedHit: true, maxDamage: true };
        if (!(weapon instanceof RangedWeapon) && !(weapon instanceof MagicWeapon) && melee && melee.crush > melee.stab && melee.crush > melee.slash)
            return { guaranteedHit: true, maxDamage: true };
        return super.incomingAttackRollModifiers(attack);
    }
}

export class AraxxorController extends MonsterRoomController {
    readonly fight: AraxxorFight;
    private readonly melee = fixedMax(new MeleeWeapon(), MELEE_MAX);
    private readonly ranged = fixedMax(new RangedWeapon(), RANGED_MAX);
    private readonly magic = fixedMax(new MagicWeapon(), MAGIC_MAX);
    private readonly broodMelee = fixedMax(new MeleeWeapon(), MINION_MAX);
    private readonly broodRanged = fixedMax(new RangedWeapon(), MINION_MAX);
    private boss: AraxxorMob | null = null;
    private readonly broodMobs = new Map<Brood, BroodMob>();
    private ball: PropMob | null = null;
    private readonly pools = new Map<number, UseMob>();
    private boosted = false;
    private announced = false;
    startedAt = -1;
    killSeconds: number | null = null;
    prayed = 0;
    attacks = 0;

    constructor(
        region: AraxxorRegion,
        player: Player,
        seed: number,
        pattern: number | undefined,
    ) {
        super(region, player, seed, "Araxxor");
        const walkable = (t: Tile) => t.x >= 0 && t.z >= 0 && t.x < 64 && t.z < 64 && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new AraxxorFight(
            this.fx,
            this.bridge.sim,
            {
                walkable,
                rangedWeaker: () => {
                    if (!this.boss) return true;
                    const roll = (weapon: Weapon, style: string) => {
                        const bonuses = { ...NO_GEAR_BONUS, attackStyle: style };
                        weapon._calculatePrayerEffects(this.boss!, player, bonuses);
                        return weapon._defenceRoll(this.boss!, player, bonuses);
                    };
                    return roll(this.ranged, "range") <= roll(this.magic, "magic");
                },
                araneaBoots: () => /aranea boots/i.test(String(player.equipment.feet?.itemName ?? "")),
                envenom: () => this.bridge.poison.envenom(),
            },
            pattern,
        );
    }

    get fightTicks() {
        return this.ticks;
    }

    protected get cleared() {
        return this.fight.dead && this.ticks > this.fight.killedAt + 2;
    }

    protected override get won() {
        return this.fight.dead;
    }

    protected override awake(mob: MonsterMob) {
        return this.fight.spawned && !this.fight.dead && mob.npc.alive && (!(mob instanceof BroodMob) || (mob.brood.hatched && this.fight.ticks >= mob.brood.engageAt));
    }

    protected step() {
        const attacks = this.fight.tick();
        this.syncBoss();
        this.syncBrood();
        for (const attack of attacks) this.run(attack);
        for (const { npc, damage } of this.fight.npcHits.splice(0)) this.mobs.get(npc)?.splat(damage);
        this.syncBall();
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add") {
                const pool = new UseMob(this.region, toTrainer(e.loc.tile), {
                    name: "Acid pool",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.araxxor_acidpool",
                    noOutline: true,
                    passable: true,
                });
                this.pools.set(e.loc.id, pool);
                this.region.addMob(pool);
            } else if (e.kind === "loc-del") {
                const pool = this.pools.get(e.loc.id);
                if (pool) this.region.removeMob(pool);
                this.pools.delete(e.loc.id);
            }
        }
        if (this.fight.dead && this.killSeconds === null) {
            this.killSeconds = (this.fight.killedAt - this.startedAt) * 0.6;
            this.fx.message(`Araxxor dies. Kill time: ${formatSeconds(this.killSeconds)}.`, "00ff00");
        }
    }

    private syncBoss() {
        const fight = this.fight;
        if (!fight.spawned || this.boss) {
            if (this.boss && fight.enraged && !this.boosted) {
                this.boosted = true;
                for (const [stat, boost] of Object.entries(ENRAGED_BOOST) as [keyof typeof ENRAGED_BOOST, number][]) {
                    this.boss.stats[stat] += boost;
                    this.boss.currentStats[stat] += boost;
                }
                this.fx.message("Araxxor becomes enraged!", "ff3045");
            }
            return;
        }
        this.startedAt = this.ticks;
        this.boss = new AraxxorMob(this.region, fight.boss, fight, {
            name: "Araxxor",
            npc: "npc.araxxor",
            seqs: ARAXXOR_SEQS,
            size: SIZE,
            stats: STATS,
            bonuses: BONUSES,
            attackSpeed: 6,
            reach: 1,
            idle: "seq.npc_araxxor_01_idle_01",
            walk: "seq.npc_araxxor_01_walk_01",
            death: "seq.npc_araxxor_01_death_01",
            regenTicks: 1_000_000,
            attack: () => false,
            hit: (rolled) => fight.bossHit(rolled),
        });
        this.add(this.boss);
        this.boss.aggro = this.player;
        this.boss.play("seq.npc_araxxor_01_spawn_01");
        if (!this.announced) {
            this.announced = true;
            const egg = { ball: "green", spray: "white", drip: "red" }[fight.special];
            const name = { ball: "acid ball", spray: "acid spray", drip: "acid drip" }[fight.special];
            this.fx.message(`Araxxor emerges. The south-east egg is ${egg}: his special this kill is the ${name}.`, "ff981f");
        }
    }

    private syncBrood() {
        for (const brood of this.fight.brood) {
            const mob = this.broodMobs.get(brood);
            if (brood.gone && brood.npc.alive) {
                if (mob) {
                    this.broodMobs.delete(brood);
                    this.remove(brood.npc);
                }
                continue;
            }
            if (mob || !brood.npc.alive || brood.gone) continue;
            const kind = brood.kind;
            const fresh = new BroodMob(this.region, brood, {
                name: brood.hatched ? { acidic: "Acidic Araxyte", mirrorback: "Mirrorback Araxyte", ruptura: "Ruptura Araxyte" }[kind] : "Egg",
                npc: brood.npc.type as Gameval,
                seqs: brood.hatched ? ARAXYTE_SEQS : EGG_SEQS,
                size: 2,
                stats: BROOD_STATS,
                bonuses: BROOD_BONUSES,
                attackSpeed: 6,
                reach: kind === "acidic" ? 7 : 1,
                idle: brood.hatched ? "seq.npc_araxyte01_idle" : "seq.egg_araxyte_idle_01",
                walk: brood.hatched ? "seq.npc_araxyte01_walk" : "seq.egg_araxyte_idle_01",
                death: brood.hatched ? (kind === "mirrorback" ? "seq.npc_araxyte_mirror_back_death" : "seq.npc_araxyte02_death") : "seq.egg_araxyte_death_01",
                regenTicks: 1_000_000,
                stationary: () => !brood.hatched || brood.blastAt >= 0,
                attack: () => false,
                hit: (rolled, style) => this.fight.mirrorHit(brood, rolled, style === "melee"),
            });
            this.broodMobs.set(brood, fresh);
            this.add(fresh);
            fresh.play(brood.hatched ? "seq.npc_araxyte02_hatch" : "seq.egg_araxyte_spawn_01");
        }
    }

    private syncBall() {
        const ball = this.fight.ball;
        if (!ball) {
            if (this.ball) this.region.removeMob(this.ball);
            this.ball = null;
            return;
        }
        if (!this.ball) {
            this.ball = new PropMob(this.region, toTrainer(ball.tile), {
                name: "Acid ball",
                npc: "npc.araxxor_acid_cannon_projectile",
                seqs: BALL_SEQS,
                size: 3,
                idle: "seq.araxxor_acid_cannon_projectile",
            });
            this.region.addMob(this.ball);
            return;
        }
        if (ball.moved > 0) this.ball.glide(toTrainer(ball.tile));
        if (ball.bursting) this.ball.play("seq.araxxor_acid_cannon_explode");
    }

    private run(attack: Attack) {
        const boss = this.boss;
        const player = this.bridge.sim;
        switch (attack.kind) {
            case "melee":
                if (boss) this.strike(boss, this.melee, "crush", "melee", (d) => Math.min(d, PRAYED_MELEE_CAP), 0, true);
                break;
            case "ranged": {
                if (!boss) break;
                const delay = PROJECTILE_TICKS;
                this.launch(boss, "spotanim.fx_venenatis_web_projectile", delay, RANGED_PROJECTILE);
                if (!attack.dodged) {
                    const damage = this.strike(boss, this.ranged, "range", "missiles", (d) => Math.floor(d * PRAYED_RANGED), delay, true);
                    if (damage > 0) this.fx.later(delay, () => this.drain("defence"));
                }
                break;
            }
            case "magic": {
                if (!boss) break;
                const delay = PROJECTILE_TICKS;
                this.launch(boss, "spotanim.araxxor_magic_projectile", delay, MAGIC_PROJECTILE);
                this.fx.later(delay, () => this.fx.spot("spotanim.araxxor_magic_impact", player, 50));
                const damage = this.strike(boss, this.magic, "magic", "magic", (d) => Math.floor(d * PRAYED_MAGIC), delay, true);
                if (damage > 0) this.fx.later(delay, () => this.drain("prayer"));
                break;
            }
            case "minion": {
                const mob = this.broodMobs.get(attack.brood);
                if (!mob) break;
                if (attack.brood.kind === "acidic") {
                    const delay = thrownDelay(this.distanceTo(mob)) + 1;
                    this.launch(mob, "spotanim.tob_nylocas_rangedprojectile_sizemid", delay, ACIDIC_PROJECTILE);
                    this.strike(mob, this.broodRanged, "range", "missiles", () => 0, delay, false);
                } else this.strike(mob, this.broodMelee, "crush", "melee", () => 0, 0, false);
                break;
            }
            default:
                break;
        }
    }

    /**
     * Shows a thrown projectile the way the game sends it: from the thrower's middle, [progress] cache units (128 a
     * tile) on towards you, [start] units above the floor, appearing [launch] client cycles after the throw and flying the
     * client's curve onto [end] units above your feet. Left to
     * the SDK it would leave from three quarters of the npc's size up, over five tiles above Araxxor's back.
     */
    private launch(from: Unit, spot: Gameval, ticks: number, { start, end, progress, launch, angle, travel, perTile }: Launch) {
        const centre = { x: from.location.x + (from.size - 1) / 2, y: from.location.y - (from.size - 1) / 2 };
        const to = this.player.location;
        const length = Math.hypot(to.x - centre.x, to.y - centre.y);
        const along = length > 0 ? Math.min(progress / 128, length) / length : 0;
        const location = { x: centre.x + (to.x - centre.x) * along, y: centre.y + (to.y - centre.y) * along };
        const z = (from.getPerceivedLocation(0).z ?? 0) + start / 128;
        const source = {
            location,
            size: 1,
            height: 0,
            isPlayer: false,
            getPerceivedLocation: () => ({ ...location, z }),
            getClosestTileTo: () => [location.x, location.y],
        };
        const visual = new Projectile(null, 0, source as unknown as Unit, this.player, "magic", {
            setDelay: Math.max(1, ticks),
            visuals: {
                spotAnim: { id: gv(spot) },
                startCycleOffset: launch,
                endCycleOffset: launch + (perTile ? travel * Math.max(1, Math.round(length)) : travel),
                motionInterpolator: new ClientFlight(angle, 0, end / 128 - this.player.height * 0.5),
            },
        });
        this.region.addProjectileGraphic(visual.graphic);
    }

    /** An accuracy-rolled hit, with the protection prayer read now (as thrown) and [prayed] shaping what gets through. */
    private strike(from: Unit, weapon: Weapon, style: string, protection: Protection, prayed: (damage: number) => number, delay: number, venoms: boolean): number {
        const bonuses = { ...NO_GEAR_BONUS, attackStyle: style };
        weapon._calculatePrayerEffects(from, this.player, bonuses);
        weapon.rollDamage(from, this.player, bonuses);
        let damage = Math.max(0, weapon.damage);
        const onPrayer = this.bridge.sim.protects(protection);
        if (onPrayer) damage = prayed(damage);
        if (from === this.boss) {
            this.attacks++;
            if (onPrayer) this.prayed++;
        }
        this.player.addProjectile(new Projectile(weapon, damage, from, this.player, style, { setDelay: delay + 1, visuals: { hidden: true } }));
        if (venoms && damage > 0 && this.fx.random.nextInt(VENOM_ODDS) === 0) this.fx.later(Math.max(1, delay), () => this.bridge.poison.envenom());
        return damage;
    }

    private drain(stat: "defence" | "prayer") {
        const level = this.player.currentStats[stat] ?? 0;
        this.player.currentStats[stat] = Math.max(0, level - Math.floor(level * DRAIN));
    }
}

export function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

/** Araxxor's lair: you come in from the tunnel to the east and he crawls out of the middle 5 ticks later. */
export class AraxxorRegion extends RoomRegion {
    controller: AraxxorController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly pattern?: number,
    ) {
        super(loadouts, "araxxor", "Araxxor");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new AraxxorController(this, player, this.seed, this.pattern);
        this.addEntity(this.controller);
    }
}
