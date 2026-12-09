import { test } from "node:test";
import assert from "node:assert/strict";
import { invincibleOf, seedOf, shareLink, speedOf, withParam } from "../src/site/practice/url.js";

const params = (query: string) => new URLSearchParams(query);

test("speed only takes the offered values and defaults to full speed", () => {
    assert.equal(speedOf(params("speed=0.5")), 0.5);
    assert.equal(speedOf(params("speed=0.25")), 0.25);
    assert.equal(speedOf(params("speed=0.3")), 1);
    assert.equal(speedOf(params("speed=abc")), 1);
    assert.equal(speedOf(params("")), 1);
});

test("invincibility needs invincible=1", () => {
    assert.equal(invincibleOf(params("invincible=1")), true);
    assert.equal(invincibleOf(params("invincible=0")), false);
    assert.equal(invincibleOf(params("")), false);
});

test("seeds are whole unsigned 32-bit numbers", () => {
    assert.equal(seedOf(params("seed=42")), 42);
    assert.equal(seedOf(params("seed=0")), 0);
    assert.equal(seedOf(params("seed=4294967296")), 0);
    assert.equal(seedOf(params("seed=-1")), null);
    assert.equal(seedOf(params("seed=1.5")), null);
    assert.equal(seedOf(params("seed=")), null);
    assert.equal(seedOf(params("")), null);
});

test("a share link keeps every option, adds the live seed and drops browser-only keys", () => {
    const link = shareLink("https://site.test/play.html?sim=duke&mode=awakened&phase=enrage&gear=max&speed=0.5&from=prep#x", 1234);
    const url = new URL(link);
    assert.equal(url.searchParams.get("sim"), "duke");
    assert.equal(url.searchParams.get("mode"), "awakened");
    assert.equal(url.searchParams.get("phase"), "enrage");
    assert.equal(url.searchParams.get("gear"), "max");
    assert.equal(url.searchParams.get("speed"), "0.5");
    assert.equal(url.searchParams.get("seed"), "1234");
    assert.equal(url.searchParams.has("from"), false);
    assert.equal(url.hash, "");
});

test("a share link replaces an older seed and leaves seedless fights alone", () => {
    assert.equal(new URL(shareLink("https://site.test/play.html?sim=cox&seed=1", 99)).searchParams.get("seed"), "99");
    assert.equal(new URL(shareLink("https://site.test/play.html?sim=x", null)).searchParams.has("seed"), false);
});

test("withParam sets and clears one key", () => {
    assert.equal(new URL(withParam("https://site.test/p?a=1", "b", "2")).search, "?a=1&b=2");
    assert.equal(new URL(withParam("https://site.test/p?a=1&b=2", "a", null)).search, "?b=2");
});
