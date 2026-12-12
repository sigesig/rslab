/*
 * Custom menu swaps, in the rule format of the RuneLite plugin-hub plugin Custom Menu Swaps
 * (github.com/geheur/More-menu-entry-swaps), so existing rules paste in unchanged.
 *
 * Based on Scim.GG's src/types/customMenuSwaps.ts (github.com/scimgg/scimgg), MIT License,
 * Copyright (c) 2026 Scim.GG contributors. The MIT notice is kept in docs/THIRD_PARTY_NOTICES.md.
 */

type FieldMatcher = (value: string) => boolean;

const MATCH_ANYTHING: FieldMatcher = () => true;

/** One field compiled once per rule: the menu is rebuilt on every hover, so matching must stay cheap. */
function compileField(pattern: string): FieldMatcher {
    const firstStar = pattern.indexOf("*");
    if (firstStar === -1) return (value) => value === pattern;
    if (pattern === "*") return MATCH_ANYTHING;
    const lastStar = pattern.lastIndexOf("*");
    if (firstStar === lastStar) {
        if (firstStar === 0) {
            const suffix = pattern.slice(1);
            return (value) => value.endsWith(suffix);
        }
        if (firstStar === pattern.length - 1) {
            const prefix = pattern.slice(0, -1);
            return (value) => value.startsWith(prefix);
        }
    } else if (firstStar === 0 && lastStar === pattern.length - 1 && pattern.indexOf("*", 1) === lastStar) {
        const middle = pattern.slice(1, -1);
        return (value) => value.includes(middle);
    }
    const source = pattern
        .split("*")
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*");
    const regex = new RegExp(`^${source}$`);
    return (value) => regex.test(value);
}

export interface CustomMenuSwap {
    readonly option: FieldMatcher;
    readonly target: FieldMatcher;
    readonly topOption: FieldMatcher;
    readonly topTarget: FieldMatcher;
}

function normalize(value: string | undefined): string {
    return (value ?? "").toLowerCase().trim();
}

/**
 * One rule per line, `option,target[,onlyWhenTopOption[,onlyWhenTopTarget]]`, matched case-insensitively with `*`
 * as the wildcard. A line without a target matches only entries without one, such as "Walk here".
 */
export function parseCustomMenuSwaps(text: string): CustomMenuSwap[] {
    const swaps: CustomMenuSwap[] = [];
    for (const line of text.split("\n")) {
        if (line.trim() === "") continue;
        const fields = line.split(",");
        swaps.push({
            option: compileField(normalize(fields[0])),
            target: compileField(normalize(fields[1])),
            topOption: fields.length > 2 ? compileField(normalize(fields[2])) : MATCH_ANYTHING,
            topTarget: fields.length > 3 ? compileField(normalize(fields[3])) : MATCH_ANYTHING,
        });
    }
    return swaps;
}

export interface SwappableMenuEntry {
    readonly option: string;
    /** The entry's target without its level, e.g. "Vorkath" for "Attack Vorkath (level-732)". */
    readonly target: string;
}

/**
 * Index of the entry a rule promotes to the left click, or -1 when none matches. Later rules outrank earlier ones;
 * among entries matching the same rule the topmost wins. 0 is a real answer: a rule naming the entry already on
 * top still decides the click.
 */
export function findCustomMenuSwapIndex(entries: readonly SwappableMenuEntry[], swaps: readonly CustomMenuSwap[]): number {
    const top = entries[0];
    if (!top || swaps.length === 0) return -1;
    const topOption = normalize(top.option);
    const topTarget = normalize(top.target);
    let bestEntry = -1;
    let bestSwap = -1;
    for (let i = 0; i < entries.length; i++) {
        const option = normalize(entries[i].option);
        const target = normalize(entries[i].target);
        for (let s = swaps.length - 1; s > bestSwap; s--) {
            const swap = swaps[s];
            if (swap.option(option) && swap.target(target) && swap.topOption(topOption) && swap.topTarget(topTarget)) {
                bestEntry = i;
                bestSwap = s;
                break;
            }
        }
    }
    return bestEntry;
}

/** Splits a menu line's text into option and target the way RuneLite sees them: "Attack" + "Vorkath". */
export function menuEntryParts(blocks: readonly { text: string }[]): SwappableMenuEntry {
    const option = (blocks[0]?.text ?? "").trim();
    const target = blocks
        .slice(1)
        .map((block) => block.text)
        .join("")
        .replace(/\s*\((?:level|combat)-\d+\)\s*$/i, "")
        .trim();
    return { option, target };
}
