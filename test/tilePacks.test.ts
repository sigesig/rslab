import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEnabledPacks, parseGroundMarkers, placeMarker, placeMarkers, splitColour, togglePack } from "../src/core/tilePacks.js";

const olm = { region: 12889, planes: [0] };

test("a marker in the fight's own region lands on its region tile, y flipped to the trainer's south", () => {
    assert.deepEqual(placeMarker({ regionId: 12889, regionX: 28, regionY: 38, z: 0, color: "#FFFFFF00", label: "1" }, olm), {
        x: 28,
        y: 25,
        color: "#FFFF00",
        alpha: 1,
        label: "1",
    });
});

test("markers on another region or plane don't land", () => {
    assert.equal(placeMarker({ regionId: 13138, regionX: 28, regionY: 38, z: 0 }, olm), null);
    assert.equal(placeMarker({ regionId: 12889, regionX: 28, regionY: 38, z: 1 }, olm), null);
});

test("a stitched window takes the north half of its region and the south half of the one above", () => {
    const shrine = { region: (35 << 8) | (128 + 47), planes: [0], stitched: true };
    assert.deepEqual(
        [placeMarker({ regionId: 9007, regionX: 28, regionY: 61, z: 0 }, shrine), placeMarker({ regionId: 9008, regionX: 24, regionY: 0, z: 0 }, shrine)].map(
            (m) => m && [m.x, m.y],
        ),
        [
            [28, 34],
            [24, 31],
        ],
    );
    assert.equal(placeMarker({ regionId: 9007, regionX: 28, regionY: 20, z: 0 }, shrine), null);
    assert.equal(placeMarker({ regionId: 9008, regionX: 28, regionY: 40, z: 0 }, shrine), null);
});

test("a shifted grid (the Inferno's x - 6, 60 - y) moves the marker with it", () => {
    const placed = placeMarker({ regionId: 9043, regionX: 22, regionY: 46, z: 0, color: "#FFFF0000" }, { region: 9043, planes: [0], dx: -6, top: 60 });
    assert.deepEqual(placed && [placed.x, placed.y, placed.color], [16, 14, "#FF0000"]);
});

test("RuneLite colours split into CSS colour and alpha", () => {
    assert.deepEqual(splitColour("#7D000000"), { color: "#000000", alpha: 0x7d / 255 });
    assert.deepEqual(splitColour("#00000000"), { color: "#000000", alpha: 0 });
    assert.deepEqual(splitColour("#30ff00"), { color: "#30FF00", alpha: 1 });
    assert.deepEqual(splitColour(undefined), { color: "#FFFF00", alpha: 1 });
});

test("a pasted export keeps good markers and drops the rest", () => {
    const text = JSON.stringify([
        { regionId: 9551, regionX: 23, regionY: 51, z: 0, color: "#FF00FAFF", label: " Safespot 2 " },
        { regionId: 9551, regionX: 64, regionY: 1, z: 0 },
        { regionId: "9551", regionX: 1, regionY: 1 },
        { regionId: 9551, regionX: 2, regionY: 3 },
    ]);
    assert.deepEqual(parseGroundMarkers(text), [
        { regionId: 9551, regionX: 23, regionY: 51, z: 0, color: "#FF00FAFF", label: "Safespot 2" },
        { regionId: 9551, regionX: 2, regionY: 3, z: 0 },
    ]);
    assert.deepEqual(parseGroundMarkers("not json"), []);
    assert.deepEqual(parseGroundMarkers('{"regionId":1}'), []);
});

test("two markers on one tile show once, the later one winning", () => {
    const placed = placeMarkers(
        [
            { regionId: 12889, regionX: 1, regionY: 1, z: 0, color: "#FFFF0000" },
            { regionId: 12889, regionX: 1, regionY: 1, z: 0, color: "#FF00FF00" },
        ],
        olm,
    );
    assert.deepEqual(placed.map((m) => m.color), ["#00FF00"]);
});

test("packs switch on and off per sim, and a bad save reads as none", () => {
    let enabled = parseEnabledPacks('{"zulrah":["wiki-zulrah"],"vorkath":"x"}');
    assert.deepEqual(enabled, { zulrah: ["wiki-zulrah"] });
    enabled = togglePack(enabled, "inferno", "wiki-zuk-safespots", true);
    enabled = togglePack(enabled, "zulrah", "wiki-zulrah", false);
    assert.deepEqual(enabled, { zulrah: [], inferno: ["wiki-zuk-safespots"] });
    assert.deepEqual(parseEnabledPacks("[1]"), {});
    assert.deepEqual(parseEnabledPacks(null), {});
});
