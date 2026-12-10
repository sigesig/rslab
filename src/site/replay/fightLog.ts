import { Region, Settings, Trainer, Unit, World } from "osrs-sdk";
import type { Projectile } from "osrs-sdk";
import { addToHistory, hadCombat, newAttempt, noteCombat, updateBest } from "../../core/attempts";
import type { AttemptLog, AttemptSummary, Bests, BestResult, Outcome } from "../../core/attempts";
import { Recording } from "./recorder";

/** How a sim says it has been beaten: a count that goes up by one per kill (a raid completion counts as one). */
export type KillCounter = (region: Region) => number;

export interface Attempt {
    readonly id: number;
    readonly log: AttemptLog;
    readonly tickTimes: readonly number[];
    best: BestResult | null;
    video: Blob | null;
    videoType: string;
    /** "none" when this browser can't film the canvas, "saving" until the video is ready, "dropped" once it was let go to save memory. */
    videoState: "none" | "saving" | "ready" | "dropped";
}

const BESTS_KEY = "rs-lab-bests";
const HISTORY_KEY = "rs-lab-attempts";
/** Recordings kept in memory; older attempts keep their stats only. */
const VIDEOS_KEPT = 3;
/** Total size of the kept recordings; past it the oldest ones go first (the newest is always kept). */
const VIDEO_BUDGET_BYTES = 400 * 1024 * 1024;
/** Filming carries on this long after the end, so the death or kill animation is in the replay. */
const TAIL_MS = { kill: 3000, death: 2400, restart: 0 } as const;

const STYLE_SOURCES: Record<string, string> = {
    poison: "Poison",
    venom: "Venom",
    recoil: "Recoil",
    typeless: "Hazards",
};

function readJson<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key: string, value: unknown) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // storage full or blocked: bests just don't persist
    }
}

function sourceOf(projectile: Projectile, target: Unit, names: Record<string, string>): string {
    const tagged = (projectile.options as { source?: string }).source;
    if (tagged) return names[tagged] ?? tagged[0].toUpperCase() + tagged.slice(1);
    const from = projectile.from;
    if (from && from !== target) {
        const name = from.mobName?.();
        if (name) return name;
    }
    return STYLE_SOURCES[projectile.attackStyle] ?? (projectile.attackStyle ? projectile.attackStyle[0].toUpperCase() + projectile.attackStyle.slice(1) : "Hazards");
}

type Listener = () => void;

/**
 * Follows the fight on the page: each attempt from the end of the countdown to a kill, a death or a restart,
 * with every hit taken and dealt, the per-tick recording, personal bests and the recent attempts list.
 */
class FightLog {
    sim = "";
    name = "";
    private kills: KillCounter = () => 0;
    private practice: () => boolean = () => false;
    private sourceNames: Record<string, string> = {};
    private region: Region | null = null;
    private current: { attempt: Attempt; recording: Recording; tick: number; killsAtStart: number } | null = null;
    private readonly counted = new WeakSet<Projectile>();
    private readonly listeners = new Set<Listener>();
    /** Set by a kill: the next attempt waits for the next fight (a hit either way) or a reset, so nothing after a win counts as a death. */
    private won = false;
    private nextId = 1;
    private version = 0;
    private finishedAttempts: Attempt[] = [];
    bests: Bests = readJson<Bests>(BESTS_KEY, {});

    /**
     * Starts following [region] for the sim [sim] ([name] on screen); [kills] tells kills apart from deaths,
     * [sourceNames] turns the sim's damage source keys into words, [practice] marks runs that can't set bests.
     */
    follow(sim: string, name: string, region: Region, kills?: KillCounter, sourceNames: Record<string, string> = {}, practice?: () => boolean) {
        installHooks();
        this.sim = sim;
        this.name = name;
        this.region = region;
        this.won = false;
        if (kills) this.kills = kills;
        this.sourceNames = sourceNames;
        if (practice) this.practice = practice;
    }

    get attempts(): readonly Attempt[] {
        return this.finishedAttempts;
    }

    get live(): Attempt | null {
        return this.current?.attempt ?? null;
    }

    get liveTick(): number {
        return this.current?.tick ?? 0;
    }

    history(sim = this.sim): AttemptSummary[] {
        return readJson<Record<string, AttemptSummary[]>>(HISTORY_KEY, {})[sim] ?? [];
    }

    readonly subscribe = (listener: Listener) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    readonly snapshot = () => this.version;

    private changed() {
        this.version++;
        this.listeners.forEach((listener) => listener());
    }

    onTick(region: Region) {
        if (region !== this.region) return;
        const player = region.players[0];
        if (!this.current) {
            if (this.won || region.world.getReadyTimer > 0 || !player || player.dying > -1) return;
            this.begin(region);
        }
        const current = this.current!;
        current.tick++;
        current.attempt.log.endTick = current.tick;
        if (!current.attempt.log.practice && this.practice()) current.attempt.log.practice = true;
        current.recording.markTick();
        if (this.kills(region) > current.killsAtStart) {
            this.end("kill");
            return;
        }
        if (player && player.currentStats.hitpoint <= 0) this.end("death");
    }

    private begin(region: Region, tick = -1) {
        const log = newAttempt(this.sim, Date.now(), Settings.loadout ?? "", this.practice());
        const recording = new Recording();
        const attempt: Attempt = { id: this.nextId++, log, tickTimes: recording.tickTimes, best: null, video: null, videoType: recording.mimeType, videoState: recording.recording ? "saving" : "none" };
        this.current = { attempt, recording, tick, killsAtStart: this.kills(region) };
        this.changed();
    }

    /** Ends the attempt under way; a restart before anything happened leaves no trace. */
    end(outcome: Outcome) {
        const current = this.current;
        if (!current) return;
        this.current = null;
        const { attempt, recording } = current;
        attempt.log.outcome = outcome;
        if (outcome === "kill") this.won = true;
        if (outcome === "restart" && !hadCombat(attempt.log)) {
            void recording.stop();
            this.changed();
            return;
        }
        if (outcome === "kill") {
            attempt.best = updateBest(this.bests, attempt.log);
            if (attempt.best.isNew) {
                this.bests = attempt.best.bests;
                writeJson(BESTS_KEY, this.bests);
            }
        }
        const all = readJson<Record<string, AttemptSummary[]>>(HISTORY_KEY, {});
        writeJson(HISTORY_KEY, { ...all, [this.sim]: addToHistory(all[this.sim] ?? [], attempt.log) });
        this.finishedAttempts = [attempt, ...this.finishedAttempts];
        this.finishedAttempts.slice(VIDEOS_KEPT).forEach((old) => {
            if (old.video) {
                old.video = null;
                old.videoState = "dropped";
            }
        });
        void recording.stop(TAIL_MS[outcome]).then((video) => {
            if (this.finishedAttempts.indexOf(attempt) >= VIDEOS_KEPT) return;
            attempt.video = video;
            attempt.videoState = video ? "ready" : "none";
            this.keepWithinBudget();
            this.changed();
        });
        this.changed();
    }

    private keepWithinBudget() {
        let total = 0;
        this.finishedAttempts.forEach((attempt, index) => {
            if (!attempt.video) return;
            total += attempt.video.size;
            if (index > 0 && total > VIDEO_BUDGET_BYTES) {
                total -= attempt.video.size;
                attempt.video = null;
                attempt.videoState = "dropped";
            }
        });
    }

    onReset(region: Region) {
        if (region !== this.region) return;
        this.won = false;
        this.end("restart");
    }

    /** A hit landing on [target] this tick. */
    onLanded(target: Unit, projectile: Projectile) {
        if (this.counted.has(projectile)) return;
        const player = this.region?.players[0];
        if (!this.current && this.won && player && this.region && projectile.damage >= 0 && startsFight(player, target, projectile)) {
            this.won = false;
            this.begin(this.region, 0);
        }
        const current = this.current;
        if (!current) return;
        this.counted.add(projectile);
        if (!player || projectile.damage < 0) return;
        const log = current.attempt.log;
        const tick = current.tick;
        if (target === player) {
            const own = projectile.from === player || !projectile.from;
            if (own && projectile.damage === 0) return;
            log.taken.push({ tick, source: sourceOf(projectile, target, this.sourceNames), style: projectile.attackStyle ?? "", damage: projectile.damage });
            if (!own) noteCombat(log, tick);
        } else if (projectile.from === player && target !== player) {
            log.dealt.push({ tick, target: target.mobName?.() ?? "", damage: projectile.damage });
            noteCombat(log, tick);
        }
    }

    /** A protection prayer check from the overlays' prayer log (prayed or not when an attack was rolled). */
    onPrayerCheck(prayed: boolean) {
        const current = this.current;
        if (!current) return;
        current.attempt.log.prayers.push({ tick: current.tick, prayed });
    }
}

/** A hit that starts the next fight after a win: the player hitting a monster, or a monster hitting the player. */
function startsFight(player: Unit, target: Unit, projectile: Projectile): boolean {
    if (target === player) return !!projectile.from && projectile.from !== player;
    return projectile.from === player;
}

export const fightLog = new FightLog();

let hooked = false;

/** Wraps the engine once: world ticks, region resets and hits landing on any unit. */
function installHooks() {
    if (hooked) return;
    hooked = true;
    const tickRegion = World.prototype.tickRegion;
    World.prototype.tickRegion = function (this: World, region: Region) {
        tickRegion.call(this, region);
        fightLog.onTick(region);
    };
    const reset = Region.prototype.reset;
    Region.prototype.reset = function (this: Region, startWorld?: boolean) {
        fightLog.onReset(this);
        return reset.call(this, startWorld);
    };
    const processIncomingAttacks = Unit.prototype.processIncomingAttacks;
    Unit.prototype.processIncomingAttacks = function (this: Unit) {
        processIncomingAttacks.call(this);
        for (const projectile of this.incomingProjectiles) {
            if (projectile.remainingDelay === 0) fightLog.onLanded(this, projectile);
        }
    };
    const debug = window as unknown as { simDebug?: Record<string, unknown> };
    debug.simDebug = { ...debug.simDebug, fightLog, Trainer };
}
