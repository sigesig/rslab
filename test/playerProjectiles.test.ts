import { test } from "node:test";
import assert from "node:assert/strict";
import { PROJANIMS, projanimEnd } from "../src/core/projanims.js";
import { AMMO_SPOTS, PLAYER_SPOTS, WEAPON_SPOTS } from "../src/core/playerSpots.js";
import { GAMEVALS } from "../src/generated/gamevals.js";

test("a projanim lands delay + length + step per tile after the attack, like the server's", () => {
    assert.equal(projanimEnd(PROJANIMS.arrow, 5), 41 + 5 + 25);
    assert.equal(projanimEnd(PROJANIMS.magic_spell, 7), 51 - 5 + 70);
    assert.equal(projanimEnd(PROJANIMS.warped_sceptre, 9), 20);
});

test("every player projectile spotanim resolves to a cache id", () => {
    for (const spot of PLAYER_SPOTS) assert.ok(GAMEVALS[spot as keyof typeof GAMEVALS] > 0, spot);
});

test("dragon bolts show the dragon bolt and other bolts the plain one", () => {
    const spot = (ammo: string) => AMMO_SPOTS.find(([pattern]) => pattern.test(ammo))?.[1];
    assert.equal(spot("ruby dragon bolts (e)"), "spotanim.dragon_crossbowbolt_travel");
    assert.equal(spot("diamond bolts (e)"), "spotanim.crossbowbolt_travel");
    assert.equal(spot("dragon arrow"), "spotanim.ii_dragon_arrow_normal_projanim");
    assert.equal(WEAPON_SPOTS["trident of the swamp"], "spotanim.toxic_tots_projectile");
});
