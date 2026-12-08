import React, { useState, useSyncExternalStore } from "react";
import { CacheRender, ControlPanelController, Settings, Trainer, TrainerInstance, TrainerLoadingState, Viewport } from "osrs-sdk";
import {
    DefaultSidebar,
    GameOverlay,
    LoadoutManager,
    RuneScapeButton,
    TrainerApp,
    TrainerLoadingSplash,
} from "osrs-sdk-react";
import { OlmRegion } from "../cox/sdk/OlmRegion";
import { TektonRegion } from "../cox/sdk/TektonRegion";
import { VasaRegion } from "../cox/sdk/VasaRegion";
import { VanguardsRegion } from "../cox/sdk/VanguardsRegion";
import { VespulaRegion } from "../cox/sdk/VespulaRegion";
import { MuttadilesRegion } from "../cox/sdk/MuttadilesRegion";
import { GuardiansRegion } from "../cox/sdk/GuardiansRegion";
import { MysticsRegion } from "../cox/sdk/MysticsRegion";
import { ShamansRegion } from "../cox/sdk/ShamansRegion";
import { IceDemonRegion } from "../cox/sdk/IceDemonRegion";
import { TightropeRegion } from "../cox/sdk/TightropeRegion";
import { CrabsRegion } from "../cox/sdk/CrabsRegion";
import { ThievingRegion } from "../cox/sdk/ThievingRegion";
import { olmLoadout, tektonLoadout, vanguardsLoadout, vasaLoadout, vespulaLoadout, muttadilesLoadout, guardiansLoadout, mysticsLoadout, shamansLoadout, iceDemonLoadout, tightropeLoadout, crabsLoadout, thievingLoadout } from "../cox/sdk/CoxLoadout";
import { chat } from "./chat";

type SeededRegion = OlmRegion | TektonRegion | VasaRegion | VanguardsRegion | VespulaRegion | MuttadilesRegion | GuardiansRegion | MysticsRegion | ShamansRegion | IceDemonRegion | TightropeRegion | CrabsRegion | ThievingRegion;

const ROOMS = {
    tekton: { title: "Tekton", loadouts: [tektonLoadout], create: () => new TektonRegion([tektonLoadout]) },
    vanguards: { title: "Vanguards", loadouts: [vanguardsLoadout], create: () => new VanguardsRegion([vanguardsLoadout]) },
    vasa: { title: "Vasa Nistirio", loadouts: [vasaLoadout], create: () => new VasaRegion([vasaLoadout]) },
    vespula: { title: "Vespula", loadouts: [vespulaLoadout], create: () => new VespulaRegion([vespulaLoadout]) },
    muttadiles: { title: "Muttadiles", loadouts: [muttadilesLoadout], create: () => new MuttadilesRegion([muttadilesLoadout]) },
    guardians: { title: "Guardians", loadouts: [guardiansLoadout], create: () => new GuardiansRegion([guardiansLoadout]) },
    mystics: { title: "Skeletal Mystics", loadouts: [mysticsLoadout], create: () => new MysticsRegion([mysticsLoadout]) },
    shamans: { title: "Lizardman Shamans", loadouts: [shamansLoadout], create: () => new ShamansRegion([shamansLoadout]) },
    iceDemon: { title: "Ice demon", loadouts: [iceDemonLoadout], create: () => new IceDemonRegion([iceDemonLoadout]) },
    tightrope: { title: "Tightrope", loadouts: [tightropeLoadout], create: () => new TightropeRegion([tightropeLoadout]) },
    crabs: { title: "Jewelled crabs", loadouts: [crabsLoadout], create: () => new CrabsRegion([crabsLoadout]) },
    thieving: { title: "Thieving", loadouts: [thievingLoadout], create: () => new ThievingRegion([thievingLoadout]) },
    olm: { title: "Great Olm", loadouts: [olmLoadout], create: () => new OlmRegion([olmLoadout]) },
} as const;

type RoomKey = keyof typeof ROOMS;

function currentRoom(): RoomKey {
    const asked = new URLSearchParams(window.location.search).get("room");
    return asked && asked in ROOMS ? (asked as RoomKey) : "olm";
}

function createTrainer() {
    CacheRender.configure(new URL("osrs-assets/manifest.json", window.location.href).href);
    Settings.readFromStorage();
    const trainer = new TrainerInstance(ROOMS[currentRoom()].create(), { readyTimer: 5 });
    (window as unknown as { simDebug: unknown }).simDebug = { trainer, Trainer, Viewport };
    return trainer;
}

function Chatbox() {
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

function openRoom(room: RoomKey) {
    const url = new URL(window.location.href);
    url.searchParams.set("room", room);
    window.location.href = url.href;
}

function Sidebar({ region, onLoadoutToggle }: { region: SeededRegion; onLoadoutToggle: () => void }) {
    const room = currentRoom();
    return (
        <div>
            <p style={{ color: "#ff981f" }}>{ROOMS[room].title} (solo)</p>
            <p style={{ color: "#9f9f9f", fontSize: 13 }}>Seed {region.seed}</p>
            <RuneScapeButton type="button" onClick={() => Trainer.reset()}>Restart</RuneScapeButton>
            <RuneScapeButton
                type="button"
                onClick={() => {
                    region.seed = (Math.random() * 2 ** 32) >>> 0;
                    Trainer.reset();
                }}
            >
                New seed
            </RuneScapeButton>
            <hr />
            <RuneScapeButton type="button" onClick={() => ControlPanelController.controller.setActiveControl("SETTINGS")}>
                Settings
            </RuneScapeButton>
            <RuneScapeButton type="button" onClick={onLoadoutToggle}>Loadout</RuneScapeButton>
            <hr />
            <p style={{ color: "#ff981f" }}>Rooms</p>
            {(Object.keys(ROOMS) as RoomKey[]).map((key) => (
                <RuneScapeButton key={key} type="button" disabled={key === room} onClick={() => openRoom(key)}>
                    {ROOMS[key].title}
                </RuneScapeButton>
            ))}
        </div>
    );
}

export function CoxApp() {
    const [trainer] = useState(createTrainer);
    const [loading, setLoading] = useState<TrainerLoadingState>();
    const [loadoutOpen, setLoadoutOpen] = useState(false);
    return (
        <TrainerApp trainer={trainer} onLoadingStateChange={setLoading}>
            <GameOverlay>
                <div id="disclaimer_panel">RS Lab raid practice. Local only.<br />All game assets are property of Jagex.</div>
                <TrainerLoadingSplash state={loading} />
                <Chatbox />
                <LoadoutManager loadouts={[...ROOMS[currentRoom()].loadouts]} open={loadoutOpen} onClose={() => setLoadoutOpen(false)} />
            </GameOverlay>
            <DefaultSidebar>
                <Sidebar region={trainer.region as SeededRegion} onLoadoutToggle={() => setLoadoutOpen((o) => !o)} />
            </DefaultSidebar>
        </TrainerApp>
    );
}
