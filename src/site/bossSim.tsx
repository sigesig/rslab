import React, { useState, useSyncExternalStore } from "react";
import { CacheRender, ControlPanelController, Pathing, Settings, SoundCache, Trainer, TrainerInstance, TrainerLoadingState, Viewport } from "osrs-sdk";
import type { Loadout, Region } from "osrs-sdk";
import { DefaultSidebar, GameOverlay, LoadoutManager, RuneScapeButton, TrainerApp } from "osrs-sdk-react";
import { chat } from "../app/chat";
import type { BossCard } from "./card";
import { GEAR_TIERS } from "./gear";
import { DeathScreen } from "./DeathScreen";
import { chosenSetup, gearOf, loadoutOf, pouchSetups, setupTitle } from "./gearCatalog";
import { LiveCard, LiveInfo } from "./LiveCard";
import { OverlayHud } from "./overlays/OverlayHud";
import { showFpsMeter } from "./overlays/settings";
import { SettingsButtons } from "./SettingsWindow";
import { GuideButton } from "./GuideWindow";
import { encodeKit } from "../core/kit";
import { kitFromAddress, kitLoadout, kitTitle, savedKits } from "./kits";
import { fightLog } from "./replay/fightLog";
import { KillCard, ReplaysButton } from "./replay/ReplayPanels";
import { PanelWindows } from "./PanelWindows";
import { RunePouchPanel } from "./RunePouchPanel";
import { fillPouches } from "./runePouch";
import { AppliedToast, ChoiceButton, LoadingSplash } from "./ui";
import { SetupChoice, choiceValue, pickChoice, startLabel, variantLabel } from "./practice/choices";
import { PracticeBanner, PracticeToggles, SetupChoices, ShareLink } from "./practice/PracticePanel";
import { installPractice, practice, rollSeed } from "./practice/state";
import { applyEachFight } from "./practice/start";
import { installSound } from "./sound";
import type { DrillRun } from "../core/drills";
import { chosenDrill, drillParams } from "./drills/drills";
import { DrillHud, DrillResults } from "./drills/DrillHud";
import { DrillsButton } from "./drills/DrillsWindow";
import { drillSession } from "./drills/session";
import { installFaceBoss } from "./faceBoss";

/** Hash of the asset manifest this build was made with (webpack.config.cjs). */
declare const __ASSETS_VERSION__: string;

/** What a src/bosses/<key>/sim.tsx exports as default: the page that plays it. */
export interface SimModule {
    App: React.ComponentType<{ card: BossCard }>;
}

export interface BossSimOptions<R extends Region> {
    /**
     * Builds the fight with [loadouts] (the boss's own kits, then its gear.ts setups; the engine starts with
     * the one Settings.loadout names, else the first); [params] is the page address.
     */
    create(loadouts: Loadout[] | undefined, params: URLSearchParams): R;
    /** The boss's own kits; the first is the default. */
    loadouts: Loadout[];
    /** Extra sidebar content under the buttons (phase, timers, toggles). */
    Panel?: React.ComponentType<{ region: R }>;
    /** Extra things drawn over the game view. */
    Overlay?: React.ComponentType<{ region: R }>;
    /** Lines for the death screen, e.g. how far the fight got. */
    deathNotes?: (region: R) => string[];
    /** Kills so far on this page (a count that goes up by one per kill), so the stats can tell a kill from a death. */
    kills?: (region: R) => number;
    /** Words for the damage sources the sim tags its hits with (Fx.hazard's source), e.g. { acid: "Acid" }. */
    sourceNames?: Record<string, string>;
    /** The fight's own options in the sidebar's Practice block: mode, where it starts, forced patterns. */
    setup?: SetupChoice[];
    /**
     * Moves a fight that started at a later phase there once it exists (called after each tick until it
     * returns true, again after every reset); [start] is the "phase" choice's value.
     */
    applyStart?: (region: R, start: string) => boolean;
    /** Names the version of the fight when an option outside [setup] changes it ("From wave 69"), else "". */
    variant?: (region: R) => string;
    /** The live card at the top of the sidebar: phase, hitpoints, what to pray and what comes next. */
    live?: (region: R) => LiveInfo | null;
    /** What runs each drill of the boss's drills.ts, by key; made anew on the fight as it stands after each reset. */
    drills?: Record<string, (region: R) => DrillRun>;
    /** The "phase" choice's value for where the fight is now, so the death screen can offer to retry from there. */
    phaseNow?: (region: R) => string | null;
}

/** Starts the engine on [region]: cache assets, saved settings, practice options, and window.simDebug for headless shots. */
export function startTrainer(region: Region) {
    CacheRender.configure(new URL(`osrs-assets/manifest.json?v=${__ASSETS_VERSION__}`, window.location.href).href);
    Settings.readFromStorage();
    installPractice(region, new URLSearchParams(window.location.search));
    installFaceBoss(region);
    installSound();
    showFpsMeter();
    const trainer = new TrainerInstance(region, { readyTimer: 5 });
    const debug = window as unknown as { simDebug?: Record<string, unknown> };
    debug.simDebug = { ...debug.simDebug, trainer, Trainer, Viewport, ControlPanelController, Settings, SoundCache, practice, Pathing };
    return trainer;
}

/**
 * [own] kits followed by [boss]'s gear setups (each through [adapt], e.g. to add raid tools), and a kit from
 * the loadout builder when the address carries one (&kit=). The engine starts with that kit, else the
 * address's &gear=<key> setup, else the own kit named by &loadout=; without any, a setup picked on an earlier
 * page (or another boss's kit) gives way to [own]'s first kit, so Settings.loadout names what is worn.
 */
export function withGear(boss: string, own: Loadout[], adapt: (loadout: Loadout) => Loadout = (loadout) => loadout): Loadout[] {
    Settings.readFromStorage();
    const params = new URLSearchParams(window.location.search);
    const gear = gearOf(boss).map((setup) => adapt(loadoutOf(setup)));
    const built = kitFromAddress(params);
    const chosen = chosenSetup(boss, params);
    const picked = own.find((loadout) => loadout.name === params.get(LOADOUT_PARAM));
    if (built) Settings.set({ loadout: kitTitle(built), customLoadout: null });
    else if (chosen) Settings.set({ loadout: setupTitle(chosen), customLoadout: null });
    else if (picked) Settings.set({ loadout: picked.name, customLoadout: null });
    else if (!own.some((loadout) => loadout.name === Settings.loadout)) Settings.set({ loadout: (own[0] ?? gear[0])?.name ?? "", customLoadout: null });
    const loadouts = [...own, ...gear, ...(built ? [adapt(kitLoadout(built))] : [])];
    fillPouches(loadouts, pouchSetups(gearOf(boss)));
    return loadouts;
}

/** Address key naming one of the sim's own kits (by name), so a shared link starts in the same kit. */
const LOADOUT_PARAM = "loadout";

/** Puts the kit picked in the loadout manager into the address (when no gear setup or built kit is), so a copied link carries it. */
function rememberLoadout(own: Loadout[]) {
    const url = new URL(window.location.href);
    const name = Settings.loadout;
    const fixed = url.searchParams.has("gear") || url.searchParams.has("kit");
    if (fixed || !own.some((loadout) => loadout.name === name) || name === own[0]?.name) url.searchParams.delete(LOADOUT_PARAM);
    else url.searchParams.set(LOADOUT_PARAM, name);
    window.history.replaceState(window.history.state, "", url.href);
}

/** The loadout builder for [boss], starting from what this page plays (its built kit or &gear= setup). */
export function builderUrl(boss: string): string {
    const params = new URLSearchParams(window.location.search);
    const next = new URLSearchParams({ boss });
    for (const key of ["kit", "gear"]) {
        const value = params.get(key);
        if (value) next.set(key, value);
    }
    return `builder.html?${next}`;
}

/**
 * The sidebar's gear choice: the sim's own kit (when it has one; otherwise its first setup is worn), one of
 * [boss]'s setups by tier, or a setup saved in the loadout builder; picking reloads with &gear= or &kit=. "Build" opens the builder on what is worn now.
 */
export function GearPicker({ boss, ownKit = true }: { boss: string; ownKit?: boolean }) {
    const setups = gearOf(boss);
    const params = new URLSearchParams(window.location.search);
    const built = kitFromAddress(params);
    const saved = savedKits();
    const current = built ? `kit:${built.name}` : params.get("gear") ?? (ownKit ? "" : (setups[0]?.key ?? ""));
    const pick = (value: string) => {
        const url = new URL(window.location.href);
        url.searchParams.delete("gear");
        url.searchParams.delete("kit");
        const kit = value.startsWith("kit:") ? [built, ...saved].find((k) => k && `kit:${k.name}` === value) : undefined;
        if (kit) url.searchParams.set("kit", encodeKit(kit));
        else if (value) url.searchParams.set("gear", value);
        window.location.href = url.href;
    };
    return (
        <div className="gear-picker">
            <label>
                <span>Gear</span>
                <a className="gear-build" href={builderUrl(boss)}>
                    Build your own ▸
                </a>
                <select value={current} onChange={(event) => pick(event.currentTarget.value)}>
                    {ownKit ? <option value="">Sim kit</option> : null}
                    {GEAR_TIERS.map(({ tier, label }) => {
                        const ofTier = setups.filter((setup) => setup.tier === tier);
                        return ofTier.length > 0 ? (
                            <optgroup key={tier} label={label}>
                                {ofTier.map((setup) => (
                                    <option key={setup.key} value={setup.key}>
                                        {setup.name}
                                    </option>
                                ))}
                            </optgroup>
                        ) : null;
                    })}
                    {built || saved.length ? (
                        <optgroup label="My setups">
                            {built && !saved.some((kit) => kit.name === built.name) ? <option value={`kit:${built.name}`}>{built.name}</option> : null}
                            {saved.map((kit) => (
                                <option key={kit.name} value={`kit:${kit.name}`}>
                                    {kit.name}
                                </option>
                            ))}
                        </optgroup>
                    ) : null}
                </select>
            </label>
        </div>
    );
}

/** A page for one boss fight: the shared sidebar (back to the site, restart, seed, settings, keys, overlays, gear, loadout) around [options]. */
export function bossSim<R extends Region>(options: BossSimOptions<R>): SimModule {
    function App({ card }: { card: BossCard }) {
        const [loadouts] = useState(() => withGear(card.key, options.loadouts));
        const [trainer] = useState(() => {
            const address = new URLSearchParams(window.location.search);
            const drill = chosenDrill(card.key, address);
            const params = drill ? drillParams(drill, address) : address;
            const region = options.create(loadouts, params);
            if (drill) {
                drillSession.install(region, card.key, drill, () => options.drills![drill.key](region));
                return startTrainer(region);
            }
            const choices = options.setup ?? [];
            practice.start = startLabel(choices, params);
            const phase = choices.find((choice) => choice.start);
            const start = phase ? choiceValue(phase, params) : null;
            if (phase && start !== phase.options[0].value && options.applyStart) applyEachFight(region, () => options.applyStart!(region, start!));
            return startTrainer(region);
        });
        const [loading, setLoading] = useState<TrainerLoadingState>();
        const [loadoutOpen, setLoadoutOpen] = useState(false);
        const region = trainer.region as R;
        useState(() => fightLog.follow(card.key, card.name, region, options.kills as ((region: Region) => number) | undefined, options.sourceNames, () => practice.active, () =>
            [variantLabel(options.setup ?? [], new URLSearchParams(window.location.search)), options.variant?.(region)].filter(Boolean).join(", "),
        ));
        return (
            <TrainerApp trainer={trainer} onLoadingStateChange={setLoading}>
                <GameOverlay>
                    <Disclaimer />
                    <LoadingSplash state={loading} title={card.name} />
                    <AppliedToast ready={loading?.status === "ready"} />
                    <Chatbox />
                    <OverlayHud first={drillSession.card ? <DrillHud /> : null} />
                    <PracticeBanner />
                    <DrillResults boss={card.key} region={region} />
                    {options.Overlay ? <options.Overlay region={region} /> : null}
                    <DeathScreen
                        region={region}
                        boss={card.key}
                        beforeRetry={() => rollSeed(region)}
                        notes={options.deathNotes as ((region: Region) => string[]) | undefined}
                        retryFrom={() => retryFrom(options.setup ?? [], options.phaseNow ? options.phaseNow(region) : null)}
                    />
                    <KillCard />
                    <RunePouchPanel />
                    <PanelWindows />
                    <LoadoutManager
                        loadouts={loadouts}
                        open={loadoutOpen}
                        onClose={() => {
                            setLoadoutOpen(false);
                            rememberLoadout(options.loadouts);
                        }}
                    />
                </GameOverlay>
                <DefaultSidebar advancedSettings={false}>
                    <SiteHeader card={card} choices={options.setup} />
                    {options.live ? <LiveCard region={region} live={options.live} /> : null}
                    <FightButtons region={region} />
                    {options.Panel ? (
                        <div className="boss-panel">
                            <options.Panel region={region} />
                        </div>
                    ) : null}
                    <hr />
                    <GearPicker boss={card.key} ownKit={options.loadouts.length > 0} />
                    <ChoiceButton on={loadoutOpen} onClick={() => setLoadoutOpen((open) => !open)}>
                        Loadout
                    </ChoiceButton>
                    <SettingsButtons
                        practice={
                            <>
                                <SetupChoices choices={options.setup ?? []} />
                                <PracticeToggles />
                                <ShareLink region={region} />
                            </>
                        }
                    />
                    <ReplaysButton />
                    <DrillsButton
                        card={card}
                        render={(open) => (
                            <RuneScapeButton type="button" onClick={open}>
                                Drills
                            </RuneScapeButton>
                        )}
                    />
                    <GuideButton
                        card={card}
                        render={(open) => (
                            <RuneScapeButton type="button" onClick={open}>
                                Guide
                            </RuneScapeButton>
                        )}
                    />
                </DefaultSidebar>
            </TrainerApp>
        );
    }
    return { App };
}

/**
 * "New fight" rolls a new seed (where the fight has one) and starts again; "Same again" replays the exact
 * same fight. [newLabel] lets the raids say "Retry room".
 */
export function FightButtons({ region, newLabel = "New fight", other }: { region: Region; newLabel?: string; other?: React.ReactNode }) {
    const seeded = "seed" in region;
    const second = other ?? (seeded ? (
        <RuneScapeButton type="button" title="Replay this exact fight again (same seed)" onClick={() => Trainer.reset()}>
            Same again
        </RuneScapeButton>
    ) : null);
    return (
        <div className={second ? "sidebar-row fight-buttons" : "fight-buttons"}>
            <RuneScapeButton
                type="button"
                style={{ width: "100%" }}
                title={seeded ? "Start again with a new seed" : "Start again"}
                onClick={() => {
                    rollSeed(region);
                    Trainer.reset();
                }}
            >
                {newLabel}
            </RuneScapeButton>
            {second}
        </div>
    );
}

/** The death screen's "Retry from <phase>" when the fight died past its start phase, else null. */
function retryFrom(choices: SetupChoice[], now: string | null): { label: string; go: () => void } | null {
    const phase = choices.find((choice) => choice.start);
    if (!phase || now === null) return null;
    const option = phase.options.find((o) => o.value === now);
    if (!option || option.value === phase.options[0].value) return null;
    if (option.value === choiceValue(phase, new URLSearchParams(window.location.search))) return null;
    return { label: `Retry from ${option.label.toLowerCase()}`, go: () => pickChoice(phase, option.value) };
}

/** Top of every sim's sidebar: the way back to the homescreen, the fight's name, and any [choices] or gear not at their default. */
export function SiteHeader({ card, choices = [] }: { card: BossCard; choices?: SetupChoice[] }) {
    const params = new URLSearchParams(window.location.search);
    const gear = chosenSetup(card.key, params);
    const picked = choices.flatMap((choice): [string, string][] => {
        const value = choiceValue(choice, params);
        const option = choice.options.find((o) => o.value === value);
        return option && option !== choice.options[0] ? [[choice.label, option.label]] : [];
    });
    return (
        <div className="site-header">
            <a href={`index.html#${card.key}`} className="site-back">◂ All bosses</a>
            <p className="site-name">{card.name}</p>
            <p className="site-area">{card.area}</p>
            {picked.length > 0 || gear ? (
                <div className="site-picked" aria-label="Playing with">
                    {picked.map(([label, value]) => (
                        <span key={label} className="site-chip">
                            <span className="site-chip-label">{label}</span> {value}
                        </span>
                    ))}
                    {gear ? (
                        <span className="site-chip">
                            <span className="site-chip-label">Gear</span> {gear.name}
                        </span>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

export function Disclaimer() {
    return <div id="disclaimer_panel">RS Lab boss practice. Not affiliated with Jagex.<br />Game assets © Jagex.</div>;
}

export function Chatbox() {
    const lines = useSyncExternalStore(chat.subscribe, chat.snapshot, chat.snapshot);
    return (
        <div id="chatbox">
            {lines.map((line) => (
                <div key={line.id} style={{ color: line.colour ? `#${line.colour}` : "#ffffff" }}>
                    {line.text}
                </div>
            ))}
        </div>
    );
}
