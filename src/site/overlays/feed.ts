import { Player, Region, Trainer, World } from "osrs-sdk";
import { Protection, SimPlayer } from "../../core/actors";
import { CheckResult, PrayerLog } from "../../core/prayerLog";
import { fightLog } from "../replay/fightLog";
import { addTakeoverRoot, addTakeoverSlot } from "../replay/takeover";

const OVERHEADS: Record<string, Protection> = {
    "Protect from Magic": "magic",
    "Protect from Range": "missiles",
    "Protect from Melee": "melee",
};

export interface MissedCheck {
    readonly id: number;
    readonly protection: Protection;
    readonly tick: number;
}

export interface FeedSnapshot {
    /**
     * Ticks since the fight started (the first tick anyone had a target or an attack was checked; a sleeping
     * boss doesn't count), paused while the player is dead.
     */
    readonly fightTicks: number;
    /** Ticks the world has run since the page (re)started, countdown included. */
    readonly ticks: number;
    readonly misses: readonly MissedCheck[];
    readonly version: number;
}

const log = new PrayerLog();
const listeners = new Set<() => void>();
let snapshot: FeedSnapshot = { fightTicks: 0, ticks: 0, misses: [], version: 0 };
let player: Player | null = null;
let ticks = 0;
let fightTicks = 0;
let missId = 1;
let engaged = false;
let misses: MissedCheck[] = [];

function overheadOf(): Protection | null {
    const name = Trainer.player?.prayerController?.overhead()?.name;
    return name ? (OVERHEADS[name] ?? null) : null;
}

function dead(): boolean {
    const me = Trainer.player;
    return !!me && (me.currentStats.hitpoint <= 0 || me.dying > -1);
}

function inCombat(region: Region): boolean {
    const me = Trainer.player;
    return !!me?.aggro || region.mobs.some((mob) => mob.aggro === me && !mob.isDying());
}

function publish() {
    snapshot = { fightTicks, ticks, misses, version: snapshot.version + 1 };
    listeners.forEach((listener) => listener());
}

function restart(next: Player) {
    player = next;
    ticks = 0;
    fightTicks = 0;
    misses = [];
    engaged = false;
    log.reset();
}

/**
 * What the overlays read, tick by tick: the world's ticks, the fight timer, and every protection-prayer check
 * an attack makes (src/core/prayerLog.ts). One feed per page; a restart (it builds a new player) starts it over.
 */
export const overlayFeed = {
    log,
    get: () => snapshot,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    /** Fraction of the current tick that has passed, for smooth tick bars. */
    tickPercent(): number {
        const world = Trainer.player?.region?.world as (World & { tickPercent?: number }) | undefined;
        return world?.tickPercent ?? 0;
    },
};

let installed = false;

/** Hooks the engine once: every region tick, and every protection check an attack makes. */
export function installOverlayFeed() {
    if (installed) return;
    installed = true;
    addTakeoverRoot(() => log);
    addTakeoverSlot({
        get: () => Object.freeze({ player, ticks, fightTicks, engaged, misses }),
        set: (value) => {
            ({ player, ticks, fightTicks, engaged, misses } = value as { player: Player | null; ticks: number; fightTicks: number; engaged: boolean; misses: MissedCheck[] });
            publish();
        },
    });
    const tickRegion = World.prototype.tickRegion;
    World.prototype.tickRegion = function (this: World, current: Region) {
        if (Trainer.player !== player) restart(Trainer.player);
        ticks++;
        if (!dead() && (fightTicks > 0 || (this.getReadyTimer === 0 && (engaged || inCombat(current))))) fightTicks++;
        log.begin(ticks, overheadOf());
        try {
            tickRegion.call(this, current);
        } finally {
            log.end(overheadOf());
            publish();
        }
    };
    SimPlayer.onPrayerCheck = (_player, protection, prayed) => {
        engaged = true;
        const result: CheckResult | null = log.check(protection, prayed);
        if (result) fightLog.onPrayerCheck(result !== "missed");
        if (result === "missed") misses = [...misses, { id: missId++, protection, tick: ticks }].slice(-6);
    };
}
