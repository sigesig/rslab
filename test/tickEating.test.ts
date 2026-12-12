import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { tile } from "../src/core/tile.js";

test("a delayed npc hit is capped at the hitpoints the player had when it was rolled, so eating before it lands saves them (tick eating)", () => {
    const fx = new Fx(new Rng(1));
    const player = new SimPlayer("p", tile(0, 0), 99);
    player.hp = 40;
    fx.hazard(player, 70, 2);
    fx.tick();
    player.hp = 60;
    fx.tick();
    assert.equal(player.hp, 20);

    const late = new SimPlayer("q", tile(0, 0), 99);
    late.hp = 40;
    fx.hazard(late, 70, 1);
    fx.tick();
    assert.equal(late.hp, 0, "without food the capped hit still kills");
});
