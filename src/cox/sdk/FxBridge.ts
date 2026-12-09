import { GraphicsObject, Player, Projectile, Region, SetEffectTypes, Unit, Weapon } from "osrs-sdk";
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

/** The poison on each player, for items (antipoisons) to reach. */
export const PLAYER_POISON = new WeakMap<Player, Poison>();

/** A rendered unit that can play a cache sequence by gameval name. */
export interface SeqPlayer {
    play(seq: string): void;
}

/** Spotanims that sit on the player rather than on the floor. */
const ON_PLAYER: ReadonlySet<string> = new Set([
    "spotanim.olm_playerswap_0",
    "spotanim.olm_playerswap_1",
    "spotanim.olm_playerswap_2",
    "spotanim.olm_playerswap_3",
]);

/**
 * The seam between engine-neutral room logic and the engine for one player: copies the engine
 * player into a [SimPlayer] before logic runs, then turns the logic's [FxEvent]s into engine hits,
 * projectiles, graphics, chat and stat changes. Room controllers handle the room-specific events.
 */
export class FxBridge {
    readonly sim: SimPlayer;
    readonly poison = new Poison();
    private prayerLock = 0;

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
    }

    /**
     * An npc's attack on the player, rolled by the engine (accuracy, max hit from the npc's stats),
     * landing after [delay] ticks. A matching protection prayer multiplies the damage by [protectedFactor].
     */
    npcHit(from: Unit, weapon: Weapon, style: string, protection: Protection, protectedFactor: number, delay = 0): number {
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
        if (this.sim.protects(protection)) damage = Math.floor(damage * protectedFactor);
        this.player.addProjectile(new Projectile(weapon, damage, from, this.player, style, { setDelay: delay, visuals: { hidden: true } }));
        return damage;
    }

    /** Applies the shared events; returns the ones a room controller must handle itself. */
    apply(events: FxEvent[]): FxEvent[] {
        const rest: FxEvent[] = [];
        for (const e of events) {
            switch (e.kind) {
                case "hit":
                    this.player.addProjectile(new Projectile(null, e.damage, this.player, this.player, "typeless", { setDelay: 0 }));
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
                    sfx(e.name as Parameters<typeof sfx>[0], e.at ? this.soundTile(e.at) : undefined);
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
        if (sim.overhead === null) {
            for (const name of Object.values(PROTECTIONS)) this.player.prayerController.findPrayerByName(name)?.deactivate();
        }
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
        if (sim.prayerLockTicks > 0) {
            this.prayerLock = Math.max(this.prayerLock, sim.prayerLockTicks);
            sim.prayerLockTicks = 0;
            for (const prayer of this.player.prayerController.activePrayers()) prayer.deactivate();
        }
    }

    private projectile(from: SimNpc | Tile, to: SimPlayer | Tile, spot: string, ticks: number, heights?: ProjectileHeights) {
        const source = from instanceof SimNpc ? this.unitOf(from) : this.tileSource(from, heights?.start ?? 0);
        if (!source) return;
        const target: Unit | { x: number; y: number; z: number } =
            to instanceof SimPlayer
                ? this.player
                : {
                      ...toTrainer(to),
                      z: this.region.groundHeight(toTrainer(to).x + 0.5, toTrainer(to).y - 0.5) + (heights?.end ?? 0) / 128,
                  };
        const visual = new Projectile(null, 0, source as Unit, target as never, "magic", {
            setDelay: Math.max(1, ticks),
            visuals: { spotAnim: { id: gv(spot as Gameval) } },
        });
        this.region.addProjectileGraphic(visual.graphic);
    }

    /** A stand-in for a projectile that starts on a bare tile, [height] cache units up. */
    private tileSource(at: Tile, height: number) {
        const location = toTrainer(at);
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
        if (at instanceof SimPlayer || ON_PLAYER.has(spot)) {
            this.player.addSpotAnim({ id, channel: "room" });
            return;
        }
        this.region.addEntity(new GraphicsObject(this.region, toTrainer(at), id, { height: height / 128, delay }));
    }
}

/** Justiciar set effect, as the engine applies it to its own attacks: 1% less damage per 30 defence against the style. */
function justiciarBlock(player: Player, style: string, damage: number): number {
    if (!player.setEffects.some((effect) => effect.effectName() === SetEffectTypes.JUSTICIAR)) return 0;
    const defence = player.bonuses.defence[style as keyof typeof player.bonuses.defence];
    return defence === undefined ? 0 : Math.ceil(Math.max(defence / 3000, 0) * damage);
}
