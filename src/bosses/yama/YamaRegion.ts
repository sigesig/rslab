import { MagicWeapon, MeleeWeapon, Player, Projectile, RangedWeapon, Region, Unit } from "osrs-sdk";
import type { IncomingAttackRoll, IncomingAttackRollModifiers, Loadout, Weapon } from "osrs-sdk";
import { Protection, SimNpc } from "../../core/actors";
import { Tile, sameTile, tile } from "../../core/tile";
import { locFacing, toSim, toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { PropMob } from "../../boss-kit/PropMob";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { FLARE_SEQS, GLYPH_LOCS, JUDGE_SEQS, METEOR_SEQS, STONE_LOC, YAMA_SEQS } from "./assets";
import {
    CENTRE_SW,
    CRASH_LANDS,
    DEFENCE_FLOOR,
    Element,
    Flare,
    GLYPH_SW,
    FLARE_INERT,
    JUMP_REACH,
    JUDGE_SIZE,
    LEAK,
    MAX_HP,
    PLAYER_START,
    POISON,
    POISON_ODDS,
    SIZE,
    SPECIAL_LANDS,
    STANDARD_MAX,
    STONES,
    YamaEvent,
    YamaFight,
} from "./yama";

/** Infobox: +50 melee (slash), +100 magic and ranged attack, +15 strength, +65% magic and +80 ranged strength. */
const ATTACK_BONUSES = { stab: 50, slash: 50, crush: 50, magic: 100, range: 100 };
const OTHER = { meleeStrength: 15, rangedStrength: 80, magicDamage: 1.65, prayer: 0 };
const STATS = { attack: 320, strength: 350, defence: 225, range: 210, magic: 250 };
/** Infobox defences: magic -30 while his target melees him, +60 while they mage; phase 3 raises every bonus. */
const DEFENCE = { stab: 100, slash: 80, crush: 333, range: 220 };
const P3_DEFENCE = { stab: 135, slash: 108, crush: 449, magic: 81, range: 297 };
/** "All demonbane modifiers are increased by 20%"; void flares have "200% demonbane vulnerability". */
const YAMA_DEMONBANE = 1.2;
const FLARE_DEMONBANE = 2;

/** Judge of Yama infobox: 150 Defence, no defensive bonuses; its hits on you are scripted (fight logic). */
const JUDGE_STATS = { attack: 200, strength: 200, defence: 150, range: 200, magic: 250 };
const NO_BONUSES = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};
/** Void flare infobox: 200 Magic, 100 Defence, no bonuses. */
const FLARE_STATS = { attack: 1, strength: 1, defence: 100, range: 1, magic: 200 };

const NO_GEAR_BONUS = { styleBonus: 0, voidMultiplier: 1, gearMeleeMultiplier: 1, gearMageMultiplier: 1, gearRangeMultiplier: 1, overallMultiplier: 1 };

/**
 * A projectile as the client flies it (heights in cache units, 128 a tile; cycles of 20 ms): the wiki and the
 * server give none for Yama, so these are read off the wiki's clips at one frame a tick (guesses).
 */
const ROCK_FLIGHT = { start: 420, end: 0, delay: 60, travel: SPECIAL_LANDS * 30 - 60, angle: 40, progress: 64 } as const;
const SPIKE_FLIGHT = { start: 60, end: 0, delay: 60, travel: SPECIAL_LANDS * 30 - 60, angle: 8, progress: 64 } as const;
const SKULL_FLIGHT = { start: 420, end: 0, delay: 0, travel: CRASH_LANDS * 30, angle: 40, progress: 64 } as const;

/** Standard ranged weapons (bows with arrows): with magic, these always max hit a void flare. */
const STANDARD_RANGED = /bow/i;
const NOT_STANDARD = /crossbow|ballista|blowpipe/i;

const MARK_OF_DARKNESS = /purging staff/i;

const SPOT = {
    castFire: "spotanim.vfx_npc_yama_magic_fire_spotanim01",
    castShadow: "spotanim.vfx_npc_yama_magic_shadow_spotanim01",
    envelopFire: "spotanim.vfx_player_yama_magic_fire_impact01",
    envelopShadow: "spotanim.vfx_player_yama_magic_shadow_impact01",
    snapFire: "spotanim.vfx_player_yama_magic_fire_impact_end",
    snapShadow: "spotanim.vfx_player_yama_magic_shadow_impact_end",
} as const satisfies Record<string, Gameval>;

const WALLS = {
    shadow: ["spotanim.vfx_shadow_wall_01", "spotanim.vfx_shadow_wall_02", "spotanim.vfx_shadow_wall_03"],
    fire: ["spotanim.vfx_fire_wall_01", "spotanim.vfx_fire_wall_02", "spotanim.vfx_fire_wall_03"],
} as const satisfies Record<string, readonly Gameval[]>;

class YamaMob extends MonsterMob {
    readonly isDemon = true;
    readonly demonbaneShare = YAMA_DEMONBANE;

    constructor(region: Region, readonly fight: YamaFight, spec: MonsterSpec) {
        super(region, toTrainer(fight.yama.tile), fight.yama, spec);
        this.setRotationImmediate(Math.PI / 2);
    }
}

class JudgeMob extends MonsterMob {
    readonly isDemon = true;

    /** "Attacks made on the judge always land as both successful and maximum hits" (its prayers stop them). */
    override incomingAttackRollModifiers(): IncomingAttackRollModifiers {
        return { guaranteedHit: true, maxDamage: true };
    }
}

class FlareMob extends MonsterMob {
    readonly isDemon = true;
    readonly demonbaneShare = FLARE_DEMONBANE;

    constructor(region: Region, readonly flare: Flare, spec: MonsterSpec) {
        super(region, toTrainer(flare.npc.tile), flare.npc, spec);
    }

    /** Magic and standard ranged always max hit a flare. */
    override incomingAttackRollModifiers(attack: IncomingAttackRoll): IncomingAttackRollModifiers {
        const weapon = attack.weapon as Weapon & { itemName?: string };
        const name = String(weapon?.itemName ?? "");
        if (weapon instanceof MagicWeapon || (weapon instanceof RangedWeapon && STANDARD_RANGED.test(name) && !NOT_STANDARD.test(name)))
            return { guaranteedHit: true, maxDamage: true };
        return super.incomingAttackRollModifiers(attack);
    }

    /** A bind afflicts it: it heals and hurts a quarter as much when it goes off. */
    override freeze(ticks: number) {
        this.flare.afflicted = true;
        super.freeze(ticks);
    }

    /** Killed it falls apart; it went off on its own it bursts. */
    override get deathAnimationId() {
        return 2 + FLARE_SEQS.indexOf(this.flare.exploded ? "seq.npc_voidflare_explode" : "seq.npc_voidflare_death");
    }

    /** Its health bar, and under it the yellow bar that fills as it charges. */
    override drawHPBar(context: OffscreenCanvasRenderingContext2D, scale: number, verticalOffset?: number) {
        super.drawHPBar(context, scale, verticalOffset);
        if (this.flare.gone || this.flare.charge < FLARE_INERT) return;
        const width = scale * this.size;
        const fill = this.flare.filled;
        const y = -scale * this.height - (verticalOffset ?? 0) + 6;
        context.fillStyle = "#000000";
        context.fillRect(-width / 2, y, width, 4);
        context.fillStyle = "#ffff00";
        context.fillRect(-width / 2, y, width * fill, 4);
    }
}

export class YamaController extends MonsterRoomController {
    readonly fight: YamaFight;
    readonly boss: YamaMob;
    private judgeMob: JudgeMob | null = null;
    private readonly flareMobs = new Map<Flare, FlareMob>();
    private readonly glyphMobs: UseMob[] = [];
    private meteor: { mob: PropMob; until: number } | null = null;
    private readonly melee = fixedMax(new MeleeWeapon(), STANDARD_MAX);
    private readonly ranged = fixedMax(new RangedWeapon(), STANDARD_MAX);
    private readonly magic = fixedMax(new MagicWeapon(), STANDARD_MAX);
    private jumpingUntil = 0;
    private lastPhase = "p1";
    private wavePick = 0;
    startedAt = -1;
    killSeconds: number | null = null;
    prayed = 0;
    attacks = 0;

    constructor(region: YamaRegion, player: Player, seed: number, main?: Element) {
        super(region, player, seed, "Yama");
        const walkable = (t: Tile) => t.x >= 0 && t.z >= 0 && t.x < 64 && t.z < 64 && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new YamaFight(this.fx, this.bridge.sim, { walkable, stagger: (ticks) => this.stagger(ticks), quicken: () => this.quicken() }, main);
        const fight = this.fight;
        this.boss = new YamaMob(region, fight, {
            name: "Yama",
            npc: "npc.yama",
            seqs: YAMA_SEQS,
            size: SIZE,
            stats: STATS,
            get bonuses() {
                const p3 = fight.phase === "p3";
                return {
                    attack: ATTACK_BONUSES,
                    defence: p3 ? P3_DEFENCE : { ...DEFENCE, magic: fight.stance === "magic" ? 60 : -30 },
                    other: OTHER,
                };
            },
            attackSpeed: 1,
            reach: () => (fight.stance === "melee" && fight.phase !== "p3" ? 1 : 30),
            idle: "seq.npc_yama01_idle01",
            walk: "seq.npc_yama01_walk01",
            death: "seq.npc_yama01_despawn01",
            regenTicks: 100,
            height: 5,
            stationary: () => !fight.fighting || fight.phase === "p3" || fight.stance === "magic" || fight.busyUntil > fight.ticks,
            targetable: () => fight.fighting,
            attack: () => false,
            hit: (rolled, style) => {
                if (this.startedAt < 0) this.startedAt = this.ticks;
                return fight.hitYama(rolled, style);
            },
        });
        this.add(this.boss);
        this.boss.aggro = player;
        region.setBoss(this.boss);
        this.boss.play("seq.npc_yama_summon01");
        this.boss.addSpotAnim({ id: gv("spotanim.vfx_yama_combat_summon_spotanim01"), channel: "summon" });
        this.placeGlyphs();
        this.placeStones();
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
        if (mob === this.boss) return this.fight.fighting;
        if (mob === this.judgeMob) return this.fight.atJudge;
        return true;
    }

    /** Each glyph is a 3x3 floor loc the sim swaps between lit, spent and off; you walk over it. */
    private placeGlyphs() {
        GLYPH_SW.forEach((sw, i) => {
            const mob = new UseMob(this.region, toTrainer(sw), {
                name: "Glyph",
                size: 3,
                option: () => null,
                use: () => {},
                model: () => this.glyphModel(i),
                rotation: locFacing(2),
                noOutline: true,
                passable: true,
            });
            this.glyphMobs.push(mob);
            this.region.addMob(mob);
        });
    }

    private glyphModel(i: number): Gameval {
        const element = this.fight.glyphElement(i);
        if (!element) return GLYPH_LOCS.off;
        if (this.fight.glyphReady(i)) return GLYPH_LOCS[element];
        return element === "fire" ? GLYPH_LOCS.fireSpent : GLYPH_LOCS.shadowSpent;
    }

    /** The west pocket's stepping stones (cache orientations), jumped across to the judge (solo players go west). */
    private placeStones() {
        for (const stone of STONES) {
            this.region.addMob(
                new UseMob(this.region, toTrainer(stone), {
                    name: "Stone",
                    size: 1,
                    option: () => (this.fight.atJudge ? "Jump" : null),
                    use: () => this.jump(stone),
                    model: () => STONE_LOC,
                    rotation: locFacing(STONE_ORI[`${stone.x},${stone.z}`] ?? 0),
                    noOutline: true,
                }),
            );
        }
    }

    /** Hops to a stone within reach: the jump animation, and you land the next tick. */
    private jump(stone: Tile) {
        if (!this.fight.atJudge || this.ticks < this.jumpingUntil) return;
        const here = toSim(this.player.location);
        if (Math.max(Math.abs(here.x - stone.x), Math.abs(here.z - stone.z)) > JUMP_REACH || sameTile(here, stone)) return;
        this.player.interruptCombat();
        this.jumpingUntil = this.ticks + 1;
        this.player.playAnimation(gv("seq.human_yama_shortjump01"));
        const to = toTrainer(stone);
        this.player.destinationLocation = { ...to };
        this.fx.later(1, () => {
            this.player.setLocation(to);
            this.player.destinationLocation = { ...to };
            this.player.pathTargetLocation = undefined;
        });
    }

    /** Meteor Strike: your action stops and run is off until it lands. */
    private stagger(ticks: number) {
        this.player.interruptCombat();
        const wasRunning = this.player.running;
        this.player.running = false;
        this.fx.later(ticks, () => {
            if (wasRunning) this.player.running = true;
        });
    }

    /** The purging staff's Dark Demonbane is cast under Mark of Darkness in every sim, so only its wielder has one. */
    private quicken(): boolean {
        const name = String((this.player.equipment.weapon as { itemName?: string } | null)?.itemName ?? "");
        if (!MARK_OF_DARKNESS.test(name)) return false;
        if (this.player.attackDelay > 0) this.player.attackDelay--;
        return true;
    }

    protected step() {
        const fight = this.fight;
        const events = fight.tick();
        if (this.boss.currentStats.defence < DEFENCE_FLOOR) this.boss.currentStats.defence = DEFENCE_FLOOR;
        for (const event of events) this.run(event);
        for (const { npc, damage } of fight.npcHits.splice(0)) this.mobs.get(npc)?.splat(damage);
        for (const healed of fight.heals.splice(0)) this.boss.splat(-healed);
        this.syncPhase();
        this.syncFlares();
        this.drawHazards();
        this.syncMeteor();
        const immune = (["fire", "shadow"] as Element[]).find((e) => fight.isImmune(e));
        if (immune) this.player.addSpotAnim({ id: gv(immune === "fire" ? "spotanim.vfx_yama_fire_immunity" : "spotanim.vfx_yama_shadow_immunity"), channel: "glyph" });
        if (fight.dead && this.killSeconds === null) {
            this.killSeconds = (fight.killedAt - Math.max(0, this.startedAt)) * 0.6;
            this.fx.message(`Yama is defeated. Kill time: ${formatSeconds(this.killSeconds)}.`, "00ff00");
        }
    }

    private syncPhase() {
        const fight = this.fight;
        if (fight.phase === this.lastPhase) return;
        const was = this.lastPhase;
        this.lastPhase = fight.phase;
        if (fight.atJudge) {
            this.player.playAnimation(gv("seq.human_yama_portal_fall_on_face"));
            this.fx.spot("spotanim.vfx_yama_floor_portal_spotanim01", fight.player.tile);
            this.boss.setLocation(toTrainer(CENTRE_SW));
            this.spawnJudge();
        } else if (was === "judge1" || was === "judge2") {
            this.boss.setLocation(toTrainer(CENTRE_SW));
            this.boss.addSpotAnim({ id: gv("spotanim.vfx_yama_combat_summon_spotanim01"), channel: "summon" });
            this.boss.play("seq.npc_yama_summon01");
            if (this.judgeMob) {
                this.remove(this.judgeMob.npc);
                this.judgeMob = null;
            }
            this.fx.message(fight.phase === "p3" ? "Yama stands his ground: the final phase." : "Yama's attacks grow stronger.", "ff981f");
        }
    }

    private spawnJudge() {
        const fight = this.fight;
        if (this.judgeMob) this.remove(this.judgeMob.npc);
        const judge = new JudgeMob(this.region, toTrainer(fight.judge.tile), fight.judge, {
            name: "Judge of Yama",
            npc: "npc.yama_judge_of_yama",
            seqs: JUDGE_SEQS,
            size: JUDGE_SIZE,
            stats: JUDGE_STATS,
            bonuses: NO_BONUSES,
            attackSpeed: 5,
            reach: 30,
            idle: "seq.demon_update_ready",
            walk: "seq.demon_update_walk",
            death: "seq.judgeofyama_death",
            regenTicks: 1_000_000,
            stationary: true,
            attack: () => false,
            overheads: () => ["Protect from Range", fight.judgePrayers === "melee" ? "Protect from Melee" : "Protect from Magic"],
            hit: (rolled, style) => fight.hitJudge(rolled, style),
        });
        judge.setRotationImmediate(-Math.PI / 2);
        this.judgeMob = judge;
        this.add(judge);
    }

    private syncFlares() {
        for (const flare of this.fight.flares) {
            if (this.flareMobs.has(flare) || flare.gone) continue;
            const mob = new FlareMob(this.region, flare, {
                name: "Void Flare",
                npc: "npc.yama_voidflare",
                seqs: FLARE_SEQS,
                size: 2,
                stats: FLARE_STATS,
                bonuses: NO_BONUSES,
                attackSpeed: 4,
                reach: 1,
                idle: "seq.npc_voidflare_idle",
                walk: "seq.npc_voidflare_idle",
                death: "seq.npc_voidflare_death",
                regenTicks: 1_000_000,
                stationary: true,
                height: 2,
                attack: () => false,
                targetable: () => flare.charge >= FLARE_INERT,
                hit: (rolled) => this.fight.hitFlare(flare, rolled, false),
            });
            this.flareMobs.set(flare, mob);
            this.add(mob);
            mob.play("seq.npc_voidflare_spawn");
            this.fx.sound("synth.yama_red_void_flare_spawn_01", flare.npc.tile);
        }
        for (const [flare, mob] of [...this.flareMobs]) {
            if (!flare.gone) continue;
            if (!this.fight.flares.includes(flare) && mob.dying === -1) {
                this.flareMobs.delete(flare);
                this.remove(flare.npc);
            }
        }
    }

    /** Shadow waves and fire streaks: a wall graphic on every tile they cover this tick. */
    private drawHazards() {
        const fight = this.fight;
        for (const wave of fight.waves) {
            for (const t of fight.waveTiles(wave)) this.fx.spot(WALLS.shadow[(t.x + t.z + this.wavePick) % 3], t);
        }
        for (const streak of fight.streaks) for (const t of streak.swept) this.fx.spot(WALLS.fire[(t.x + this.wavePick) % 3], t);
        this.wavePick++;
    }

    private syncMeteor() {
        if (this.meteor && this.ticks >= this.meteor.until) {
            this.region.removeMob(this.meteor.mob);
            this.meteor = null;
        }
    }

    private run(event: YamaEvent) {
        const boss = this.boss;
        const fight = this.fight;
        switch (event.kind) {
            case "cast": {
                boss.play("seq.npc_yama01_magic01");
                const fire = event.style === "magic";
                boss.addSpotAnim({ id: gv(fire ? SPOT.castFire : SPOT.castShadow), channel: "cast" });
                this.player.addSpotAnim({ id: gv(fire ? SPOT.envelopFire : SPOT.envelopShadow), channel: "yama" });
                this.fx.sound(fire ? "synth.yama_magic_fire_pre_attack_01" : "synth.yama_ranged_pre_attack_01", fight.yama);
                break;
            }
            case "snap": {
                const fire = event.style === "magic";
                this.fx.sound("synth.yama_hand_click_05", fight.yama);
                this.player.addSpotAnim({ id: gv(fire ? SPOT.snapFire : SPOT.snapShadow), channel: "yama" });
                if (event.blocked) {
                    this.player.addProjectile(new Projectile(null, 0, boss, this.player, "typeless", { setDelay: 0 }));
                    break;
                }
                const p3 = fight.phase === "p3";
                this.strike(fire ? this.magic : this.ranged, fire ? "magic" : "range", fire ? "magic" : "missiles", LEAK.distance[p3 ? 1 : 0], 0, false);
                this.fx.sound(fire ? "synth.yama_magic_fire_attack_player_explode_01" : "synth.yama_ranged_attack_player_explosion_01");
                break;
            }
            case "melee": {
                boss.play("seq.npc_yama01_melee01");
                const p3 = fight.phase === "p3";
                this.strike(this.melee, "slash", "melee", LEAK.melee[p3 ? 1 : 0], 0, true);
                break;
            }
            case "special": {
                const target = this.bridge.sim;
                if (event.name === "rockfall") {
                    boss.play("seq.npc_yama01_magic02");
                    boss.addSpotAnim({ id: gv("spotanim.vfx_yama_flaming_rock_spotanim_01"), channel: "cast" });
                    this.fx.projectile(fight.yama, target, "spotanim.vfx_yama_flaming_rock_projectile_01", SPECIAL_LANDS, ROCK_FLIGHT);
                    this.fx.sound("synth.yama_flaming_rock_fall_01", fight.yama);
                } else if (event.name === "meteor") {
                    boss.play("seq.npc_yama01_magic02");
                    boss.addSpotAnim({ id: gv("spotanim.vfx_yama_meteor_spotanim01"), channel: "cast" });
                    this.fx.sound("synth.yama_meteor_fall_01", fight.yama);
                } else if (event.name === "spike") {
                    boss.play("seq.npc_yama01_stomp01");
                    boss.addSpotAnim({ id: gv("spotanim.vfx_yama_shadow_spike_spotanim_01"), channel: "cast" });
                    this.fx.projectile(fight.yama, target, "spotanim.vfx_yama_shadow_spike_projectile_01", SPECIAL_LANDS, SPIKE_FLIGHT);
                    this.fx.sound("synth.yama_shadow_spike_01", fight.yama);
                } else {
                    boss.play("seq.npc_yama01_stomp01");
                    boss.addSpotAnim({ id: gv("spotanim.vfx_yama_shadow_root_spotanim_01"), channel: "cast" });
                    this.fx.projectile(fight.yama, target, "spotanim.vfx_yama_shadow_root_projectile_01", SPECIAL_LANDS, SPIKE_FLIGHT);
                    this.fx.sound("synth.yama_shadow_root_projectile_01", fight.yama);
                }
                break;
            }
            case "meteor": {
                if (this.meteor) this.region.removeMob(this.meteor.mob);
                const sw = { x: event.centre.x - 3, z: event.centre.z - 3 };
                const mob = new PropMob(this.region, toTrainer(sw), { name: "Meteor", npc: "npc.yama_meteor_npc", seqs: METEOR_SEQS, size: 7, idle: "seq.vfx_yama_meteor_impact_03" });
                this.region.addMob(mob);
                this.meteor = { mob, until: this.ticks + SPECIAL_LANDS + 1 };
                break;
            }
            case "flares":
                if (fight.phase !== "p3") boss.play("seq.npc_yama_summon01");
                break;
            case "slam":
                boss.play("seq.npc_yama01_portal01");
                this.fx.sound("synth.yama_axe_strike_ground_impact", fight.yama);
                break;
            case "throw":
                boss.play("seq.npc_yama01_magic01");
                boss.addSpotAnim({ id: gv("spotanim.vfx_npc_yama_fire_skull_spotanim01"), channel: "skull" });
                break;
            case "crash":
                for (const t of event.crash.tiles) {
                    this.fx.projectile(fight.yama, t, "spotanim.vfx_proj_yama_fire_skull_01", CRASH_LANDS, SKULL_FLIGHT);
                    this.fx.spot("spotanim.vfx_flaming_skull_fire_impact01", t, 0, CRASH_LANDS * 30);
                }
                break;
            case "burst":
                for (const t of event.crash.burst) this.fx.spot("spotanim.vfx_flaming_skull_shadow_impact01", t);
                break;
        }
    }

    /** An accuracy-rolled hit, the protection prayer read now; [leak] is the share that gets through a matching prayer. */
    private strike(weapon: Weapon, style: string, protection: Protection, leak: number, delay: number, poisons: boolean) {
        if (this.bridge.holdFire) return 0;
        const bonuses = { ...NO_GEAR_BONUS, attackStyle: style };
        weapon._calculatePrayerEffects(this.boss, this.player, bonuses);
        weapon.rollDamage(this.boss, this.player, bonuses);
        let damage = Math.max(0, weapon.damage);
        const onPrayer = this.bridge.sim.protects(protection);
        if (onPrayer) damage = Math.floor(damage * leak);
        this.attacks++;
        if (onPrayer) this.prayed++;
        this.player.addProjectile(new Projectile(weapon, damage, this.boss, this.player, style, { setDelay: delay + 1, visuals: { hidden: true } }));
        if (poisons && damage > 0 && this.fx.random.nextInt(POISON_ODDS) === 0) this.fx.later(Math.max(1, delay), () => this.bridge.poison.apply(POISON));
        return damage;
    }
}

/** Map orientations of the west pocket's stones (cache), for drawing them as the map does. */
const STONE_ORI: Record<string, number> = {
    "7,31": 2, "6,34": 3, "8,34": 3, "5,37": 1, "7,37": 2, "9,37": 3, "5,40": 1, "7,40": 1, "9,40": 3, "6,43": 2, "8,43": 3, "7,46": 1,
};

export function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

/** Yama's domain: you start in front of the throne and he appears in the middle of the arena. */
export class YamaRegion extends RoomRegion {
    controller: YamaController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly main?: Element,
    ) {
        super(loadouts, "yama", "Yama");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new YamaController(this, player, this.seed, this.main);
        this.addEntity(this.controller);
        const fight = this.controller.fight;
        this.controller.fx.message(
            `Yama: ${MAX_HP} hitpoints. The glyphs nearest his throne are ${fight.mainGlyph}: he opens with ${fight.mainGlyph === "fire" ? "ranged" : "magic"}, then a ${fight.mainGlyph} special.`,
            "ff981f",
        );
    }
}

export type { Unit };
