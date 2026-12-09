import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { PILLAR_REAL_MODELS, PILLAR_SHADOW_MODELS, SEQ, SPOT } from "./whisperer";
import { ROOMS } from "./rooms";

/** Her sequences, shared by the Odd Figure and the Whisperer so both poses line up (pose index = 2 + position). */
export const WHISPERER_SEQS = [
    SEQ.figure,
    SEQ.rise,
    SEQ.idle,
    ...SEQ.shot.ranged,
    ...SEQ.shot.magic,
    SEQ.melee,
    SEQ.teleport1,
    SEQ.teleport2,
    SEQ.summon,
    SEQ.screechStart,
    SEQ.screechIdle,
    SEQ.screechEnd,
    SEQ.soulsStart,
    SEQ.soulsIdle,
    SEQ.soulsEnd,
    SEQ.soulsAttack,
    SEQ.death,
    "seq.npc_whisperer_01_walk_01",
] as const satisfies readonly Gameval[];

/**
 * Her animations are baked per vertex, so one npc holding all of them is over 40 MiB (Cloudflare serves at most
 * 25). They are spread over her npc ids that share one model, a group each; every npc lists all of WHISPERER_SEQS
 * so pose indices line up, but the slots it never plays repeat her idle, which the bundle stores once.
 */
export const WHISPERER_GROUPS = {
    "npc.whisperer_spawn": [SEQ.figure],
    "npc.whisperer": [SEQ.idle, SEQ.rise, ...SEQ.shot.ranged, ...SEQ.shot.magic, SEQ.melee, SEQ.teleport1, SEQ.teleport2, "seq.npc_whisperer_01_walk_01"],
    "npc.whisperer_melee": [SEQ.idle, SEQ.summon, SEQ.screechStart, SEQ.screechIdle, SEQ.screechEnd],
    "npc.whisperer_quest": [SEQ.idle, SEQ.soulsStart, SEQ.soulsIdle, SEQ.soulsEnd, SEQ.soulsAttack, SEQ.death],
} as const satisfies Record<string, readonly Gameval[]>;

export type WhispererNpc = keyof typeof WHISPERER_GROUPS;

/** The npc (of her three awake ones) whose bundle holds [seq], or null for one none of them plays. */
export function whispererNpcFor(seq: string): Exclude<WhispererNpc, "npc.whisperer_spawn"> | null {
    for (const npc of ["npc.whisperer", "npc.whisperer_melee", "npc.whisperer_quest"] as const)
        if ((WHISPERER_GROUPS[npc] as readonly string[]).includes(seq)) return npc;
    return null;
}

const groupAnimations = (plays: readonly Gameval[]) => animationsOf(WHISPERER_SEQS.map((name) => (plays.includes(name) ? name : plays[0])));

export const TENTACLE_SEQS = [SEQ.tentacleSpawn, SEQ.tentacleAttack] as const satisfies readonly Gameval[];
export const SOUL_SEQS = [SEQ.soulDeath] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

/** The floating columns' bob (the npc's own stand). */
const COLUMN_IDLE = 8867;

export const SEED_LOCS = {
    real: "loc.whisperer_seed_regular_realm_weak",
    safe: "loc.whisperer_seed_shadow_realm_weak",
    danger: "loc.whisperer_seed_shadow_realm_danger",
} as const satisfies Record<string, Gameval>;

const WHISPERER_SPOTANIMS = [
    ...Object.values(SPOT.shot),
    SPOT.magicImpact,
    SPOT.tentacleSpawn,
    SPOT.tentacleAttack,
    ...SPOT.splash,
    SPOT.seedSpawn,
    SPOT.seedSquash,
    SPOT.seedSquashShadow,
    SPOT.seedVanish,
    SPOT.seedVanishShadow,
    SPOT.seedHatch,
    SPOT.screechBoss,
    SPOT.pillarSplash,
    SPOT.wave,
    SPOT.bindTravel,
    SPOT.bindImpact,
    SPOT.bindCast,
] as const satisfies readonly Gameval[];

const column = (id: number) => [`whispererColumn${id}`, { id, animations: { s0: COLUMN_IDLE } }] as const;

export const ASSETS = {
    rooms: { whisperer: ROOMS.whisperer, whispererShadow: ROOMS.whispererShadow },
    npcs: {
        whispererFigure: { id: gv("npc.whisperer_spawn"), animations: groupAnimations(WHISPERER_GROUPS["npc.whisperer_spawn"]) },
        whisperer: { id: gv("npc.whisperer"), animations: groupAnimations(WHISPERER_GROUPS["npc.whisperer"]) },
        whispererMelee: { id: gv("npc.whisperer_melee"), animations: groupAnimations(WHISPERER_GROUPS["npc.whisperer_melee"]) },
        whispererQuest: { id: gv("npc.whisperer_quest"), animations: groupAnimations(WHISPERER_GROUPS["npc.whisperer_quest"]) },
        whispererTentacle: { id: gv("npc.whisperer_tentacle"), animations: animationsOf(TENTACLE_SEQS) },
        whispererSoul: { id: gv("npc.whisperer_soul"), animations: animationsOf(SOUL_SEQS) },
        whispererSoulVulnerable: { id: gv("npc.whisperer_soul_vulnerable"), animations: animationsOf(SOUL_SEQS) },
    },
    locs: Object.fromEntries(Object.entries(SEED_LOCS).map(([key, name]) => [`whispererSeed_${key}`, { id: gv(name) }])),
    models: Object.fromEntries([...new Set([...PILLAR_REAL_MODELS, ...Object.values(PILLAR_SHADOW_MODELS)])].map(column)),
    spotAnims: Object.fromEntries(WHISPERER_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
