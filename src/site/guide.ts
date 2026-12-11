import type { Style } from "./card";

/**
 * The step-by-step guides ("see it, do it" cards) on the homescreen and in every sim. false takes away
 * every Guide button and window, and scripts/shoot-guides.mjs then shoots nothing; the guide.ts files can stay.
 */
export const GUIDES_ON = true;

/**
 * One card of a boss's guide (src/bosses/<key>/guide.ts exports `guide: GuideStep[]`, plain data like card.ts):
 * what you see in the fight, then the one thing to do about it.
 */
export interface GuideStep {
    /** The cue, a few words, printed over the picture. */
    see: string;
    /** What to do, a few words. */
    act: string;
    /** One short line under it. */
    note?: string;
    /** A protection prayer drawn next to [act]. */
    pray?: Style;
    /** How scripts/shoot-guides.mjs takes the card's picture from the sim (site-art/guide-<key>-<n>.jpg, n from 1). */
    shot?: GuideShot;
}

export interface GuideShot {
    /** Address parameters for play.html?sim=<key>; a fixed seed makes the same moment come up every time. */
    query?: string;
    /** The world tick to shoot at (the fight runs on its own, the player standing still and invincible). */
    tick: number;
    /** A fixed camera: yaw and pitch in radians, distance in tiles (as the banner shots use them). */
    yaw?: number;
    pitch?: number;
    distance?: number;
    /** Milliseconds of animation to let play after the tick before the picture (default 1500): a wind-up shows early. */
    after?: number;
    /** A tile the player walks to before the wait starts (region-local, z north, as the fight files use them). */
    walk?: { x: number; z: number };
    /** The player attacks the biggest monster in the room from the start (so the fight moves on: phases, enrage). */
    attack?: boolean;
    /** Hide the player model (it otherwise stands in the shot). */
    hidePlayer?: boolean;
    /** A yellow ring around the cue: centre x and y and radius, in percent of the picture's width. */
    ring?: [number, number, number];
}

const files = import.meta.webpackContext("../bosses", { recursive: true, regExp: /^\.\/[^/]+\/guide\.ts$/ });

/** The guide src/bosses/<key>/guide.ts gives, or none (also when GUIDES_ON is false). */
export function guideOf(key: string): GuideStep[] {
    const path = `./${key}/guide.ts`;
    if (!GUIDES_ON || !files.keys().includes(path)) return [];
    return files<{ guide: GuideStep[] }>(path).guide;
}

export const guideShot = (key: string, n: number) => `site-art/guide-${key}-${n}.jpg`;
