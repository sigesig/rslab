import React from "react";
import { createRoot } from "react-dom/client";
import { Player } from "osrs-sdk";
import { chat } from "../app/chat";
import { cardOf } from "./catalog";
import type { BossCard } from "./card";
import type { SimModule } from "./bossSim";
import { gearItemsReady } from "./gearItems";
import "./specials";
import "./playerFlight";
import { installTabKeys } from "./tabKeys";
import { installCombatFeed } from "./overlays/combatFeed";
import { installOverlayFeed } from "./overlays/feed";
import { installOverlaySettings } from "./overlays/settings";
import { installPlugins } from "./plugins/runtime";
import { ErrorCard, LoadingSplash } from "./ui";
import { installAccelNotice } from "./accelNotice";

const sims = import.meta.webpackContext("../bosses", { recursive: true, regExp: /^\.\/[^/]+\/sim\.tsx$/, mode: "lazy" });

/** The sim this address asks for; addresses from before the site (?room=, ?raid=, ?toa=) were the raid sims. */
function requestedKey(params: URLSearchParams): string {
    const key = params.get("sim");
    if (key) return key;
    if (params.has("toa")) return "toa";
    const room = params.get("room");
    const toaRoom = cardOf("toa")?.rooms?.some((r) => r.query === `room=${room}`);
    return toaRoom ? "toa" : "cox";
}

function NotHere({ card, wanted }: { card?: BossCard; wanted: string }) {
    return (
        <div className="not-here">
            <p className="not-here-title">{card ? card.name : wanted}</p>
            <p>{card ? "This fight is still being built." : "No sim by that name."}</p>
            <a href="index.html">◂ All bosses</a>
        </div>
    );
}

async function main() {
    const root = document.getElementById("root");
    if (!root) throw new Error("Missing #root element");
    const params = new URLSearchParams(window.location.search);
    const key = requestedKey(params);
    const card = cardOf(key);
    document.body.dataset.sim = key;
    const path = `./${key}/sim.tsx`;
    if (!card || card.status !== "ready" || !sims.keys().includes(path)) {
        createRoot(root).render(<NotHere card={card} wanted={key} />);
        return;
    }
    document.title = `${card.name} · RS Lab boss practice`;
    installAccelNotice(params);
    installTabKeys();
    installOverlaySettings(key, params);
    installOverlayFeed();
    installCombatFeed();
    installPlugins();
    Player.gameMessage = (text) => chat.push(text);
    const view = createRoot(root);
    view.render(<LoadingSplash title={card.name} />);
    try {
        const [sim, items] = await Promise.all([sims<Promise<{ default: SimModule }>>(path).then((module) => module.default), gearItemsReady]);
        const debug = window as unknown as { simDebug?: Record<string, unknown> };
        debug.simDebug = { ...debug.simDebug, items };
        view.render(<sim.App card={card} />);
    } catch (error) {
        console.error(error);
        view.render(<ErrorCard title={card.name} detail={error instanceof Error ? error.message : String(error)} />);
    }
}

void main();
