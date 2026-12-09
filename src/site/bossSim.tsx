import React, { useState, useSyncExternalStore } from "react";
import { CacheRender, ControlPanelController, Settings, Trainer, TrainerInstance, TrainerLoadingState, Viewport } from "osrs-sdk";
import type { Loadout, Region } from "osrs-sdk";
import { DefaultSidebar, GameOverlay, LoadoutManager, RuneScapeButton, TrainerApp, TrainerLoadingSplash } from "osrs-sdk-react";
import { chat } from "../app/chat";
import type { BossCard } from "./card";
import { GEAR_TIERS } from "./gear";
import { DeathScreen } from "./DeathScreen";
import { chosenSetup, gearOf, loadoutOf, setupTitle } from "./gearCatalog";
import { KeysButton } from "./KeysPanel";
import { fightLog } from "./replay/fightLog";
import { KillCard, ReplaysButton } from "./replay/ReplayPanels";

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
}

/** Starts the engine on [region]: cache assets, saved settings, and window.simDebug for headless shots. */
export function startTrainer(region: Region) {
    CacheRender.configure(new URL(`osrs-assets/manifest.json?v=${__ASSETS_VERSION__}`, window.location.href).href);
    Settings.readFromStorage();
    const trainer = new TrainerInstance(region, { readyTimer: 5 });
    const debug = window as unknown as { simDebug?: Record<string, unknown> };
    debug.simDebug = { ...debug.simDebug, trainer, Trainer, Viewport, ControlPanelController, Settings };
    return trainer;
}

/**
 * [own] kits followed by [boss]'s gear setups (each through [adapt], e.g. to add raid tools). The address's
 * &gear=<key> makes that setup the one the engine starts with; without it, a setup picked on an earlier
 * page gives way to [own]'s first kit.
 */
export function withGear(boss: string, own: Loadout[], adapt: (loadout: Loadout) => Loadout = (loadout) => loadout): Loadout[] {
    Settings.readFromStorage();
    const gear = gearOf(boss).map((setup) => adapt(loadoutOf(setup)));
    const chosen = chosenSetup(boss, new URLSearchParams(window.location.search));
    if (chosen) Settings.set({ loadout: setupTitle(chosen), customLoadout: null });
    else if (gear.some((loadout) => loadout.name === Settings.loadout)) Settings.set({ loadout: own[0]?.name ?? "", customLoadout: null });
    return [...own, ...gear];
}

/** The sidebar's gear choice: the sim's own kit or one of [boss]'s setups by tier; picking reloads with &gear=. */
export function GearPicker({ boss }: { boss: string }) {
    const setups = gearOf(boss);
    if (setups.length === 0) return null;
    const current = new URLSearchParams(window.location.search).get("gear") ?? "";
    const pick = (key: string) => {
        const url = new URL(window.location.href);
        if (key) url.searchParams.set("gear", key);
        else url.searchParams.delete("gear");
        window.location.href = url.href;
    };
    return (
        <label className="gear-picker">
            <span>Gear</span>
            <select value={current} onChange={(event) => pick(event.currentTarget.value)}>
                <option value="">Sim kit</option>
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
            </select>
        </label>
    );
}

/** A page for one boss fight: the shared sidebar (back to the site, restart, seed, settings, keys, gear, loadout) around [options]. */
export function bossSim<R extends Region>(options: BossSimOptions<R>): SimModule {
    function App({ card }: { card: BossCard }) {
        const [loadouts] = useState(() => withGear(card.key, options.loadouts));
        const [trainer] = useState(() => startTrainer(options.create(loadouts, new URLSearchParams(window.location.search))));
        const [loading, setLoading] = useState<TrainerLoadingState>();
        const [loadoutOpen, setLoadoutOpen] = useState(false);
        const region = trainer.region as R;
        useState(() => fightLog.follow(card.key, card.name, region, options.kills as ((region: Region) => number) | undefined, options.sourceNames));
        const seeded = "seed" in region;
        return (
            <TrainerApp trainer={trainer} onLoadingStateChange={setLoading}>
                <GameOverlay>
                    <Disclaimer />
                    <TrainerLoadingSplash state={loading} />
                    <Chatbox />
                    {options.Overlay ? <options.Overlay region={region} /> : null}
                    <DeathScreen region={region} notes={options.deathNotes as ((region: Region) => string[]) | undefined} />
                    <KillCard />
                    <LoadoutManager loadouts={loadouts} open={loadoutOpen} onClose={() => setLoadoutOpen(false)} />
                </GameOverlay>
                <DefaultSidebar>
                    <SiteHeader card={card} />
                    <RuneScapeButton type="button" onClick={() => Trainer.reset()}>Restart</RuneScapeButton>
                    {seeded ? (
                        <RuneScapeButton
                            type="button"
                            onClick={() => {
                                (region as unknown as { seed: number }).seed = (Math.random() * 2 ** 32) >>> 0;
                                Trainer.reset();
                            }}
                        >
                            New seed
                        </RuneScapeButton>
                    ) : null}
                    <hr />
                    <RuneScapeButton type="button" onClick={() => ControlPanelController.controller.setActiveControl("SETTINGS")}>Settings</RuneScapeButton>
                    <KeysButton />
                    <ReplaysButton />
                    <GearPicker boss={card.key} />
                    <RuneScapeButton type="button" onClick={() => setLoadoutOpen((open) => !open)}>Loadout</RuneScapeButton>
                    {options.Panel ? (
                        <>
                            <hr />
                            <options.Panel region={region} />
                        </>
                    ) : null}
                </DefaultSidebar>
            </TrainerApp>
        );
    }
    return { App };
}

/** Top of every sim's sidebar: the way back to the homescreen and the fight's name. */
export function SiteHeader({ card }: { card: BossCard }) {
    return (
        <div className="site-header">
            <a href="index.html" className="site-back">◂ All bosses</a>
            <p style={{ color: "#ff981f", margin: "6px 0 2px" }}>{card.name}</p>
            <p style={{ color: "#9f9f9f", fontSize: 13, margin: 0 }}>{card.area}</p>
        </div>
    );
}

export function Disclaimer() {
    return <div id="disclaimer_panel">RS Lab boss practice. Local only.<br />All game assets are property of Jagex.</div>;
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
