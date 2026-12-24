import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

test("everything usable that draws nothing itself has a box to click", () => {
    const missing = files("src").flatMap((file) => {
        const text = readFileSync(file, "utf8");
        return [...text.matchAll(/new (\w+)\((?:(?!new \w+\()[^])*?model: \(\) => null,\n(.*)/g)]
            .filter(([, kind, next]) => kind === "UseMob" && !/click(Height|Box)/.test(next))
            .map((m) => `${file}:${text.slice(0, m.index).split("\n").length}`);
    });
    assert.deepEqual(missing, []);
});
