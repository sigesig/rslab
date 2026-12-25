// What the check opens: every ready sim's own start, every room and wave its card lists, and the later phases a fight
// takes too long to reach by itself. A new boss is picked up from its card; add its later phases below.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const PHASES = {
    araxxor: ["special=ball", "phase=enrage"],
    cerberus: ["phase=souls", "phase=lava"],
    cox: ["raid=5"],
    doom: ["delve=3", "delve=8"],
    duke: ["phase=prep", "phase=fight", "phase=enrage"],
    fightcaves: ["wave=healers"],
    "grotesque-guardians": ["phase=dawn", "phase=dusk", "phase=lightning", "phase=enraged"],
    hueycoatl: ["phase=head", "phase=tail", "phase=final"],
    hunllef: ["mode=corrupted", "prep=1"],
    hydra: ["phase=2", "phase=3", "phase=4"],
    leviathan: ["phase=enrage"],
    muspah: ["phase=shield"],
    toa: ["toa=5"],
    vardorvis: ["phase=enrage"],
    vorkath: ["phase=acid", "phase=spawn"],
    whisperer: ["phase=fight", "phase=enrage"],
    yama: ["phase=judge1", "phase=p2", "phase=p3"],
    zulrah: ["rotation=2", "rotation=3", "rotation=4"],
};

/** Puzzles and preparations: rooms without a fight, or whose fight needs more than standing there and hitting. */
const QUIET = ["barrows:tunnels", "cox:iceDemon", "cox:tightrope", "cox:thieving", "cox:crabs", "cox:raid=5", "duke", "duke:phase=prep", "hunllef:prep=1", "toa:apmeken", "toa:scabaras", "toa:crondis", "toa:het", "toa:toa=5", "yama:phase=judge1"];

/** Every scene to check as { sim, name, query, quiet }; [wanted] keeps those of a sim ("toa") or one scene ("toa:akkha"). */
export async function scenarios(root, wanted = [], seed = 1) {
    const bosses = join(root, "src", "bosses");
    const all = [];
    for (const sim of readdirSync(bosses).sort()) {
        if (!existsSync(join(bosses, sim, "sim.tsx"))) continue;
        const { card } = await import(pathToFileURL(join(bosses, sim, "card.ts")).href);
        if (card.status !== "ready") continue;
        const queries = [...new Set([...(card.rooms?.map((room) => room.query) ?? [""]), ...(PHASES[sim] ?? [])])];
        for (const query of queries) {
            const name = query ? `${sim}:${query.replace(/^[^=]+=/, (key) => (/^(room|at)=$/.test(key) ? "" : key))}` : sim;
            all.push({ sim, name, query: `sim=${sim}&seed=${seed}${query ? `&${query}` : ""}`, quiet: QUIET.includes(name) });
        }
    }
    if (!wanted.length) return all;
    const unknown = wanted.filter((want) => !all.some(({ sim, name }) => want === sim || want === name));
    if (unknown.length) throw new Error(`No sim or scene called ${unknown.join(", ")}. Scenes: ${all.map(({ name }) => name).join(" ")}`);
    return all.filter(({ sim, name }) => wanted.includes(sim) || wanted.includes(name));
}
