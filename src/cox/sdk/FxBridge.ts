import {
    GraphicsObject,
    LinearProjectileMotionInterpolator,
    Location3,
    Player,
    Projectile,
    ProjectileMotionInterpolator,
    Region,
    SetEffectTypes,
    Unit,
    Weapon,
} from "osrs-sdk";
import type { ProjectileOptions } from "osrs-sdk";
import { Protection, SimNpc, SimPlayer, Stat } from "../../core/actors";
import { FxEvent, ProjectileHeights } from "../../core/fx";
import { Poison } from "../../core/poison";
import { playerTickers } from "./PlayerTick";
import { Tile } from "../../core/tile";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { toSim, toTrainer } from "./coords";
import { sfx } from "../../boss-kit/sfx";
import { ClientFlight } from "../../boss-kit/clientFlight";

const PROTECTIONS: Record<Protection, string> = {
    melee: "Protect from Melee",
    missiles: "Protect from Range",
    magic: "Protect from Magic",
};

const STAT_NAMES: Record<Stat, "attack" | "strength" | "defence" | "range" | "magic" | "prayer"> = {
    attack: "attack",
    strength: "strength",
    defence: "defence",
    ranged: "range",
    magic: "magic",
    prayer: "prayer",
};

/** A launch delay never eats the whole flight: a short throw still shows for this many client cycles. */
const MIN_FLIGHT_CYCLES = 10;
const CYCLE_MS = 20;

/** Raid-wide prayer rules for the page: [leak] is the share of a prayed npc hit that still lands (ToA Quiet Prayers). */
export const prayerRules = { leak: 0 };

/** The poison on each player, for items (antipoisons) to reach. */
export const PLAYER_POISON = new WeakMap<Player, Poison>();

/** A rendered unit that can play a cache sequence by gameval name. */
export interface SeqPlayer {
    play(seq: string): void;
}

/**
 * The seam between engine-neutral room logic and the engine for one player: copies the engine
 * player into a [SimPlayer] before logic runs, then turns the logic's [FxEvent]s into engine hits,
 * projectiles, graphics, chat and stat changes. Room controllers handle the room-specific events.
 */
export class FxBridge {
    readonly sim: SimPlayer;
    readonly poison = new Poison();
    private prayerLock = 0;
    private protectionLock = 0;
    /** Set once the room is won: attacks the fight still makes don't reach the player. */
    holdFire = false;

    constructor(
        private readonly region: Region,
        readonly player: Player,
        private readonly unitOf: (npc: SimNpc) => (Unit & Partial<SeqPlayer>) | undefined,
    ) {
        this.sim = new SimPlayer("You", toSim(player.location), player.stats.hitpoint);
        PLAYER_POISON.set(player, this.poison);
    }

    pull() {
        const p = this.sim;
        p.tile = toSim(this.player.location);
        p.hp = this.player.currentStats.hitpoint;
        p.stats.prayer = this.player.currentStats.prayer ?? 0;
        const active = this.player.prayerController.activePrayers().map((prayer) => prayer.name);
        p.overhead = (Object.keys(PROTECTIONS) as Protection[]).find((k) => active.includes(PROTECTIONS[k])) ?? null;
        p.frozenTicks = 0;
        for (const tick of playerTickers) tick(this.player);
        const poisoned = this.poison.tick();
        if (poisoned > 0) this.player.addProjectile(new Projectile(null, poisoned, this.player, this.player, this.poison.venom ? "venom" : "poison", { setDelay: 0 }));
        if (this.prayerLock > 0) {
            this.prayerLock--;
            for (const prayer of this.player.prayerController.activePrayers()) prayer.deactivate();
            p.overhead = null;
        }
        if (this.protectionLock > 0) {
            this.protectionLock--;
            this.dropProtection();
            p.overhead = null;
        }
    }

    private dropProtection() {
        for (const name of Object.values(PROTECTIONS)) this.player.prayerController.findPrayerByName(name)?.deactivate();
    }

    /**
     * An npc's attack on the player, rolled by the engine (accuracy, max hit from the npc's stats),
     * landing [delay] ticks from now: 0 is this tick (a swing), a projectile's flight ticks is the tick it is
     * drawn arriving, the same count [Fx.hazard] and [Fx.later] use. A matching protection prayer multiplies the
     * damage by [protectedFactor] (plus the page's prayer leak, see [prayerRules]).
     */
    npcHit(from: Unit, weapon: Weapon, style: string, protection: Protection, protectedFactor: number, delay = 0, source?: string, noSplash = false): number {
        if (this.holdFire) return 0;
        const bonuses = {
            attackStyle: style,
            styleBonus: 0,
            voidMultiplier: 1,
            gearMeleeMultiplier: 1,
            gearMageMultiplier: 1,
            gearRangeMultiplier: 1,
            overallMultiplier: 1,
        };
        weapon._calculatePrayerEffects(from, this.player, bonuses);
        weapon.rollDamage(from, this.player, bonuses);
        let damage = Math.max(0, weapon.damage);
        damage -= justiciarBlock(this.player, style, damage);
        if (protectedFactor !== 1 && this.sim.protects(protection)) damage = Math.floor(damage * Math.min(1, protectedFactor + prayerRules.leak));
        if (noSplash && (!weapon.lastHitHit || this.sim.overhead === protection)) return 0;
        this.player.addProjectile(new Projectile(weapon, damage, from, this.player, style, { setDelay: Math.max(0, delay) + 1, visuals: { hidden: true }, source } as ProjectileOptions));
        return damage;
    }

    /** Applies the shared events; returns the ones a room controller must handle itself. */
    apply(events: FxEvent[]): FxEvent[] {
        const rest: FxEvent[] = [];
        for (const e of events) {
            switch (e.kind) {
                case "hit":
                    this.player.addProjectile(new Projectile(null, e.damage, this.player, this.player, "typeless", { setDelay: 0, source: e.source, prayer: e.prayer } as ProjectileOptions));
                    break;
                case "teleport":
                    this.player.setLocation(toTrainer(e.to));
                    this.player.destinationLocation = toTrainer(e.to);
                    this.player.pathTargetLocation = undefined;
                    break;
                case "projectile":
                    this.projectile(e.from, e.to, e.spot, e.ticks, e.heights);
                    break;
                case "spot":
                    this.spot(e.spot, e.at, e.height, e.delay);
                    break;
                case "message":
                    chat.push(e.text, e.colour);
                    break;
                case "say":
                    if (e.who instanceof SimNpc) this.unitOf(e.who)?.setOverheadText(e.text);
                    else this.player.setOverheadText(e.text);
                    break;
                case "npc-anim":
                    this.unitOf(e.npc)?.play?.(e.seq);
                    break;
                case "sound":
                    sfx(e.name as Parameters<typeof sfx>[0], e.at ? this.soundTile(e.at) : undefined, e.range, (e.delay ?? 0) * CYCLE_MS);
                    break;
                default:
                    rest.push(e);
            }
        }
        this.push();
        return rest;
    }

    /** Where an area sound comes from: an npc's centre, or a tile. */
    private soundTile(at: SimNpc | Tile) {
        if (!(at instanceof SimNpc)) return toTrainer(at);
        const unit = this.unitOf(at);
        if (!unit) return toTrainer(at.tile);
        const half = (unit.size - 1) / 2;
        return { x: unit.location.x + half, y: unit.location.y - half };
    }

    private push() {
        const stats = this.player.currentStats;
        const sim = this.sim;
        if (sim.overhead === null) this.dropProtection();
        stats.prayer = Math.min(stats.prayer ?? 0, sim.stats.prayer);
        for (const stat of ["attack", "strength", "defence", "ranged", "magic"] as Stat[]) {
            const lost = sim.baseStats[stat] - sim.stats[stat];
            if (lost > 0) stats[STAT_NAMES[stat]] = Math.max(0, (stats[STAT_NAMES[stat]] ?? 0) - lost);
            sim.stats[stat] = sim.baseStats[stat];
        }
        if (sim.frozenTicks > 0) this.player.freeze(sim.frozenTicks);
        if (sim.poison > 0) {
            this.poison.apply(sim.poison);
            sim.poison = 0;
        }
        if (sim.protectionLockTicks > 0) {
            this.protectionLock = Math.max(this.protectionLock, sim.protectionLockTicks);
            sim.protectionLockTicks = 0;
            this.dropProtection();
        }
        if (sim.prayerLockTicks > 0) {
            this.prayerLock = Math.max(this.prayerLock, sim.prayerLockTicks);
            sim.prayerLockTicks = 0;
            for (const prayer of this.player.prayerController.activePrayers()) prayer.deactivate();
        }
    }

    private projectile(from: SimNpc | Tile, to: SimPlayer | Tile, spot: string, ticks: number, heights?: ProjectileHeights) {
        const target: Unit | { x: number; y: number; z: number } =
            to instanceof SimPlayer
                ? this.player
                : {
                      ...toTrainer(to),
                      z: this.region.groundHeight(toTrainer(to).x + 0.5, toTrainer(to).y - 0.5) + (heights?.end ?? 0) / 128,
                  };
        const unit = from instanceof SimNpc ? this.unitOf(from) : undefined;
        if (from instanceof SimNpc && !unit) return;
        const source = unit
            ? heights?.forward
                ? this.pointSource(this.inFront(unit, to instanceof SimPlayer ? this.player.location : toTrainer(to), heights.forward), heights.start ?? unit.height * 96)
                : unit
            : this.tileSource(from as Tile, heights?.start ?? 0);
        const start = heights?.start;
        const end = heights?.end;
        const visual = new Projectile(null, 0, source as Unit, target as never, "magic", {
            setDelay: Math.max(1, ticks),
            visuals: {
                spotAnim: { id: gv(spot as Gameval) },
                verticalOffset: source === unit && unit && start !== undefined ? start / 128 - unit.height * 0.75 : 0,
                motionInterpolator: flight(heights, to instanceof SimPlayer && end !== undefined ? end / 128 - this.player.height * 0.5 : 0),
                startCycleOffset: heights?.delay === undefined ? undefined : heights.travel !== undefined ? heights.delay : Math.min(heights.delay, Math.max(1, ticks) * 30 - MIN_FLIGHT_CYCLES),
                endCycleOffset: heights?.travel === undefined ? undefined : (heights.delay ?? 0) + heights.travel,
            },
        });
        this.region.addProjectileGraphic(visual.graphic);
    }

    /** The point [tiles] from [unit]'s centre towards [to] (never past it), in trainer coordinates. */
    private inFront(unit: Unit, to: { x: number; y: number }, tiles: number) {
        const half = (unit.size - 1) / 2;
        const x = unit.location.x + half;
        const y = unit.location.y - half;
        const dx = to.x - x;
        const dy = to.y - y;
        const length = Math.hypot(dx, dy);
        const step = length === 0 ? 0 : Math.min(tiles, length) / length;
        return { x: x + dx * step, y: y + dy * step };
    }

    /** A stand-in for a projectile that starts on a bare tile, [height] cache units up. */
    private tileSource(at: Tile, height: number) {
        return this.pointSource(toTrainer(at), height);
    }

    private pointSource(location: { x: number; y: number }, height: number) {
        const z = this.region.groundHeight(location.x + 0.5, location.y - 0.5) + height / 128;
        return {
            location,
            size: 1,
            height: 0,
            isPlayer: false,
            getPerceivedLocation: () => ({ ...location, z }),
            getClosestTileTo: () => [location.x, location.y],
        };
    }

    private spot(spot: string, at: SimPlayer | Tile, height = 0, delay = 0) {
        const id = gv(spot as Gameval);
        if (at instanceof SimPlayer) {
            this.player.addSpotAnim({ id, channel: "room" });
            return;
        }
        this.region.addEntity(new GraphicsObject(this.region, toTrainer(at), id, { height: height / 128 + FLOOR_CLEARANCE, delay }));
    }
}

/** Floor patterns lie up to 0.03 tiles over the ground and would hide a flat graphic such as a rock's shadow. */
const FLOOR_CLEARANCE = 0.02;

/**
 * How a projectile flies to [rise] tiles above where the engine aims (half a unit's height, or the target tile's
 * end height): a straight line, or with an angle or progress the client's own curve.
 */
function flight(heights: ProjectileHeights | undefined, rise: number): ProjectileMotionInterpolator | undefined {
    if (heights?.angle !== undefined || heights?.progress !== undefined) return new ClientFlight(heights.angle ?? 0, heights.progress ?? 0, rise);
    if (rise === 0) return undefined;
    const line = new LinearProjectileMotionInterpolator();
    const lift = (to: Location3) => ({ ...to, z: (to.z ?? 0) + rise });
    return {
        interpolate: (from, to, percent) => line.interpolate(from, lift(to), percent),
        interpolatePitch: (from, to, percent) => line.interpolatePitch(from, lift(to), percent),
    };
}

/** Justiciar set effect, as the engine applies it to its own attacks: 1% less damage per 30 defence against the style. */
function justiciarBlock(player: Player, style: string, damage: number): number {
    if (!player.setEffects.some((effect) => effect.effectName() === SetEffectTypes.JUSTICIAR)) return 0;
    const defence = player.bonuses.defence[style as keyof typeof player.bonuses.defence];
    return defence === undefined ? 0 : Math.ceil(Math.max(defence / 3000, 0) * damage);
}
