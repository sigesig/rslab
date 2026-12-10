import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { CATALOG, playUrl } from "./catalog";
import type { BossCard } from "./card";
import { LoopDiagram } from "./LoopDiagram";
import type { GearSetup } from "./gear";
import { gearOf } from "./gearCatalog";
import { GearPanel } from "./GearPanel";
import { installAccelNotice } from "./accelNotice";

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
const art = (card: BossCard) => `site-art/${card.key}.jpg`;

/** An image that removes itself when the file isn't there (sprites and art are built locally, not committed). */
function Img(props: React.ImgHTMLAttributes<HTMLImageElement>) {
    const [missing, setMissing] = useState(false);
    useEffect(() => setMissing(false), [props.src]);
    return missing ? null : <img {...props} alt={props.alt ?? ""} onError={() => setMissing(true)} />;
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
    const [selected, setSelected] = useState(selectedFromHash);
    const [gearFor, chooseGear] = useGearChoice();
    const shown = useMemo(() => CATALOG.filter((card) => tab === "all" || card.kind === tab), [tab]);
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
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const next = shown[(at + (event.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length];
                if (next) setSelected(next);
            } else if (event.key === "Enter" && selected.status === "ready") {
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
            <div className="backdrop" style={{ backgroundImage: selected.status === "ready" ? `url(${art(selected)})` : "none" }} />
            <header className="masthead">
                <div className="brand">
                    <span className="brand-lab">RS Lab</span>
                    <span className="brand-sub">Boss practice</span>
                    <span className="brand-tag">Learn the loop, then fight it.</span>
                </div>
                <div className="tally">
                    <Tally value={ready.length} label="ready" />
                    <Tally value={rooms} label="raid rooms" />
                    <Tally value={CATALOG.length - ready.length} label="in the works" />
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
                    <ul className="boss-list well" role="listbox" aria-label="Bosses">
                        {shown.map((card) => (
                            <li
                                key={card.key}
                                role="option"
                                aria-selected={card === selected}
                                className={`boss-row ${card === selected ? "boss-row-on" : ""} ${card.status === "building" ? "boss-row-soon" : ""}`}
                                onClick={() => setSelected(card)}
                                onDoubleClick={() => card.status === "ready" && (window.location.href = playUrl(card))}
                            >
                                <Img className="boss-row-icon" src={bossIcon(card)} />
                                <span className="boss-row-name">{card.name}</span>
                                {card.status === "building" ? <span className="boss-row-tag">soon</span> : null}
                            </li>
                        ))}
                    </ul>
                    <Dossier card={selected} gear={gearFor(selected)} onGear={(setup) => chooseGear(selected, setup)} />
                </div>
            </main>
            <footer className="footer">
                Runs in your browser on <a href="https://github.com/OldSchoolSDK/osrs-sdk">OldSchoolSDK</a> (GPL-3). Fight logic ported from the lab's
                OpenRune server and checked against the wiki. Local, educational use. All game assets are property of Jagex, read from the game cache at build time.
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
            <div className="art well">
                {soon ? null : <Img className="art-shot" src={art(card)} key={card.key} />}
                <Img className="art-icon" src={bossIcon(card)} />
                <div className="art-name">
                    <h1>{card.name}</h1>
                    <p>{card.area}</p>
                </div>
                {soon ? null : (
                    <a className="stone-button art-fight" href={playUrl(card, card.query, gear?.key)}>
                        {card.kind === "raid" ? "Start a solo raid" : "Fight"}
                    </a>
                )}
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
                    <span className={soon ? "muted" : "good"}>{soon ? "In the works" : card.kind === "raid" ? "Solo" : "Ready"}</span>
                </Fact>
            </div>
            {soon ? null : <p className="blurb">{card.blurb}</p>}
            {card.loop.length ? (
                <LoopDiagram steps={card.loop} chain={card.kind === "raid"} icon={bossIcon(card)} />
            ) : (
                <div className="loop-empty well">The fight loop shows here once the sim is built.</div>
            )}
            {gear && !soon ? <GearPanel setups={setups} chosen={gear} onChoose={onGear} builder={`builder.html?boss=${card.key}&gear=${gear.key}`} /> : null}
            {card.rooms?.length ? <RoomGrid card={card} gear={gear?.key} /> : null}
            {soon ? (
                <span className="stone-button stone-button-off">In the works</span>
            ) : (
                <a className="stone-button" href={playUrl(card, card.query, gear?.key)}>
                    {card.kind === "raid" ? "Start a solo raid" : "Fight"}
                </a>
            )}
        </section>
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

function RoomGrid({ card, gear }: { card: BossCard; gear?: string }) {
    return (
        <div className="rooms">
            <span className="rooms-label">Practice one room</span>
            <div className="rooms-grid">
                {card.rooms!.map((room) => (
                    <a key={room.query} className={`room ${room.query.startsWith("room=") ? "" : "room-raid"}`} href={playUrl(card, room.query, gear)}>
                        {room.name}
                    </a>
                ))}
            </div>
        </div>
    );
}

const legacy = new URLSearchParams(window.location.search);
if (legacy.has("room") || legacy.has("raid") || legacy.has("toa")) window.location.replace(`play.html${window.location.search}`);
else {
    createRoot(document.getElementById("root")!).render(<Home />);
    installAccelNotice();
}
