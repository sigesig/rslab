import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { CATALOG, playUrl } from "./catalog";
import type { BossCard } from "./card";
import { LoopDiagram } from "./LoopDiagram";
import type { GearSetup } from "./gear";
import { gearOf } from "./gearCatalog";
import { GearPanel } from "./GearPanel";
import { installHoverTips } from "./hoverTip";
import { GuideButton } from "./GuideWindow";
import { installAccelNotice } from "./accelNotice";
import { anyBest, formatTicks, isTry, type Bests } from "../core/attempts";
import { ProgressWindow, savedHistory } from "./ProgressPanel";
import { DrillsButton } from "./drills/DrillsWindow";

type Tab = "all" | "raid" | "boss";

const TABS: { key: Tab; label: string }[] = [
    { key: "all", label: "All" },
    { key: "raid", label: "Raids" },
    { key: "boss", label: "Bosses" },
];

const TIERS = ["", "Easy", "Medium", "Hard", "Elite", "Master", "Grandmaster"];
const STYLE_NAMES = { melee: "Melee", ranged: "Ranged", magic: "Magic" } as const;

const sprite = (name: string) => `site-sprites/${name}.png`;
const bossIcon = (card: BossCard) => sprite(`boss-${card.icon.toLowerCase()}`);
const shot = (card: BossCard) => `site-art/${card.key}.jpg`;
const cover = (card: BossCard) =>
    card.cover && `site-art/${card.key}-cover${card.cover.file.slice(card.cover.file.lastIndexOf(".")).toLowerCase()}`;
/** The wiki cover when the sim has one, else the sim's own shot. */
const backdrop = (card: BossCard) => `url(${cover(card) || shot(card)})`;
const wikiFile = (file: string) => `https://oldschool.runescape.wiki/w/File:${encodeURIComponent(file.replace(/ /g, "_"))}`;

/** An image that removes itself when the file isn't there (sprites and art are built locally, not committed). */
function Img(props: React.ImgHTMLAttributes<HTMLImageElement>) {
    const [missing, setMissing] = useState(false);
    useEffect(() => setMissing(false), [props.src]);
    return missing ? null : <img {...props} alt={props.alt ?? ""} onError={() => setMissing(true)} />;
}

/** The banner: the wiki cover with its credit, falling back to the sim's shot when the cover wasn't fetched. */
function Banner({ card }: { card: BossCard }) {
    const [noCover, setNoCover] = useState(false);
    useEffect(() => setNoCover(false), [card.key]);
    const src = cover(card);
    if (!src || noCover) return <Img className="art-shot" src={shot(card)} key={card.key} />;
    return (
        <>
            <img className="art-shot" src={src} key={src} alt="" style={{ objectPosition: card.cover?.focus }} onError={() => setNoCover(true)} />
            <a className="art-credit" href={wikiFile(card.cover!.file)} target="_blank" rel="noopener noreferrer">
                © Jagex Ltd, via the OSRS Wiki
            </a>
        </>
    );
}

const GEAR_STORE = "rs-lab-gear";

/** The gear setup picked per boss (kept between visits); a boss starts on its first mid-budget setup. */
function useGearChoice(): [(card: BossCard) => GearSetup | undefined, (card: BossCard, setup: GearSetup) => void] {
    const [picked, setPicked] = useState<Record<string, string>>(() => {
        try {
            return JSON.parse(window.localStorage.getItem(GEAR_STORE) ?? "{}");
        } catch {
            return {};
        }
    });
    const chosen = (card: BossCard) => {
        const setups = gearOf(card.key);
        return setups.find((setup) => setup.key === picked[card.key]) ?? setups.find((setup) => setup.tier === "mid") ?? setups[0];
    };
    const choose = (card: BossCard, setup: GearSetup) => {
        const next = { ...picked, [card.key]: setup.key };
        setPicked(next);
        window.localStorage.setItem(GEAR_STORE, JSON.stringify(next));
    };
    return [chosen, choose];
}

function selectedFromHash(): BossCard {
    const key = window.location.hash.slice(1);
    return CATALOG.find((card) => card.key === key) ?? CATALOG[0];
}

function Home() {
    const [tab, setTab] = useState<Tab>("all");
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState(selectedFromHash);
    const [gearFor, chooseGear] = useGearChoice();
    const searchBox = useRef<HTMLInputElement>(null);
    const shown = useMemo(() => {
        const words = search.toLowerCase().split(/\s+/).filter(Boolean);
        const text = (card: BossCard) => `${card.name} ${card.area} ${card.rooms?.map((room) => room.name).join(" ") ?? ""}`.toLowerCase();
        return CATALOG.filter((card) => (tab === "all" || card.kind === tab) && words.every((word) => text(card).includes(word)));
    }, [tab, search]);
    useEffect(() => {
        if (shown.length > 0 && !shown.includes(selected)) setSelected(shown[0]);
    }, [shown]);

    useEffect(() => {
        window.history.replaceState(null, "", `#${selected.key}`);
        const list = document.querySelector<HTMLElement>(".boss-list");
        const row = list?.querySelector<HTMLElement>(".boss-row-on");
        if (!list || !row) return;
        if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
        else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }, [selected, tab]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const at = shown.indexOf(selected);
            const typing = event.target instanceof HTMLInputElement;
            if (!typing && event.key.length === 1 && /\S/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
                searchBox.current?.focus();
                return;
            }
            if (typing && event.key === "Escape") {
                setSearch("");
                searchBox.current?.blur();
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const next = shown[(at + (event.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length];
                if (next) setSelected(next);
            } else if (event.key === "Enter" && shown.includes(selected) && selected.status === "ready") {
                window.location.href = playUrl(selected, selected.query, gearFor(selected)?.key);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [shown, selected, gearFor]);

    const ready = CATALOG.filter((card) => card.status === "ready");
    const rooms = ready.reduce((sum, card) => sum + (card.rooms?.filter((room) => room.query.startsWith("room=")).length ?? 0), 0);

    return (
        <>
            <div className="backdrop" style={{ backgroundImage: selected.status === "ready" ? backdrop(selected) : "none" }} />
            <header className="masthead">
                <div className="brand">
                    <span className="brand-lab">RS Lab</span>
                    <span className="brand-sub">Boss practice</span>
                    <span className="brand-tag">Learn the loop, then fight it.</span>
                </div>
                <div className="tally">
                    <Tally value={ready.length} label="ready" />
                    <Tally value={rooms} label="raid rooms" />
                    <Tally value={CATALOG.length - ready.length} label="in progress" />
                </div>
            </header>
            <main className="window steel">
                <div className="window-title">Boss Log</div>
                <nav className="tabs">
                    {TABS.map((t) => (
                        <button key={t.key} type="button" aria-pressed={tab === t.key} className={`tab ${tab === t.key ? "tab-on" : ""}`} onClick={() => setTab(t.key)}>
                            {t.label}
                        </button>
                    ))}
                </nav>
                <div className="window-body">
                    <div className="picker">
                        <input
                            ref={searchBox}
                            className="search well"
                            type="search"
                            placeholder="Search bosses..."
                            aria-label="Search bosses"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                        <ul className="boss-list well" role="listbox" aria-label="Bosses">
                            {shown.map((card) => (
                                <li
                                    key={card.key}
                                    role="option"
                                    aria-selected={card === selected}
                                    className={`boss-row ${card === selected ? "boss-row-on" : ""} ${card.status === "building" ? "boss-row-soon" : ""}`}
                                    onClick={() => setSelected(card)}
                                    onDoubleClick={() => card.status === "ready" && (window.location.href = playUrl(card, card.query, gearFor(card)?.key))}
                                >
                                    <Img className="boss-row-icon" src={bossIcon(card)} />
                                    <span className="boss-row-name">{card.name}</span>
                                    {card.status === "building" ? <span className="boss-row-tag">WIP</span> : null}
                                </li>
                            ))}
                            {shown.length === 0 ? <li className="boss-none">No boss matches "{search}"</li> : null}
                        </ul>
                    </div>
                    <Dossier card={selected} gear={gearFor(selected)} onGear={(setup) => chooseGear(selected, setup)} />
                </div>
            </main>
            <footer className="footer">
                Runs in your browser on <a href="https://github.com/OldSchoolSDK/osrs-sdk">OldSchoolSDK</a> (GPL-3). Mechanics checked against the OSRS Wiki.{" "}
                <a href="https://github.com/sigesig/rslab">Source</a> (GPL-3). Fan-made, not affiliated with Jagex. Game assets © Jagex Ltd, from the game cache and, for banners, the <a href="https://oldschool.runescape.wiki/">OSRS Wiki</a>.
            </footer>
        </>
    );
}

function Tally({ value, label }: { value: number; label: string }) {
    return (
        <span className="tally-item">
            <b>{value}</b> {label}
        </span>
    );
}

function Dossier({ card, gear, onGear }: { card: BossCard; gear?: GearSetup; onGear: (setup: GearSetup) => void }) {
    const soon = card.status === "building";
    const setups = gearOf(card.key);
    return (
        <section className="dossier" aria-live="polite">
            <div className="dossier-main">
                <div className="art well">
                    {soon && !card.cover ? null : <Banner card={card} />}
                    <Img className="art-icon" src={bossIcon(card)} />
                    <div className="art-name">
                        <h1>{card.name}</h1>
                        <p>{card.area}</p>
                    </div>
                </div>
                <div className="facts">
                    <Fact label="Pray against">
                        {card.styles.length ? (
                            card.styles.map((style) => <Img key={style} className="overhead" src={sprite(`overhead-${style}`)} title={STYLE_NAMES[style]} />)
                        ) : (
                            <span className="muted">-</span>
                        )}
                    </Fact>
                    <Fact label="Hardest tasks">
                        {card.tier ? (
                            <>
                                <Img className="tier" src={sprite(`tier-${card.tier}`)} />
                                <span>{TIERS[card.tier]}</span>
                            </>
                        ) : (
                            <span className="muted">-</span>
                        )}
                    </Fact>
                    <Fact label={card.kind === "raid" ? "Mode" : "Status"}>
                        <span className={soon ? "muted" : "good"}>{soon ? "Work in progress" : card.kind === "raid" ? "Solo" : "Ready"}</span>
                    </Fact>
                </div>
                <p className="blurb">{card.blurb}</p>
                {card.loop.length ? (
                    <LoopDiagram steps={card.loop} chain={card.kind === "raid"} icon={bossIcon(card)} />
                ) : (
                    <div className="loop-empty well">The fight loop shows here once the sim is built.</div>
                )}
                {card.rooms?.length ? <RoomChips card={card} gear={gear?.key} /> : null}
            </div>
            <div className="dossier-side">
                {gear && !soon ? <GearPanel setups={setups} chosen={gear} onChoose={onGear} builder={`builder.html?boss=${card.key}&gear=${gear.key}`} /> : null}
                {soon ? null : <RecordPanel card={card} />}
                <div className="side-buttons">
                    {soon ? null : (
                        <DrillsButton
                            card={card}
                            render={(open, count) => (
                                <button type="button" className="stone-button guide-open" onClick={open}>
                                    Drills: {count}
                                </button>
                            )}
                        />
                    )}
                    {soon ? null : (
                        <GuideButton
                            card={card}
                            render={(open, count) => (
                                <button type="button" className="stone-button guide-open" onClick={open}>
                                    Guide: {count} steps
                                </button>
                            )}
                        />
                    )}
                    {soon ? (
                        <span className="stone-button stone-button-off fight">Work in progress</span>
                    ) : (
                        <a className="stone-button fight" href={playUrl(card, card.query, gear?.key)}>
                            {card.kind === "raid" ? "Start a solo raid" : "Fight"}
                        </a>
                    )}
                </div>
            </div>
        </section>
    );
}

function readJson<T>(key: string, fallback: T): T {
    try {
        return JSON.parse(window.localStorage.getItem(key) ?? "") ?? fallback;
    } catch {
        return fallback;
    }
}

const ago = (at: number) => {
    const minutes = Math.round((Date.now() - at) / 60_000);
    if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
    if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h ago`;
    return `${Math.round(minutes / 1440)} days ago`;
};

/** The player's own runs at [card] from the fight pages' local history: best kill, kill and death counts, the last tries. */
function RecordPanel({ card }: { card: BossCard }) {
    const bests = readJson<Bests>("rs-lab-bests", {});
    const best = anyBest(bests, card.key);
    const history = savedHistory();
    const [open, setOpen] = useState(false);
    const rooms = new Map(card.rooms?.map((room) => [`${card.key}-${room.query.replace(/^room=/, "")}`, room.name]) ?? []);
    const tries = Object.entries(history)
        .filter(([key]) => key === card.key || rooms.has(key))
        .flatMap(([key, list]) => list.map((entry) => ({ ...entry, room: rooms.get(key) })))
        .filter(isTry)
        .sort((a, b) => b.at - a.at);
    const kills = tries.filter((entry) => entry.outcome === "kill").length;
    const raid = card.kind === "raid";
    const roomsBeaten = [...rooms.keys()].filter((key) => anyBest(bests, key)).length;
    return (
        <div className="record well">
            <div className="record-head">
                <span className="record-label">Your record</span>
                {tries.length > 0 ? (
                    <button type="button" className="record-progress" onClick={() => setOpen(true)}>
                        Progress ▸
                    </button>
                ) : null}
            </div>
            {open ? (
                <ProgressWindow
                    title={card.name}
                    fights={[{ key: card.key, name: card.name }, ...[...rooms].map(([key, name]) => ({ key, name }))]}
                    onClose={() => setOpen(false)}
                />
            ) : null}
            {tries.length === 0 && !best && roomsBeaten === 0 ? (
                <p className="record-empty">No tries yet.<span className="record-more"> Your best kill time and your last tries show here after a fight.</span></p>
            ) : (
                <>
                    <dl className="record-stats">
                        {raid ? (
                            <div>
                                <dt>Rooms<span className="record-wide"> beaten</span></dt>
                                <dd className="record-best">
                                    {roomsBeaten} / {rooms.size}
                                </dd>
                            </div>
                        ) : (
                            <div>
                                <dt><span className="record-wide">Personal best</span><span className="record-short">Best</span></dt>
                                <dd className="record-best">{best ? formatTicks(best.ticks) : "-"}{best?.variant ? <span className="record-wide"> ({best.variant})</span> : null}</dd>
                            </div>
                        )}
                        <div>
                            <dt>{raid ? <><span className="record-wide">Room clears</span><span className="record-short">Clears</span></> : "Kills"} / deaths</dt>
                            <dd>
                                {kills} / {tries.length - kills}
                            </dd>
                        </div>
                    </dl>
                    <ul className="record-tries">
                        {tries.slice(0, 3).map((entry) => (
                            <li key={entry.at} className={entry.outcome === "kill" ? "good" : "bad"}>
                                <span>
                                    {entry.outcome === "kill" ? (raid ? "Cleared" : "Kill") : "Died"} {formatTicks(entry.ticks)}
                                    {entry.room ? <span className="muted"> {entry.room}</span> : null}
                                </span>
                                <span className="muted">{ago(entry.at)}</span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="fact well">
            <span className="fact-label">{label}</span>
            <span className="fact-value">{children}</span>
        </div>
    );
}

/** Rooms a raid page can start at, as chips with the room's own monster (model-sprites/room-<raid>-<room>.png). */
function RoomChips({ card, gear }: { card: BossCard; gear?: string }) {
    return (
        <div className="rooms">
            <span className="rooms-label">Practice one room</span>
            <div className="rooms-grid">
                {card.rooms!.map((room) => {
                    const key = room.query.replace(/^room=/, "");
                    return (
                        <a key={room.query} className="room" href={playUrl(card, room.query, gear)} title={room.name}>
                            <Img className="room-icon" src={`model-sprites/room-${card.key}-${key.toLowerCase()}.png`} />
                            <span>{room.name}</span>
                        </a>
                    );
                })}
            </div>
        </div>
    );
}

const legacy = new URLSearchParams(window.location.search);
if (legacy.has("room") || legacy.has("raid") || legacy.has("toa")) window.location.replace(`play.html${window.location.search}`);
else {
    installHoverTips();
    createRoot(document.getElementById("root")!).render(<Home />);
    installAccelNotice();
}
