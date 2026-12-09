import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { Trainer } from "osrs-sdk";
import { iconOf } from "./gearCatalog";
import { pouchOf, pouchView } from "./runePouch";

/** How the game writes an item count: as is under 100K, then K (white), then M (green). */
function quantity(count: number): { text: string; colour: string } {
    if (count < 100_000) return { text: String(count), colour: "#ffff00" };
    if (count < 10_000_000) return { text: `${Math.floor(count / 1000)}K`, colour: "#ffffff" };
    return { text: `${Math.floor(count / 1_000_000)}M`, colour: "#00ff80" };
}

const KIND_WORDS = ["no", "one", "two", "three", "four"];

/** "Death, Wrath and Soul runes". */
function runeList(names: string[]) {
    const short = names.map((name) => name.replace(/ rune$/i, ""));
    const joined = short.length > 1 ? `${short.slice(0, -1).join(", ")} and ${short[short.length - 1]}` : short[0];
    return `${joined} rune${short.length > 1 ? "s" : ""}`;
}

/**
 * The open rune pouch (its Open option), over the game view like the game's own pouch window: a slot per
 * kind of rune it holds, with the count. Closes with Escape, its X, a click elsewhere, or a reset.
 */
export function RunePouchPanel() {
    const open = useSyncExternalStore(pouchView.subscribe, pouchView.snapshot, pouchView.snapshot);
    const panel = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => event.key === "Escape" && pouchView.close();
        const onDown = (event: MouseEvent) => {
            if (!panel.current?.contains(event.target as Node)) pouchView.close();
        };
        const gone = setInterval(() => {
            const player = Trainer.player;
            if (!player || pouchOf(player) !== open.pouch) pouchView.close();
        }, 250);
        window.addEventListener("keydown", onKey);
        window.addEventListener("mousedown", onDown, true);
        return () => {
            clearInterval(gone);
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("mousedown", onDown, true);
        };
    }, [open?.pouch]);
    if (!open) return null;
    const { pouch } = open;
    const loose = [
        ...new Set(
            (Trainer.player?.inventory ?? [])
                .map((item) => (item ? String(item.itemName) : ""))
                .filter((name) => / rune$/i.test(name)),
        ),
    ];
    return (
        <div ref={panel} className="pouch steel" role="dialog" aria-label={pouch.name}>
            <div className="pouch-title">{pouch.name}</div>
            <button type="button" className="pouch-close" aria-label="Close" onClick={() => pouchView.close()}>
                ✕
            </button>
            <div className="pouch-slots">
                {Array.from({ length: pouch.capacity }, (_, i) => {
                    const slot = pouch.runes[i];
                    if (!slot) return <div key={i} className="pouch-slot" title="Empty" />;
                    const { text, colour } = quantity(slot.count);
                    return (
                        <div key={i} className="pouch-slot" title={`${slot.name} x ${slot.count.toLocaleString("en-GB")}`}>
                            <img src={iconOf(slot.id)} alt={slot.name} />
                            <span className="pouch-count" style={{ color: colour }}>
                                {text}
                            </span>
                        </div>
                    );
                })}
            </div>
            {pouch.runes.length === 0 ? <p className="pouch-note">The pouch is empty.</p> : null}
            {loose.length > 0 ? (
                <p className="pouch-note">
                    {runeList(loose)} {loose.length > 1 ? "ride" : "rides"} loose in the inventory: a {pouch.name.toLowerCase()} holds{" "}
                    {KIND_WORDS[pouch.capacity] ?? pouch.capacity} kinds.
                </p>
            ) : null}
        </div>
    );
}
