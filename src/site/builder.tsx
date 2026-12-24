import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Boost, DpsOptions, DpsTarget, GearSlot, MeleeType, Prayer, Stance, dps, styleOf, totals } from "../core/dps";
import { INVENTORY_SIZE, Kit, WORN_SLOTS, emptyKit, encodeKit, stow, swapSlots, wear } from "../core/kit";
import type { GearItem } from "../generated/gear-items";
import { CATALOG, cardOf, playUrl } from "./catalog";
import type { BossCard } from "./card";
import { GEAR_TIERS, GearSetup } from "./gear";
import { gearOf, iconOf } from "./gearCatalog";
import { installHoverTips } from "./hoverTip";
import { ITEM_BY_ID, deleteKit, isTwoHanded, kitFromAddress, kitOf, saveKit, savedKits, slotOf, wornItems } from "./kits";

const targetFiles = import.meta.webpackContext("../bosses", { recursive: true, regExp: /^\.\/[^/]+\/targets\.ts$/ });

/** What src/bosses/<key>/targets.ts gives the DPS readout to measure against; none when the boss has no file. */
function targetsOf(key: string): DpsTarget[] {
    const path = `./${key}/targets.ts`;
    return targetFiles.keys().includes(path) ? targetFiles<{ TARGETS: DpsTarget[] }>(path).TARGETS : [];
}

const BOSSES = CATALOG.filter((card) => card.status === "ready");

/** The equipment tab's layout: three columns, empty cells are null. */
const WORN_LAYOUT: (GearSlot | null)[] = [null, "head", null, "cape", "neck", "ammo", "weapon", "body", "shield", null, "legs", null, "hands", "feet", "ring"];

const SILHOUETTES: Record<GearSlot, string> = {
    head: "head",
    cape: "cape",
    neck: "neck",
    ammo: "ammunition",
    weapon: "weapon",
    body: "torso",
    shield: "shield",
    legs: "legs",
    hands: "hands",
    feet: "feet",
    ring: "ring",
};

const SLOT_NAMES: Record<GearSlot, string> = {
    head: "Head",
    cape: "Cape",
    neck: "Neck",
    ammo: "Ammo",
    weapon: "Weapon",
    body: "Body",
    shield: "Shield",
    legs: "Legs",
    hands: "Hands",
    feet: "Feet",
    ring: "Ring",
};

type Filter = "all" | GearSlot | "supplies";

const ITEMS = [...ITEM_BY_ID.values()].sort((a, b) => a.name.localeCompare(b.name));

const STANCE_NAMES: Record<Stance, string> = {
    accurate: "Accurate",
    aggressive: "Aggressive",
    controlled: "Controlled",
    defensive: "Defensive",
    rapid: "Rapid",
    longrange: "Longrange",
    autocast: "Autocast",
};

const PRAYER_ICONS = {
    melee: { low: "chivalry", best: "piety" },
    ranged: { low: "eagle_eye", best: "rigour" },
    magic: { low: "mystic_might", best: "augury" },
} as const;

const BOOSTS: { boost: Boost; label: string }[] = [
    { boost: "none", label: "No boost" },
    { boost: "potion", label: "Super potions" },
    { boost: "heart", label: "Imbued heart (Magic)" },
    { boost: "overload", label: "Overload (Chambers of Xeric)" },
    { boost: "salts", label: "Smelling salts (Tombs of Amascut)" },
];

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const sprite = (name: string) => `site-sprites/${name}.png`;

/** The kit a page opens with: the address's built kit, else its &gear= setup, else the boss's first mid setup. */
function initialKit(boss: BossCard, params: URLSearchParams): Kit {
    const built = kitFromAddress(params);
    if (built) return built;
    const setups = gearOf(boss.key);
    const setup = setups.find((s) => s.key === params.get("gear")) ?? setups.find((s) => s.tier === "mid") ?? setups[0];
    return setup ? { ...kitOf(setup), name: autoName(setup) } : emptyKit();
}

const autoName = (setup: GearSetup) => `My ${setup.name.toLowerCase()} setup`;

function Builder() {
    const params = useMemo(() => new URLSearchParams(window.location.search), []);
    const [boss, setBoss] = useState<BossCard>(() => cardOf(params.get("boss")) ?? BOSSES[0]);
    const [kit, setKit] = useState<Kit>(() => initialKit(boss, params));
    const [saved, setSaved] = useState<Kit[]>(savedKits);
    const [filter, setFilter] = useState<Filter>("all");
    const [query, setQuery] = useState("");
    const [cell, setCell] = useState<number | null>(null);
    const [dragFrom, setDragFrom] = useState<number | null>(null);
    const [copied, setCopied] = useState(false);
    const targets = useMemo(() => targetsOf(boss.key), [boss]);
    const [targetIndex, setTargetIndex] = useState(0);
    const target = targets[Math.min(targetIndex, targets.length - 1)];
    const [options, setOptions] = useState<DpsOptions>({ prayer: "best", boost: "potion", onTask: false, defenceDrain: 0 });
    const [hovered, setHovered] = useState<number | null>(null);

    const worn = useMemo(() => wornItems(kit), [kit]);
    const result = useMemo(() => (target ? dps(worn, target, options) : undefined), [worn, target, options]);
    const isSaved = saved.some((k) => k.name === kit.name);
    const savedSame = saved.find((k) => k.name === kit.name);
    const unsaved = !savedSame || encodeKit(savedSame) !== encodeKit(kit);

    useEffect(() => {
        const next = new URLSearchParams({ boss: boss.key, kit: encodeKit(kit) });
        window.history.replaceState(null, "", `builder.html?${next}`);
    }, [boss, kit]);

    useEffect(() => {
        setTargetIndex(0);
    }, [boss]);

    const twoHanded = (id: number) => isTwoHanded(id);
    const firstFree = (k: Kit) => k.inventory.findIndex((id) => id === null);

    const wearItem = (item: GearItem) => {
        const slot = slotOf(item);
        if (slot) setKit((k) => wear(k, slot, item.id, twoHanded));
    };
    const full = cell === null && firstFree(kit) < 0;
    const toInventory = (item: GearItem) => {
        setKit((k) => {
            const at = cell ?? firstFree(k);
            return at < 0 ? k : stow(k, at, item.id);
        });
        setCell(null);
    };
    const pick = (item: GearItem) => {
        if (cell !== null || !slotOf(item)) toInventory(item);
        else wearItem(item);
    };

    /** Clicking a worn item takes it off into the inventory, as in the game. */
    const unwear = (slot: GearSlot) => {
        setKit((k) => {
            const id = k.worn[slot];
            if (id === undefined) return k;
            const off = wear(k, slot, null, twoHanded);
            const at = firstFree(off);
            return at < 0 ? off : stow(off, at, id);
        });
    };

    /** Clicking a wearable inventory item puts it on, and what was worn there goes into its place. */
    const clickCell = (index: number) => {
        const id = kit.inventory[index];
        const item = id === null ? undefined : ITEM_BY_ID.get(id);
        const slot = item && slotOf(item);
        if (!item || !slot) {
            setCell(cell === index ? null : index);
            return;
        }
        setKit((k) => {
            const was = k.worn[slot];
            const on = wear(stow(k, index, null), slot, item.id, twoHanded);
            const back = [was, ...(slot === "weapon" && twoHanded(item.id) && k.worn.shield !== undefined ? [k.worn.shield] : [])];
            let out = on;
            for (const off of back) {
                if (off === undefined) continue;
                const at = out.inventory[index] === null ? index : firstFree(out);
                if (at >= 0) out = stow(out, at, off);
            }
            return out;
        });
        setCell(null);
    };

    const startFrom = (value: string) => {
        if (value === "empty") setKit(emptyKit(kit.name));
        else if (value.startsWith("kit:")) {
            const found = saved.find((k) => `kit:${k.name}` === value);
            if (found) setKit(found);
        } else {
            const setup = gearOf(boss.key).find((s) => s.key === value);
            const named = gearOf(boss.key).some((s) => autoName(s) === kit.name) && !isSaved;
            if (setup) setKit({ ...kitOf(setup), name: named ? autoName(setup) : kit.name });
        }
        setCell(null);
    };

    const copyLink = async () => {
        const url = new URL(fightUrl(boss, kit), window.location.href).href;
        try {
            await navigator.clipboard.writeText(url);
        } catch {
            window.prompt("Copy this link", url);
        }
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
    };

    /** What wearing the hovered item instead would do to the DPS, as "+0.42" (nothing for items already worn or not wearable). */
    const delta = useMemo(() => {
        const item = hovered === null ? undefined : ITEM_BY_ID.get(hovered);
        const slot = item && slotOf(item);
        if (!item || !slot || !target || !result || kit.worn[slot] === item.id) return null;
        const next = dps(wornItems(wear(kit, slot, item.id, twoHanded)), target, options).dps;
        if (next === 0) return "none" as const;
        return Math.abs(next - result.dps) < 0.005 ? null : next - result.dps;
    }, [hovered, kit, target, options, result]);

    const shown = ITEMS.filter((item) => {
        const slot = slotOf(item);
        if (filter === "supplies" ? slot !== undefined : filter !== "all" && slot !== filter) return false;
        return !query || item.name.toLowerCase().includes(query.trim().toLowerCase());
    });

    return (
        <>
            <header className="masthead">
                <div className="brand">
                    <a className="brand-lab" href="index.html">
                        RS Lab
                    </a>
                    <span className="brand-sub">Loadout builder</span>
                    <span className="brand-tag">Wear anything, see the DPS, then fight in it.</span>
                </div>
                <a className="back" href={`index.html#${boss.key}`}>
                    ◂ All bosses
                </a>
            </header>
            <main className="window steel">
                <div className="window-title">Loadout Builder</div>
                <div className="bar well">
                    <label className="field">
                        <span>Boss</span>
                        <select value={boss.key} onChange={(event) => setBoss(cardOf(event.currentTarget.value) ?? boss)}>
                            {BOSSES.map((card) => (
                                <option key={card.key} value={card.key}>
                                    {card.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="field">
                        <span>Start from</span>
                        <select value="" onChange={(event) => startFrom(event.currentTarget.value)}>
                            <option value="" disabled>
                                Choose...
                            </option>
                            <PresetOptions setups={gearOf(boss.key)} />
                            {saved.length ? (
                                <optgroup label="My setups">
                                    {saved.map((k) => (
                                        <option key={k.name} value={`kit:${k.name}`}>
                                            {k.name}
                                        </option>
                                    ))}
                                </optgroup>
                            ) : null}
                            <option value="empty">Nothing (empty)</option>
                        </select>
                    </label>
                    <label className="field field-name">
                        <span>Name</span>
                        <input value={kit.name} maxLength={40} onChange={(event) => setKit({ ...kit, name: event.currentTarget.value.replace(/~/g, "-") })} />
                    </label>
                    <button type="button" className="small-button" disabled={!kit.name.trim() || !unsaved} onClick={() => setSaved(saveKit({ ...kit, name: kit.name.trim() }))}>
                        {isSaved && !unsaved ? "Saved" : "Save"}
                    </button>
                    {isSaved ? (
                        <button type="button" className="small-button" onClick={() => setSaved(deleteKit(kit.name))}>
                            Delete
                        </button>
                    ) : null}
                    <button type="button" className="small-button" onClick={copyLink}>
                        {copied ? "Copied" : "Copy link"}
                    </button>
                    <a className="stone-button fight" href={fightUrl(boss, kit)}>
                        Fight {boss.name} ▸
                    </a>
                </div>
                <div className="body">
                    <section className="tab-panel" aria-label="Worn equipment and inventory">
                        <div className="panel-title">Worn equipment</div>
                        <div className="worn">
                            {WORN_LAYOUT.map((slot, i) =>
                                slot ? (
                                    <WornSlot key={slot} slot={slot} id={kit.worn[slot]} on={filter === slot} onClick={() => (kit.worn[slot] === undefined ? setFilter(slot) : unwear(slot))} onClear={() => setKit(wear(kit, slot, null, twoHanded))} />
                                ) : (
                                    <span key={`gap${i}`} />
                                ),
                            )}
                        </div>
                        <div className="panel-title">Inventory</div>
                        <div className="pack">
                            {Array.from({ length: INVENTORY_SIZE }, (_, i) => {
                                const id = kit.inventory[i] ?? null;
                                const item = id === null ? undefined : ITEM_BY_ID.get(id);
                                return (
                                    <span
                                        key={i}
                                        className={`cell ${cell === i ? "cell-on" : ""} ${dragFrom === i ? "cell-drag" : ""}`}
                                        title={item ? undefined : "Empty: click, then pick an item"}
                                        data-tip={item?.name}
                                        data-tip-hint={item ? `${slotOf(item) ? "Click to wear, " : ""}right-click to remove` : undefined}
                                        draggable={!!item}
                                        onDragStart={() => setDragFrom(i)}
                                        onDragEnd={() => setDragFrom(null)}
                                        onDragOver={(event) => event.preventDefault()}
                                        onDrop={() => {
                                            if (dragFrom !== null && dragFrom !== i) setKit(swapSlots(kit, dragFrom, i));
                                            setDragFrom(null);
                                        }}
                                        onClick={() => clickCell(i)}
                                        onContextMenu={(event) => {
                                            event.preventDefault();
                                            setKit(stow(kit, i, null));
                                        }}
                                    >
                                        {item ? <img src={iconOf(item.id)} alt={item.name} draggable={false} /> : null}
                                    </span>
                                );
                            })}
                        </div>
                        <p className="hint">Click worn items to take them off, inventory gear to put it on. Drag to move, right-click to remove.</p>
                    </section>

                    <section className="picker well" aria-label="Items">
                        <div className="picker-head">
                            <input className="search" placeholder="Search items" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
                            {cell !== null ? (
                                <span className="picker-mode">
                                    Filling inventory slot {cell + 1}{" "}
                                    <button type="button" className="link" onClick={() => setCell(null)}>
                                        cancel
                                    </button>
                                </span>
                            ) : null}
                        </div>
                        <div className="chips">
                            <Chip on={filter === "all"} onClick={() => setFilter("all")} label="All" />
                            {WORN_SLOTS.map((slot) => (
                                <Chip key={slot} on={filter === slot} onClick={() => setFilter(slot)} label={SLOT_NAMES[slot]} icon={sprite(`worn-${SILHOUETTES[slot]}`)} />
                            ))}
                            <Chip on={filter === "supplies"} onClick={() => setFilter("supplies")} label="Supplies" />
                        </div>
                        <ul className="items">
                            {shown.map((item) => {
                                const slot = slotOf(item);
                                const on = slot ? kit.worn[slot] === item.id : false;
                                return (
                                    <li
                                        key={item.id}
                                        className={`item ${on ? "item-on" : ""}`}
                                        onMouseEnter={() => setHovered(item.id)}
                                        onMouseLeave={() => setHovered((id) => (id === item.id ? null : id))}
                                    >
                                        <button type="button" className="item-main" onClick={() => pick(item)} title={slot && cell === null ? `Wear ${item.name}` : `Add ${item.name} to the inventory`}>
                                            <img src={iconOf(item.id)} alt="" />
                                            <span className="item-name">{item.name}</span>
                                            <span className="item-hint">
                                                {hovered === item.id && delta === "none" ? (
                                                    <span className="item-delta" title="With the rest of this kit it can't attack (no ammo for it, or no spell)">
                                                        Can't attack with this kit
                                                    </span>
                                                ) : hovered === item.id && typeof delta === "number" ? (
                                                    <span className={`item-delta ${delta > 0 ? "up" : "down"}`} title="DPS change if you wear it">
                                                        {delta > 0 ? "+" : ""}
                                                        {delta.toFixed(2)} DPS
                                                    </span>
                                                ) : (
                                                    hintOf(item)
                                                )}
                                            </span>
                                        </button>
                                        {slot ? (
                                            <button type="button" className="item-inv" disabled={full} title={full ? "The inventory is full" : "Put in the inventory (for switches)"} onClick={() => toInventory(item)}>
                                                + Inv
                                            </button>
                                        ) : null}
                                    </li>
                                );
                            })}
                            {shown.length === 0 ? <li className="muted empty">No items match.</li> : null}
                        </ul>
                    </section>

                    <section className="readout" aria-label="Damage per second">
                        {target && result ? (
                            <DpsPanel targets={targets} target={target} onTarget={setTargetIndex} result={result} options={options} setOptions={setOptions} worn={worn} boss={boss} />
                        ) : (
                            <div className="well pad muted">No combat stats for {boss.name} yet.</div>
                        )}
                        <StatsPanel worn={worn} />
                    </section>
                </div>
            </main>
            <footer className="footer">
                DPS uses the OSRS wiki's formulas and the wiki's monster stats, with 99s in every skill. The sim plays your setup with its own item
                logic, so a few passives may land differently in a fight. <a href="https://github.com/sigesig/rslab">Source</a> (GPL-3).
            </footer>
        </>
    );
}

const fightUrl = (boss: BossCard, kit: Kit) => `${playUrl(boss, boss.query)}&kit=${encodeURIComponent(encodeKit(kit))}`;

function PresetOptions({ setups }: { setups: GearSetup[] }) {
    return (
        <>
            {GEAR_TIERS.map(({ tier, label }) => {
                const ofTier = setups.filter((setup) => setup.tier === tier);
                return ofTier.length ? (
                    <optgroup key={tier} label={`Wiki ${label.toLowerCase()}`}>
                        {ofTier.map((setup) => (
                            <option key={setup.key} value={setup.key}>
                                {setup.name}
                            </option>
                        ))}
                    </optgroup>
                ) : null;
            })}
        </>
    );
}

/** What sets an item apart in the list: a weapon's style and speed, gear's best bonus, nothing for supplies. */
function hintOf(item: GearItem): string {
    const slot = slotOf(item);
    if (!slot) return "";
    if (slot === "weapon") {
        const style = styleOf(item);
        return `${style[0].toUpperCase()}${style.slice(1)}${item.speed ? `, ${item.speed}t` : ""}`;
    }
    const parts: string[] = [];
    if (item.meleeStrength) parts.push(`${signed(item.meleeStrength)} str`);
    if (item.rangedStrength) parts.push(`${signed(item.rangedStrength)} rng str`);
    if (item.magicDamage) parts.push(`${signed(Math.round(item.magicDamage * 1000) / 10)}% mag`);
    if (!parts.length && item.prayer) parts.push(`${signed(item.prayer)} pray`);
    return parts.slice(0, 2).join(", ");
}

function Chip({ on, onClick, label, icon }: { on: boolean; onClick: () => void; label: string; icon?: string }) {
    return (
        <button type="button" className={`chip ${on ? "chip-on" : ""}`} onClick={onClick} title={label}>
            {icon ? <img src={icon} alt={label} /> : label}
        </button>
    );
}

function WornSlot({ slot, id, on, onClick, onClear }: { slot: GearSlot; id?: number; on: boolean; onClick: () => void; onClear: () => void }) {
    const item = id === undefined ? undefined : ITEM_BY_ID.get(id);
    return (
        <button
            type="button"
            className={`slot ${on ? "slot-on" : ""}`}
            title={item ? undefined : `${SLOT_NAMES[slot]}: click to list ${SLOT_NAMES[slot].toLowerCase()} items`}
            data-tip={item?.name}
            data-tip-hint={item ? "Click to take off, right-click to remove" : undefined}
            onClick={onClick}
            onContextMenu={(event) => {
                event.preventDefault();
                onClear();
            }}
        >
            {item ? <img src={iconOf(item.id)} alt={item.name} /> : <img className="slot-empty" src={sprite(`worn-${SILHOUETTES[slot]}`)} alt="" />}
        </button>
    );
}

function DpsPanel({
    targets,
    target,
    onTarget,
    result,
    options,
    setOptions,
    worn,
    boss,
}: {
    targets: DpsTarget[];
    target: DpsTarget;
    onTarget: (index: number) => void;
    result: ReturnType<typeof dps>;
    options: DpsOptions;
    setOptions: (options: DpsOptions) => void;
    worn: ReturnType<typeof wornItems>;
    boss: BossCard;
}) {
    const set = (patch: Partial<DpsOptions>) => setOptions({ ...options, ...patch });
    const icons = PRAYER_ICONS[result.style];
    const prayers: { prayer: Prayer; icon?: string; label: string }[] = [
        { prayer: "none", label: "No prayer" },
        { prayer: "low", icon: icons.low, label: icons.low.replace(/_/g, " ") },
        { prayer: "best", icon: icons.best, label: icons.best },
    ];
    const slayerHelm = /^(slayer helmet|black mask)/i.test(worn.head?.name ?? "");
    const compare = gearOf(boss.key).map((setup) => ({ setup, result: dps(wornItems(kitOf(setup)), target, { ...options, stance: undefined, meleeType: undefined }) }));
    const best = Math.max(result.dps, ...compare.map((c) => c.result.dps));
    const minutes = Math.floor(result.ttk / 60);
    const seconds = Math.round(result.ttk % 60);
    return (
        <div className="dps well">
            <label className="field">
                <span>Against</span>
                <select value={targets.indexOf(target)} onChange={(event) => onTarget(Number(event.currentTarget.value))}>
                    {targets.map((t, i) => (
                        <option key={t.name} value={i}>
                            {t.name}
                        </option>
                    ))}
                </select>
            </label>
            <div className="target-line muted">
                {target.hitpoints} hp · Defence {target.defence}
                {options.defenceDrain > 0 ? ` (−${Math.min(options.defenceDrain, target.defence)})` : ""} · Magic {target.magic}
                {target.attributes?.length ? ` · ${target.attributes.join(", ")}` : ""}
            </div>
            <div className="big">
                <span className="big-value">{result.dps.toFixed(2)}</span>
                <span className="big-label">damage per second</span>
            </div>
            <dl className="rows">
                <Row label="Max hit" value={result.maxHits.join(" + ")} />
                <Row label="Accuracy" value={`${(result.accuracy * 100).toFixed(1)}%`} />
                <Row label="Attack speed" value={`${result.speedTicks} ticks (${(result.speedTicks * 0.6).toFixed(1)}s)`} />
                <Row label="Time to kill" value={Number.isFinite(result.ttk) ? `${minutes}:${String(seconds).padStart(2, "0")}` : "never"} />
                <Row label="Rolls" value={`${result.attackRoll.toLocaleString()} vs ${result.defenceRoll.toLocaleString()}`} muted />
            </dl>
            <div className="opt">
                <span className="opt-label">Style</span>
                <div className="toggles">
                    {result.stances.map((stance) => (
                        <button key={stance} type="button" className={`toggle ${result.stance === stance ? "toggle-on" : ""}`} onClick={() => set({ stance })}>
                            {STANCE_NAMES[stance]}
                        </button>
                    ))}
                </div>
            </div>
            {result.style === "melee" ? (
                <div className="opt">
                    <span className="opt-label">Attack</span>
                    <div className="toggles">
                        {(["stab", "slash", "crush"] as MeleeType[]).map((type) => (
                            <button key={type} type="button" className={`toggle ${result.meleeType === type ? "toggle-on" : ""}`} onClick={() => set({ meleeType: type })}>
                                {type[0].toUpperCase() + type.slice(1)}
                            </button>
                        ))}
                    </div>
                </div>
            ) : null}
            <div className="opt">
                <span className="opt-label">Prayer</span>
                <div className="toggles">
                    {prayers.map(({ prayer, icon, label }) => (
                        <button key={prayer} type="button" title={label} className={`toggle toggle-icon ${options.prayer === prayer ? "toggle-on" : ""}`} onClick={() => set({ prayer })}>
                            {icon ? <img src={sprite(`prayer-${icon}`)} alt={label} /> : "Off"}
                        </button>
                    ))}
                </div>
            </div>
            <label className="opt">
                <span className="opt-label">Boost</span>
                <select value={options.boost} onChange={(event) => set({ boost: event.currentTarget.value as Boost })}>
                    {BOOSTS.map(({ boost, label }) => (
                        <option key={boost} value={boost}>
                            {label}
                        </option>
                    ))}
                </select>
            </label>
            <label className="opt">
                <span className="opt-label">Defence lowered</span>
                <input type="number" min={0} max={target.defence} value={options.defenceDrain} onChange={(event) => set({ defenceDrain: Math.max(0, Number(event.currentTarget.value) || 0) })} />
            </label>
            {slayerHelm ? (
                <label className="opt opt-check">
                    <input type="checkbox" checked={options.onTask} onChange={(event) => set({ onTask: event.currentTarget.checked })} />
                    <span>On a slayer task</span>
                </label>
            ) : null}
            {result.notes.length ? (
                <ul className="notes">
                    {result.notes.map((note) => (
                        <li key={note}>{note}</li>
                    ))}
                </ul>
            ) : null}
            {compare.length ? (
                <div className="compare">
                    <span className="opt-label">Wiki setups against {target.name}</span>
                    {[{ name: "This setup", value: result.dps, mine: true }, ...compare.map((c) => ({ name: c.setup.name, value: c.result.dps, mine: false }))].map((row) => (
                        <div key={row.name} className={`bar-row ${row.mine ? "bar-mine" : ""}`}>
                            <span className="bar-name">{row.name}</span>
                            <span className="bar-track">
                                <span className="bar-fill" style={{ width: `${best > 0 ? (row.value / best) * 100 : 0}%` }} />
                            </span>
                            <span className="bar-value">{row.value.toFixed(2)}</span>
                        </div>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
    return (
        <div className={muted ? "muted" : ""}>
            <dt>{label}</dt>
            <dd>{value}</dd>
        </div>
    );
}

/** The game's Equipment Stats screen: attack and defence bonuses, then the other bonuses. */
function StatsPanel({ worn }: { worn: ReturnType<typeof wornItems> }) {
    const t = totals(worn);
    const names = ["Stab", "Slash", "Crush", "Magic", "Range"];
    return (
        <div className="stats well">
            <div className="stats-col">
                <span className="opt-label">Attack bonus</span>
                {names.map((name, i) => (
                    <Row key={name} label={name} value={signed(t.attack[i])} />
                ))}
            </div>
            <div className="stats-col">
                <span className="opt-label">Defence bonus</span>
                {names.map((name, i) => (
                    <Row key={name} label={name} value={signed(t.defence[i])} />
                ))}
            </div>
            <div className="stats-col">
                <span className="opt-label">Other</span>
                <Row label="Melee str" value={signed(t.meleeStrength)} />
                <Row label="Ranged str" value={signed(t.rangedStrength)} />
                <Row label="Magic dmg" value={`${signed(Math.round(t.magicDamage * 1000) / 10)}%`} />
                <Row label="Prayer" value={signed(t.prayer)} />
            </div>
        </div>
    );
}

installHoverTips();
createRoot(document.getElementById("root")!).render(<Builder />);
