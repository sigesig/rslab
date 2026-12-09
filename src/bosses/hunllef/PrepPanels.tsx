import React from "react";
import { Trainer } from "osrs-sdk";
import { RuneScapeButton } from "osrs-sdk-react";
import { chat } from "../../app/chat";
import { gv } from "../../assets";
import { setParam, usePoll } from "../../boss-kit/hooks";
import { MODES, Mode } from "./hunllef";
import { OBJS, PREP_TICKS, PrepItem, TIMER_FLASH_SECONDS, canMake, recipes, sing } from "./prep";
import { bagOf, holds, prepName } from "./PrepItems";
import type { PrepRegion } from "./PrepRegion";

const panel: React.CSSProperties = {
    position: "absolute",
    background: "#3e3529",
    border: "2px solid #6b5b3e",
    boxShadow: "0 0 0 1px black",
    padding: 6,
    color: "#ff981f",
    textShadow: "1px 1px 0 black",
    fontSize: 14,
    pointerEvents: "auto",
};

const ICON = { width: 36, height: 32 };
const iconOf = (item: PrepItem, mode: Mode) => `item-icons/${gv(OBJS[mode][item])}.png`;

const clock = (ticks: number) => {
    const s = Math.max(0, Math.ceil(ticks * 0.6));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** The last ten seconds flash red, 200 ms on and 200 ms off (clientscript gauntlet_timer). */
const flashing = (ticks: number) => ticks * 0.6 <= TIMER_FLASH_SECONDS && Math.floor(Date.now() / 200) % 2 === 0;

const SHOWN: readonly PrepItem[] = ["crystal_shard", "ore", "bark", "fibre", "generic_component", "herb", "raw_food", "food"];

/** The fight with a preset kit: no prep, and no kit left over from an earlier prep. */
function skipPrep() {
    const url = new URL(window.location.href);
    url.searchParams.delete("prep");
    url.searchParams.delete("from");
    window.location.href = url.href;
}

/** Sidebar during prep: time left, rooms lit, what the pack holds for the bowl. */
export function PrepPanel({ region }: { region: PrepRegion }) {
    usePoll(300);
    const controller = region.controller;
    if (!controller) return null;
    const mode = region.mode;
    const other: Mode = mode === "corrupted" ? "normal" : "corrupted";
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ff981f", margin: "2px 0" }}>Preparation</p>
            <p style={{ color: flashing(controller.ticksLeft) ? "#fc0000" : "#fcfce7", margin: "2px 0", fontSize: 18 }}>
                Time Left: {clock(controller.ticksLeft)} / {clock(PREP_TICKS[mode])}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>Rooms lit: {controller.litRooms} of 47</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 40px)", gap: 2, margin: "4px 0" }}>
                {SHOWN.map((item) => (
                    <div key={item} title={prepName(item, mode)} style={{ position: "relative", width: 40, height: 34 }}>
                        <img src={iconOf(item, mode)} style={ICON} alt={prepName(item, mode)} />
                        <span style={{ position: "absolute", left: 0, top: 0, color: "#ffff00", fontSize: 11 }}>{controller.count(item)}</span>
                    </div>
                ))}
            </div>
            <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Walk through the barrier by the boss room, or wait for the timer, to fight the Hunllef with what you made.</p>
            <RuneScapeButton type="button" onClick={() => setParam("mode", other)}>
                {MODES[other].name}
            </RuneScapeButton>
            <RuneScapeButton type="button" onClick={skipPrep}>
                Skip to the Hunllef
            </RuneScapeButton>
        </div>
    );
}

/** The prep overlay: a station's yes/no question, or the singing bowl. */
export function SingingBowl({ region }: { region: PrepRegion }) {
    usePoll(200);
    const confirm = region.controller?.confirm;
    if (confirm) return <Confirm region={region} />;
    return <Bowl region={region} />;
}

function Confirm({ region }: { region: PrepRegion }) {
    const controller = region.controller;
    const confirm = controller?.confirm;
    if (!controller || !confirm) return null;
    const option = (text: string, run: () => void) => (
        <div style={{ color: "#ffffff", cursor: "pointer", padding: "2px 0" }} onClick={run}>
            {text}
        </div>
    );
    return (
        <div style={{ ...panel, left: "50%", bottom: 40, transform: "translateX(-60%)", width: 420, textAlign: "center" }}>
            <div style={{ color: "#ff0000", marginBottom: 4 }}>{confirm.title}</div>
            {option(confirm.yes, () => {
                controller.confirm = null;
                confirm.run();
            })}
            {option("Stay.", () => (controller.confirm = null))}
        </div>
    );
}

/** The singing bowl: every recipe the run allows right now, greyed out when the pack lacks something. */
function Bowl({ region }: { region: PrepRegion }) {
    const controller = region.controller;
    const player = Trainer.player;
    if (!controller?.singing || !player) return null;
    const mode = region.mode;
    const bag = bagOf(player, mode);
    const list = recipes((item) => holds(player, item, mode));
    const make = (recipe: (typeof list)[number]) => {
        const failed = sing(bagOf(player, mode), recipe);
        chat.push(failed ?? `You sing the crystals into ${prepName(recipe.product, mode)}.`);
    };
    return (
        <div style={{ ...panel, left: "50%", top: 40, transform: "translateX(-60%)", width: 470, maxHeight: "70%", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span>Singing Bowl</span>
                <span style={{ cursor: "pointer", color: "#ffffff" }} onClick={() => (controller.singing = false)}>
                    Close
                </span>
            </div>
            {list.map((recipe) => {
                const ready = canMake(bag, recipe);
                return (
                    <div
                        key={recipe.product}
                        onClick={() => ready && make(recipe)}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            padding: 2,
                            background: "#2e271e",
                            marginBottom: 2,
                            cursor: ready ? "pointer" : "default",
                            opacity: ready ? 1 : 0.55,
                        }}
                    >
                        <img src={iconOf(recipe.product, mode)} style={ICON} alt="" />
                        <div style={{ flex: 1 }}>
                            <div style={{ color: ready ? "#ffff00" : "#9f9f9f" }}>{prepName(recipe.product, mode)}</div>
                            <div style={{ fontSize: 12 }}>
                                {recipe.materials.map(([item, n], i) => (
                                    <span key={item} style={{ color: bag.count(item) >= n ? "#00ff00" : "#ff0000" }}>
                                        {i > 0 ? ", " : ""}
                                        {n} {prepName(item, mode)}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
