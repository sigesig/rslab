import React from "react";
import { Settings } from "osrs-sdk";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { setParam, usePoll } from "../../boss-kit/hooks";
import { SetupChoice } from "../../site/practice/choices";
import type { Carry } from "../../cox/sdk/RaidCarry";
import { HunllefRegion, hunllefLoadouts } from "./HunllefRegion";
import { ATTACKS_PER_STYLE, MODES, Mode, OFF_PRAYER_SWITCH } from "./hunllef";
import { GAUNTLET_CARRY_KEY, PrepRegion } from "./PrepRegion";
import { PrepPanel, SingingBowl } from "./PrepPanels";
import { TornadoRun, hunllefPrayers } from "./drillRuns";

const modeOf = (params: URLSearchParams): Mode => (params.get("mode") === "normal" ? "normal" : "corrupted");

const PROTECT_TEXT = { melee: "Protect from Melee", ranged: "Protect from Missiles", magic: "Protect from Magic" } as const;
const STYLE_TEXT = { ranged: { text: "Ranged", colour: "#00ff00", pray: "Protect from Missiles" }, magic: { text: "Magic", colour: "#00ffff", pray: "Protect from Magic" } } as const;

/** Switches mode and keeps the same kit, in the other mode's gear. */
function switchMode(from: Mode, to: Mode) {
    const prefix = `${MODES[from].name} / `;
    if (Settings.loadout?.startsWith(prefix)) {
        Settings.loadout = `${MODES[to].name} / ${Settings.loadout.slice(prefix.length)}`;
        Settings.persistToStorage();
    }
    setParam("mode", to);
}

const MODE: SetupChoice = {
    param: "mode",
    label: "Mode",
    options: [
        { value: "corrupted", label: "Corrupted" },
        { value: "normal", label: "Normal" },
    ],
    pick: (to) => switchMode(modeOf(new URLSearchParams(window.location.search)), to as Mode),
};

/** A preset kit straight into the Hunllef, or the maze first (a kit made there carries over with &from=prep). */
const PREP: SetupChoice = {
    param: "prep",
    label: "Start with",
    options: [
        { value: "", label: "Preset kit" },
        { value: "1", label: "Prep (the maze)" },
    ],
    pick: (value) => {
        const url = new URL(window.location.href);
        url.searchParams.delete("from");
        if (value) url.searchParams.set("prep", value);
        else url.searchParams.delete("prep");
        window.location.href = url.href;
    },
};

function Panel({ region }: { region: HunllefRegion | PrepRegion }) {
    if (region instanceof PrepRegion) return <PrepPanel region={region} />;
    return <FightPanel region={region} />;
}

function Overlay({ region }: { region: HunllefRegion | PrepRegion }) {
    return region instanceof PrepRegion ? <SingingBowl region={region} /> : null;
}

function FightPanel({ region }: { region: HunllefRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    return (
        <div style={{ fontSize: 13 }}>
            {region.prepped ? <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Fighting with the kit you made. Restart keeps it.</p> : null}
            {controller && controller.killSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>{fight?.dead ? "Kill" : "Time"} {formatSeconds(controller.killSeconds)}</p>
            ) : null}
        </div>
    );
}

function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

/** Its hitpoints and stage, the style it attacks with (what to pray), and what its own prayer blocks. */
function live(region: HunllefRegion | PrepRegion): LiveInfo | null {
    if (region instanceof PrepRegion) return null;
    const fight = region.controller?.fight;
    const rules = MODES[region.mode];
    if (!fight) return null;
    const style = STYLE_TEXT[fight.style];
    const left = ATTACKS_PER_STYLE - fight.attacksInStyle;
    return {
        title: fight.dead ? "Dead" : `Stage ${fight.stage}: ${style.text}`,
        colour: style.colour,
        hp: { now: fight.boss.hp, max: rules.hitpoints },
        pray: fight.dead ? undefined : fight.style,
        next: fight.dead ? undefined : `${left} left, then ${fight.style === "ranged" ? "magic" : "ranged"}`,
        alert: fight.dead ? undefined : `It prays ${PROTECT_TEXT[fight.protect]}: ${OFF_PRAYER_SWITCH - fight.offPrayer} more hits in another style`,
    };
}

const LOADOUTS = { corrupted: hunllefLoadouts("corrupted"), normal: hunllefLoadouts("normal") };

/** The kit a prep run left for the boss page, if this page came from one. */
function prepped(params: URLSearchParams): Carry | null {
    if (params.get("from") !== "prep") return null;
    const saved = sessionStorage.getItem(GAUNTLET_CARRY_KEY);
    return saved ? (JSON.parse(saved) as Carry) : null;
}

export default bossSim<HunllefRegion | PrepRegion>({
    create: (loadouts, params) => {
        const mode = modeOf(params);
        if (params.has("prep")) return new PrepRegion(mode);
        const carry = prepped(params);
        if (carry) return new HunllefRegion([], mode, carry);
        return new HunllefRegion(loadouts ?? [...LOADOUTS[mode], ...LOADOUTS[mode === "corrupted" ? "normal" : "corrupted"]], mode);
    },
    loadouts: [...LOADOUTS.corrupted, ...LOADOUTS.normal],
    Panel,
    Overlay,
    live,
    kills: (region) => region instanceof HunllefRegion && region.controller?.fight.dead ? 1 : 0,
    setup: [MODE, PREP],
    drills: {
        prayers: (region) => hunllefPrayers((region as HunllefRegion).controller!.fight),
        tornadoes: (region) => new TornadoRun((region as HunllefRegion).controller!.fight),
    },
});
