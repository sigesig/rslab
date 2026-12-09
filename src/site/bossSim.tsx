import React, { useState, useSyncExternalStore } from "react";
import { CacheRender, ControlPanelController, Settings, Trainer, TrainerInstance, TrainerLoadingState, Viewport } from "osrs-sdk";
import type { Loadout, Region } from "osrs-sdk";
import { DefaultSidebar, GameOverlay, LoadoutManager, RuneScapeButton, TrainerApp, TrainerLoadingSplash } from "osrs-sdk-react";
import { chat } from "../app/chat";
import type { BossCard } from "./card";

/** What a src/bosses/<key>/sim.tsx exports as default: the page that plays it. */
export interface SimModule {
    App: React.ComponentType<{ card: BossCard }>;
}

export interface BossSimOptions<R extends Region> {
    /** Builds the fight. [loadouts] is undefined for the default kit; [params] is the page address. */
    create(loadouts: Loadout[] | undefined, params: URLSearchParams): R;
    /** Kits the Loadout button offers; the first is the default. */
    loadouts: Loadout[];
    /** Extra sidebar content under the buttons (phase, timers, toggles). */
    Panel?: React.ComponentType<{ region: R }>;
    /** Extra things drawn over the game view. */
    Overlay?: React.ComponentType<{ region: R }>;
}

/** Starts the engine on [region]: cache assets, saved settings, and window.simDebug for headless shots. */
export function startTrainer(region: Region) {
    CacheRender.configure(new URL("osrs-assets/manifest.json", window.location.href).href);
    Settings.readFromStorage();
    const trainer = new TrainerInstance(region, { readyTimer: 5 });
    const debug = window as unknown as { simDebug?: Record<string, unknown> };
    debug.simDebug = { ...debug.simDebug, trainer, Trainer, Viewport };
    return trainer;
}

/** A page for one boss fight: the shared sidebar (back to the site, restart, seed, settings, loadout) around [options]. */
export function bossSim<R extends Region>(options: BossSimOptions<R>): SimModule {
    function App({ card }: { card: BossCard }) {
        const [trainer] = useState(() => {
            Settings.readFromStorage();
            return startTrainer(options.create(undefined, new URLSearchParams(window.location.search)));
        });
        const [loading, setLoading] = useState<TrainerLoadingState>();
        const [loadoutOpen, setLoadoutOpen] = useState(false);
        const region = trainer.region as R;
        const seeded = "seed" in region;
        return (
            <TrainerApp trainer={trainer} onLoadingStateChange={setLoading}>
                <GameOverlay>
                    <Disclaimer />
                    <TrainerLoadingSplash state={loading} />
                    <Chatbox />
                    {options.Overlay ? <options.Overlay region={region} /> : null}
                    <LoadoutManager loadouts={options.loadouts} open={loadoutOpen} onClose={() => setLoadoutOpen(false)} />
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
