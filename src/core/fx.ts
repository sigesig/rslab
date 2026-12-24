import { Protection, SimNpc, SimPlayer } from "./actors.js";
import { Range, Rng } from "./rng.js";
import { Tile } from "./tile.js";

/** What a renderer shows. Names are the cache gameval symbols the server content uses. */
export type FxEvent =
    | { kind: "projectile"; from: SimNpc | Tile; to: SimPlayer | Tile; spot: string; ticks: number; heights?: ProjectileHeights }
    | { kind: "spot"; at: SimPlayer | Tile; spot: string; height?: number; delay?: number }
    | { kind: "loc-add"; loc: SimLoc }
    | { kind: "loc-del"; loc: SimLoc }
    | { kind: "loc-anim"; part: string; seq: string }
    | { kind: "part-model"; part: string; loc: string }
    | { kind: "message"; text: string; colour?: string }
    | { kind: "say"; who: SimNpc | SimPlayer; text: string }
    | { kind: "hit"; target: SimPlayer; damage: number; source?: string; prayer?: HitPrayer }
    | { kind: "teleport"; player: SimPlayer; to: Tile }
    | { kind: "npc-anim"; npc: SimNpc; seq: string }
    | { kind: "sound"; name: string; at?: SimNpc | Tile; range?: number; delay?: number };

/**
 * Projectile shape like the client's: start and end heights in full cache units (128 a tile) above the floor
 * (old protocol/Kronos heights are quarter units: 43 there is 172 here), the client cycles (20 ms) before it shows,
 * and how far in front of an npc it leaves. Without a start height an npc throws from 3/4 of its size up.
 * With [angle] or [progress] it flies the client's curve instead of a straight line.
 */
export interface ProjectileHeights {
    readonly start?: number;
    readonly end?: number;
    readonly delay?: number;
    /** Tiles from an npc's centre towards its target where it lets go (a mouth out in front of a big body). */
    readonly forward?: number;
    /** The client's slope: launch angle in 1/256ths of a turn (16 is about 22 degrees up, 254 slightly down). */
    readonly angle?: number;
    /** The client's start distance: cache units (128 a tile) the projectile starts out along its path. */
    readonly progress?: number;
    /**
     * Client cycles it flies after [delay], when it lands before the hit (the server rounds a flight up to whole
     * ticks: 26 + 34 cycles lands at 1.2 s, the hit 3 ticks after launch). Without it the flight ends on the hit tick.
     */
    readonly travel?: number;
}

/** What a hit's prayer came down to: the protection that stops it (undefined when the sim doesn't say) and what was up when it was rolled. */
export interface HitPrayer {
    readonly need?: Protection;
    readonly up: Protection | null;
}

export interface SimLoc {
    readonly id: number;
    readonly type: string;
    readonly tile: Tile;
}

interface PendingHit {
    ticks: number;
    target: SimPlayer;
    damage: number;
    source?: string;
    prayer: HitPrayer;
}

export const DEFAULT_PROJECTILE_TICKS = 2;

/** The effects channel content writes to: random rolls, delayed hits, locs and renderer events. */
export class Fx {
    readonly events: FxEvent[] = [];
    private readonly hits: PendingHit[] = [];
    private readonly delayed: { ticks: number; run: () => void }[] = [];
    private readonly locs = new Map<number, SimLoc>();
    private nextLoc = 1;

    constructor(readonly random: Rng) {}

    roll(r: Range): number {
        return this.random.roll(r);
    }

    /**
     * [damage] to [target] after [delay] ticks; [source] names what hit them in the post-fight stats. A
     * delayed hit is capped at the hitpoints the target has now, when it is rolled, as the game caps npc
     * hits: food eaten before it lands is kept (tick eating). [need] is the protection prayer that stops it, for
     * attacks whose style changes under one name (the death screen says which one was missing).
     */
    hazard(target: SimPlayer, damage: number, delay = 0, source?: string, need?: Protection): void {
        if (this.holdFire) return;
        const prayer = { need, up: target.overhead };
        if (delay <= 0) {
            this.land(target, damage, prayer, source);
            return;
        }
        this.hits.push({ ticks: delay, target, damage: Math.min(damage, Math.max(0, target.hp)), source, prayer });
    }

    /** A projectile from an npc, or from a bare tile (a scarab flying in from a corner). */
    projectile(from: SimNpc | Tile, to: SimPlayer | Tile, spot: string, ticks = DEFAULT_PROJECTILE_TICKS, heights?: ProjectileHeights): void {
        this.events.push({ kind: "projectile", from, to, spot, ticks, heights });
    }

    /** A graphic on a tile or player; [height] in cache units (128 a tile) above the floor, [delay] in 20 ms client cycles. */
    spot(spot: string, at: SimPlayer | Tile, height?: number, delay?: number): void {
        this.events.push({ kind: "spot", at, spot, height, delay });
    }

    message(text: string, colour?: string): void {
        this.events.push({ kind: "message", text, colour });
    }

    say(who: SimNpc | SimPlayer, text: string): void {
        this.events.push({ kind: "say", who, text });
    }

    animLoc(part: string, seq: string): void {
        this.events.push({ kind: "loc-anim", part, seq });
    }

    partModel(part: string, loc: string): void {
        this.events.push({ kind: "part-model", part, loc });
    }

    anim(npc: SimNpc, seq: string): void {
        this.events.push({ kind: "npc-anim", npc, seq });
    }

    /**
     * A cache sound (synth.<name>): an area sound around [at] heard [range] tiles away, or at full volume without
     * [at]; [delay] in 20 ms client cycles.
     */
    sound(name: string, at?: SimNpc | Tile, range?: number, delay?: number): void {
        this.events.push({ kind: "sound", name, at, range, delay });
    }

    /** Runs [run] at the start of the tick [ticks] from now, after due hits land. */
    later(ticks: number, run: () => void): void {
        this.delayed.push({ ticks, run });
    }

    teleport(player: SimPlayer, to: Tile): void {
        player.tile = to;
        this.events.push({ kind: "teleport", player, to });
    }

    addLoc(type: string, tile: Tile): SimLoc {
        const loc = { id: this.nextLoc++, type, tile };
        this.locs.set(loc.id, loc);
        this.events.push({ kind: "loc-add", loc });
        return loc;
    }

    delLoc(loc: SimLoc): void {
        if (!this.locs.delete(loc.id)) return;
        this.events.push({ kind: "loc-del", loc });
    }

    get liveLocs(): SimLoc[] {
        return [...this.locs.values()];
    }

    /** Drops every hit still on its way (the fight was won before they landed). */
    cancelHits(): void {
        this.hits.length = 0;
    }

    /** While set, new hazards don't land: a won room's leftover timers can't hurt the player. */
    holdFire = false;

    /** Lands hits whose delay ran out. Called once per tick before content acts. */
    tick(): void {
        const due = this.hits.filter((h) => --h.ticks <= 0);
        for (const hit of due) {
            this.hits.splice(this.hits.indexOf(hit), 1);
            this.land(hit.target, hit.damage, hit.prayer, hit.source);
        }
        const ready = this.delayed.filter((d) => --d.ticks <= 0);
        for (const action of ready) {
            this.delayed.splice(this.delayed.indexOf(action), 1);
            action.run();
        }
    }

    drain(): FxEvent[] {
        return this.events.splice(0, this.events.length);
    }

    private land(target: SimPlayer, damage: number, prayer: HitPrayer, source?: string): void {
        if (!target.alive) return;
        const dealt = Math.min(target.hp, Math.max(0, damage));
        target.hp -= dealt;
        this.events.push({ kind: "hit", target, damage: dealt, source, prayer });
    }
}
