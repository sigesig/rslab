import React, { useState, useSyncExternalStore } from "react";
import { Trainer } from "osrs-sdk";
import { gv } from "../assets";
import type { Gameval } from "../generated/gamevals";
import { BUNDLE_NAMES, SUPPLIES, SupplyStack, maxDoses } from "../toa/supplies";
import { report, suppliesOf, supplyStore } from "../toa/sdk/ToaSupplyItems";

const ICON_SIZE = { width: 36, height: 32 };
const iconOf = (kind: SupplyStack["kind"], doses: number) => `item-icons/${gv(SUPPLIES[kind].objs[doses - 1] as Gameval)}.png`;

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

/** The supplies bag's 28 slots over the game view: click a slot to withdraw it. */
export function SupplyBagPanel() {
    useSyncExternalStore(supplyStore.subscribe, supplyStore.snapshot, supplyStore.snapshot);
    const player = Trainer.player;
    if (!supplyStore.open || !player) return null;
    const bag = suppliesOf(player).bag;
    if (!bag.held) return null;
    return (
        <div style={{ ...panel, right: 250, bottom: 60, width: 4 * 40 + 12 }}>
            <div style={{ textAlign: "center", marginBottom: 4 }}>Supplies</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 40px)", gap: 2 }}>
                {bag.slots.map((held, slot) => (
                    <div
                        key={slot}
                        title={held ? `Withdraw ${SUPPLIES[held.kind].name}` : undefined}
                        style={{ width: 40, height: 34, cursor: held ? "pointer" : "default", background: "#2e271e" }}
                        onClick={() => held && report(bag.withdraw(slot))}
                        onContextMenu={(e) => {
                            e.preventDefault();
                            if (held) report(bag.drop(slot));
                        }}
                    >
                        {held ? <img src={iconOf(held.kind, held.doses)} style={ICON_SIZE} alt={SUPPLIES[held.kind].name} /> : null}
                    </div>
                ))}
            </div>
            <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                <button type="button" style={{ padding: 4, fontSize: 12 }} onClick={() => report(bag.withdrawAll())}>
                    Withdraw-All
                </button>
                <button type="button" style={{ padding: 4, fontSize: 12 }} onClick={() => report(bag.resupply())}>
                    Resupply
                </button>
            </div>
            <div style={{ color: "#9f9f9f", fontSize: 11, marginTop: 2 }}>Click: withdraw. Right-click: drop.</div>
        </div>
    );
}

/** The helpful spirit's offer in the Nexus: pick one of three bundles, once. */
export function SpiritOffer({ bundles }: { bundles: SupplyStack[][] }) {
    useSyncExternalStore(supplyStore.subscribe, supplyStore.snapshot, supplyStore.snapshot);
    const [doneBy, setDoneBy] = useState<object | null>(null);
    const player = Trainer.player;
    if (!player || doneBy === player) return null;
    const take = (bundle: SupplyStack[]) => {
        const result = suppliesOf(player).bag.claim(bundle);
        report(result);
        if (result === "ok") setDoneBy(player);
    };
    return (
        <div style={{ ...panel, left: "50%", top: 80, transform: "translateX(-60%)", width: 460 }}>
            <div style={{ textAlign: "center", marginBottom: 6 }}>A helpful spirit has arrived with some supplies.</div>
            <div style={{ display: "flex", gap: 6 }}>
                {bundles.map((bundle, i) => (
                    <div key={i} style={{ flex: 1, background: "#2e271e", padding: 4 }}>
                        <div style={{ textAlign: "center" }}>{BUNDLE_NAMES[i]}</div>
                        {bundle.map((stack) => (
                            <div key={stack.kind} style={{ display: "flex", alignItems: "center", color: "#ffffff", fontSize: 12 }}>
                                <img src={iconOf(stack.kind, maxDoses(stack.kind))} style={ICON_SIZE} alt="" />
                                {stack.count} x {SUPPLIES[stack.kind].name}
                            </div>
                        ))}
                        <button type="button" style={{ padding: 4, fontSize: 13 }} onClick={() => take(bundle)}>
                            Take
                        </button>
                    </div>
                ))}
            </div>
            <button type="button" style={{ padding: 4, fontSize: 12, marginTop: 4 }} onClick={() => setDoneBy(player)}>
                Leave them
            </button>
        </div>
    );
}
