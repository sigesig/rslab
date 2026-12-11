import { test } from "node:test";
import assert from "node:assert/strict";
import { SPEC_ENERGY } from "../src/core/specials.js";
import { SPEC_SPOTS, SPEC_SPOT_NAMES, purgeSpots } from "../src/core/specSpots.js";
import { GAMEVALS } from "../src/generated/gamevals.js";

test("every weapon with a special attack shows a graphic", () => {
    for (const name of Object.keys(SPEC_ENERGY)) {
        const spots = name === "purging staff" ? purgeSpots(99) : SPEC_SPOTS[name];
        assert.ok(spots?.player || spots?.target || spots?.projectile, name);
    }
});

test("every special attack spotanim resolves to a cache id", () => {
    for (const spot of SPEC_SPOT_NAMES) assert.ok(GAMEVALS[spot as keyof typeof GAMEVALS] > 0, spot);
});

test("Purge shows the demonbane spell the Magic level casts", () => {
    assert.equal(purgeSpots(82).target, "spotanim.dark_demonbane_hit_spotanim");
    assert.equal(purgeSpots(81).target, "spotanim.superior_demonbane_hit_spotanim");
    assert.equal(purgeSpots(61).target, "spotanim.inferior_demonbane_hit_spotanim");
});
