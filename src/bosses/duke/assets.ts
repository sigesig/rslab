import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { SEQ, SPOT } from "./duke";
import { ROOMS } from "./rooms";

/** His sequences (pose index = 2 + position). */
export const DUKE_SEQS = [
    SEQ.asleep,
    SEQ.idle,
    SEQ.melee,
    SEQ.magic,
    SEQ.flare,
    SEQ.wake,
    SEQ.gaze,
    SEQ.death,
    SEQ.reset,
    "seq.npc_duke_sucellus01_death_singleframe_01",
] as const satisfies readonly Gameval[];

/** The prison door eyes' sequences after their own asleep idle (loc pose index = 1 + position). */
export const EYE_SEQS = [...SEQ.eyeRouse, SEQ.eyeWake, SEQ.eyeAwake, SEQ.eyeDeath, "seq.duke_door_eye_01_dead_01"] as const satisfies readonly Gameval[];

export const EYE_LOCS = ["loc.dt2_duke_prisondoor_eye01", "loc.dt2_duke_prisondoor_eye02", "loc.dt2_duke_prisondoor_eye03"] as const satisfies readonly Gameval[];

export const DUKE_LOCS = {
    salt: "loc.duke_sucellus_salt",
    pestle: "loc.duke_sucellus_pestle_mortar",
    pickaxe: "loc.duke_sucellus_pickaxe",
    arder: "loc.duke_sucellus_mushrooms_3",
    arderDepleted: "loc.duke_sucellus_mushrooms_3_depleted",
    musca: "loc.duke_sucellus_mushrooms_1",
    muscaDepleted: "loc.duke_sucellus_mushrooms_1_depleted",
    vat: "loc.duke_sucellus_vat_check",
    vatReady: "loc.duke_sucellus_vat_collect_1_3",
} as const satisfies Record<string, Gameval>;

/**
 * His animations are baked per vertex: split over his npc ids that share one body model, as the game
 * transforms him (asleep, awake, dead). Each npc lists every DUKE_SEQS slot so pose indices line up; the
 * slots it never plays repeat its first sequence, which the bundle stores once.
 */
export const DUKE_GROUPS = {
    "npc.duke_sucellus_asleep": [SEQ.asleep, SEQ.reset],
    "npc.duke_sucellus_awake": [SEQ.idle, SEQ.wake, SEQ.melee, SEQ.magic, SEQ.flare, SEQ.gaze],
    "npc.duke_sucellus_dead": ["seq.npc_duke_sucellus01_death_singleframe_01", SEQ.death],
} as const satisfies Record<string, readonly Gameval[]>;

export type DukeNpc = keyof typeof DUKE_GROUPS;

export function dukeNpcFor(seq: string): DukeNpc | null {
    for (const [npc, seqs] of Object.entries(DUKE_GROUPS)) if ((seqs as readonly string[]).includes(seq)) return npc as DukeNpc;
    return null;
}

/** What the player does in the asylum, beyond the poses every room has (picking up, taking). */
export const PLAYER_SEQ = {
    grind: "seq.human_herbing_grind",
    fill: SEQ.vatFill,
    mine: {
        iron: "seq.human_mining_iron_pickaxe",
        rune: "seq.human_mining_rune_pickaxe",
        dragon: "seq.human_mining_dragon_pickaxe",
        crystal: "seq.human_mining_crystal_pickaxe",
    },
} as const;

const PLAYER_SEQS = [PLAYER_SEQ.grind, PLAYER_SEQ.fill, ...Object.values(PLAYER_SEQ.mine)] as const satisfies readonly Gameval[];

export const CONE_NPCS = ["npc.duke_extremity_cone_1", "npc.duke_extremity_cone_2", "npc.duke_extremity_cone_3"] as const satisfies readonly Gameval[];

/** His body's open eye for the Freezing Gaze, moved by the gaze sequence like the body it sits in. */
export const EYE_MODEL = 49193;

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const groupAnimations = (plays: readonly Gameval[]) => animationsOf(DUKE_SEQS.map((name) => (plays.includes(name) ? name : plays[0])));

const DUKE_SPOTANIMS = [
    SPOT.meleeNpc,
    ...SPOT.icicles,
    SPOT.magic,
    SPOT.magicImpact,
    SPOT.spit,
    SPOT.ventSpawn,
    SPOT.ventIdle,
    SPOT.ventDespawn,
    SPOT.iceShadow,
    SPOT.iceLand,
    SPOT.stunned,
    SPOT.freeze,
    SPOT.orbWarning,
    SPOT.orbBurst,
    SPOT.bile,
] as const satisfies readonly Gameval[];

export const ASSETS = {
    rooms: {
        duke: {
            ...ROOMS.duke,
            swaps: Object.fromEntries(
                [
                    "loc.duke_sucellus_mushrooms_3_noop",
                    "loc.duke_sucellus_mushrooms_1_noop",
                    "loc.duke_sucellus_vat_noop",
                    "loc.duke_sucellus_salt_noop",
                    "loc.duke_sucellus_pestle_mortar_noop",
                    "loc.duke_sucellus_pickaxe_noop",
                    ...EYE_LOCS,
                ].map((name) => [gv(name as Gameval), -1]),
            ),
        },
    },
    npcs: {
        dukeAsleep: { id: gv("npc.duke_sucellus_asleep"), animations: groupAnimations(DUKE_GROUPS["npc.duke_sucellus_asleep"]) },
        duke: { id: gv("npc.duke_sucellus_awake"), animations: groupAnimations(DUKE_GROUPS["npc.duke_sucellus_awake"]) },
        dukeDead: { id: gv("npc.duke_sucellus_dead"), animations: groupAnimations(DUKE_GROUPS["npc.duke_sucellus_dead"]) },
        ...Object.fromEntries(CONE_NPCS.map((name, i) => [`dukeCone${i + 1}`, { id: gv(name) }])),
    },
    locs: {
        ...Object.fromEntries(Object.entries(DUKE_LOCS).map(([key, name]) => [`duke_${key}`, { id: gv(name) }])),
        ...Object.fromEntries(EYE_LOCS.map((name, i) => [`dukeEye${i + 1}`, { id: gv(name), animations: animationsOf(EYE_SEQS) }])),
    },
    models: { dukeEye: { id: EYE_MODEL, animations: { s0: gv(SEQ.gaze) } } },
    playerAnimations: Object.fromEntries(PLAYER_SEQS.map((name) => [name.slice("seq.".length), { id: gv(name) }])),
    spotAnims: Object.fromEntries(DUKE_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
