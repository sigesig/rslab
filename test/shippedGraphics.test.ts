import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
const graphics = (file: string) => new Set(readFileSync(file, "utf8").match(/"spotanim\.[a-z0-9_]+"/g) ?? []);

test("every graphic the raid fights draw is in the asset list", () => {
    const shipped = graphics("src/assets.ts");
    const missing = ["src/cox", "src/toa"].flatMap(files).flatMap((file) => [...graphics(file)].filter((g) => !shipped.has(g)).map((g) => `${file} ${g}`));
    assert.deepEqual(missing, []);
});
