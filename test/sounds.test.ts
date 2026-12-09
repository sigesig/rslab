import { test } from "node:test";
import assert from "node:assert/strict";
import { seqSoundTable } from "../src/core/sounds.js";

const IDS = { "seq.a": 10, "seq.b": 11, "synth.x1": 100, "synth.x2": 200 } as Record<string, number>;

test("a bare sound starts on frame 0; tuples and lists keep their frames", () => {
    const table = seqSoundTable(
        [{ seqs: { "seq.a": "synth.x1", "seq.b": [[4, "synth.x2"], "synth.x1"] } as never }],
        IDS,
    );
    assert.deepEqual(table, {
        10: [{ frame: 0, id: 100 }],
        11: [{ frame: 4, id: 200 }, { frame: 0, id: 100 }],
    });
});

test("a single [frame, sound] tuple is one sound, not a list", () => {
    assert.deepEqual(seqSoundTable([{ seqs: { "seq.a": [7, "synth.x2"] } as never }], IDS), { 10: [{ frame: 7, id: 200 }] });
});

test("sims adding sounds to the same animation both keep theirs", () => {
    const table = seqSoundTable([{ seqs: { "seq.a": "synth.x1" } as never }, { seqs: { "seq.a": "synth.x2" } as never }], IDS);
    assert.deepEqual(table[10], [{ frame: 0, id: 100 }, { frame: 0, id: 200 }]);
});

test("an unknown name stops the build", () => {
    assert.throws(() => seqSoundTable([{ seqs: { "seq.a": "synth.nope" } as never }], IDS), /Unknown gameval/);
});
