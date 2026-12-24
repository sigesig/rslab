import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

interface Card {
    key: string;
    kind: string;
    status: string;
    rooms?: { name: string }[];
}

// Read from the sources: card.ts and guide.ts are plain data, which node can import as they are.
const load = async (path: string) => (existsSync(path) ? await import(pathToFileURL(path).href) : undefined);
const bosses: { card: Card; guide: { part?: string }[] }[] = [];
for (const key of readdirSync("src/bosses")) {
    const card = (await load(join("src/bosses", key, "card.ts")))?.card as Card | undefined;
    if (card?.status === "ready") bosses.push({ card, guide: (await load(join("src/bosses", key, "guide.ts")))?.guide ?? [] });
}

test("every boss that can be fought has a guide", () => {
    assert.ok(bosses.length >= 26);
    assert.deepEqual(bosses.filter(({ guide }) => guide.length === 0).map(({ card }) => card.key), []);
});

test("a raid's guide has a tab for each of its rooms, by the name the sim opens it with", () => {
    for (const { card, guide } of bosses.filter(({ card }) => card.kind === "raid"))
        assert.deepEqual([...new Set(guide.map((step) => step.part))], card.rooms?.map((room) => room.name));
});

test("a guide has parts on all its cards or on none", () => {
    for (const { card, guide } of bosses) assert.equal(new Set(guide.map((step) => step.part !== undefined)).size, 1, card.key);
});
