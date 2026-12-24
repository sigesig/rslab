import type { Region } from "osrs-sdk";
import { DrillRun, DrillScore, DrillTally } from "../../core/drills";
import { overlayFeed } from "../overlays/feed";
import { practice } from "../practice/state";
import { fightLog } from "../replay/fightLog";
import { DrillCard, bestOf, saveScore } from "./drills";

export interface DrillResult {
    readonly score: DrillScore;
    readonly previous: DrillScore | undefined;
    readonly isBest: boolean;
    /** Slowed runs don't count as a best. */
    readonly counts: boolean;
}

/** The drill on this page: feeds each tick to its run, keeps the tally, and stops the world after the last round. */
class DrillSession {
    card: DrillCard | null = null;
    tally = new DrillTally(0);
    result: DrillResult | null = null;
    private boss = "";
    private run: DrillRun | null = null;
    private slowed = false;
    private log: object | null = null;
    private hitsSeen = 0;
    private version = 0;
    private readonly listeners = new Set<() => void>();

    /** Runs [card] on [region]; [start] makes a fresh run on the fight as it stands after each reset. */
    install(region: Region, boss: string, card: DrillCard, start: () => DrillRun) {
        this.boss = boss;
        this.card = card;
        practice.drill = card.name;
        const initialise = region.initialiseRegion.bind(region);
        region.initialiseRegion = () => {
            const result = initialise();
            this.tally = new DrillTally(card.rounds);
            this.result = null;
            this.slowed = false;
            this.run = start();
            this.changed();
            return result;
        };
        const postTick = region.postTick.bind(region);
        region.postTick = () => {
            postTick();
            this.tick(region);
        };
    }

    private tick(region: Region) {
        const player = region.players[0];
        if (!this.run || this.result || !player || region.world.getReadyTimer > 0) return;
        if (practice.speed < 1) this.slowed = true;
        const rounds = this.run.tick({ checks: this.checks(), hits: this.hits() });
        if (rounds.length === 0) return;
        for (const round of rounds) this.tally.add(round);
        player.currentStats.hitpoint = Math.max(player.currentStats.hitpoint, player.stats.hitpoint);
        player.currentStats.prayer = Math.max(player.currentStats.prayer ?? 0, player.stats.prayer ?? 0);
        player.currentStats.run = player.stats.run;
        if (this.tally.done) this.finish(region);
        this.changed();
    }

    private checks() {
        const record = overlayFeed.log.recent[overlayFeed.log.recent.length - 1];
        return (record?.checks ?? []).map(({ protection, result }) => ({ protection, prayed: result !== "missed" }));
    }

    /** Hits since the last look; the fight log starts a new list with each attempt. */
    private hits() {
        const log = fightLog.live?.log ?? null;
        if (log !== this.log) {
            this.log = log;
            this.hitsSeen = 0;
        }
        const taken = log?.taken.slice(this.hitsSeen) ?? [];
        this.hitsSeen += taken.length;
        return taken;
    }

    private finish(region: Region) {
        const { ok, total, points } = this.tally;
        const key = this.card!.key;
        const score = { ok, total, points, at: Date.now() };
        const previous = bestOf(this.boss, key);
        const counts = !this.slowed;
        this.result = { score, previous, counts, isBest: counts && saveScore(this.boss, key, score) };
        region.world.stopTicking();
    }

    readonly subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    readonly snapshot = () => this.version;

    private changed() {
        this.version++;
        this.listeners.forEach((listener) => listener());
    }
}

export const drillSession = new DrillSession();
