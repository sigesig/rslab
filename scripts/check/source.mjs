// What reading the source finds. Game code that waits on the wall clock instead of on ticks: such a wait ignores pauses,
// slow motion and hitches, so it drifts away from the fight. And graphics a fight names that no assets.ts lists: they
// aren't shipped, so they can't be drawn, whether or not the check's own player gets to see them.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const GAME_CODE = ["src/bosses", "src/boss-kit", "src/cox/sdk", "src/toa/sdk"];
const WALL_CLOCK = /\b(setTimeout|setInterval|Date\.now|performance\.now)\s*\(/;

export function sourceProblems(root) {
    const problems = [];
    const ids = Object.fromEntries([...readFileSync(join(root, "src/generated/gamevals.ts"), "utf8").matchAll(/"(spotanim\.\w+)": (\d+)/g)].map((match) => [match[1], match[2]]));
    const manifest = join(root, "dist/osrs-assets/manifest.json");
    const shipped = existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")).spotAnims : null;
    const missing = new Map();
    const graphics = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name !== "generated") graphics(path);
            } else if (/\.tsx?$/.test(entry.name)) {
                for (const [, name] of readFileSync(path, "utf8").matchAll(/["'`](spotanim\.\w+)["'`]/g)) if (!(ids[name] in shipped)) missing.set(name, path.slice(root.length + 1).replace(/\\/g, "/"));
            }
        }
    };
    if (shipped) graphics(join(root, "src"));
    for (const [name, path] of missing) problems.push({ check: "assets", what: `${name} is named in ${path} but isn't in the asset bundle`, detail: `id ${ids[name] ?? "unknown"}`, count: 1 });
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) walk(path);
            else if (/\.ts$/.test(entry.name)) {
                readFileSync(path, "utf8").split("\n").forEach((line, i, lines) => {
                    const call = line.replace(/\/\/.*|^\s*\*.*/, "").match(WALL_CLOCK);
                    // A pause before the page itself moves on (from one phase's page to the next) is no game time.
                    const leaving = lines.slice(i, i + 8).some((next) => /\blocation\.(href|search)\s*=/.test(next));
                    if (call && !leaving) problems.push({ check: "ticks", what: `${path.slice(root.length + 1).replace(/\\/g, "/")} waits on real time (${call[1]}), not on game ticks`, detail: `line ${i + 1}`, count: 1 });
                });
            }
        }
    };
    for (const dir of GAME_CODE) walk(join(root, dir));
    return problems;
}
