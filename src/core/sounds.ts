import type { Gameval } from "../generated/gamevals.js";

type Seq = Extract<Gameval, `seq.${string}`>;
type Synth = Extract<Gameval, `synth.${string}`>;

/** One sound on an animation: [frame index it starts on, sound], or just the sound for frame 0. */
export type FrameSound = Synth | readonly [number, Synth];

/**
 * A sim's own animation sounds, for animations whose cache entry has none (older bosses: the live game sends
 * those from the server). Each src/bosses/<key>/sounds.ts exports one as SOUNDS; npm run assets bakes them
 * into the animations, so whatever plays the animation plays the sound, as an area sound around the actor.
 */
export interface SimSounds {
    seqs: Partial<Record<Seq, FrameSound | readonly FrameSound[]>>;
}

/** [seq id -> [{frame, id}]] for the cache reader, through [ids] (the generated gamevals). */
export function seqSoundTable(all: SimSounds[], ids: Record<string, number>) {
    const table: Record<number, { frame: number; id: number }[]> = {};
    for (const sounds of all)
        for (const [seq, value] of Object.entries(sounds.seqs) as [Seq, FrameSound | readonly FrameSound[]][]) {
            const list = (typeof value === "string" || typeof value[0] === "number" ? [value] : value) as readonly FrameSound[];
            for (const sound of list) {
                const [frame, synth] = typeof sound === "string" ? [0, sound] : sound;
                if (ids[seq] === undefined || ids[synth] === undefined) throw new Error(`Unknown gameval in sounds: ${seq} / ${synth}`);
                (table[ids[seq]] ??= []).push({ frame, id: ids[synth] });
            }
        }
    return table;
}
