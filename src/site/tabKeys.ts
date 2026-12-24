import { ControlPanelController, Settings } from "osrs-sdk";
import { dialogOpen } from "./dialogs";
import { bind, KeyMap, parseKeys, TabId, tabFor } from "../core/keybinds";

const STORAGE_KEY = "rs-lab-keys";

const CONTROLS: Record<TabId, keyof (typeof ControlPanelController)["controls"]> = {
    combat: "COMBAT",
    skills: "STATS",
    inventory: "INVENTORY",
    equipment: "EQUIPMENT",
    prayer: "PRAYER",
    spellbook: "ANCIENTSSPELLBOOK",
    settings: "SETTINGS",
};

/** The engine's own five tab keys (its in-game Settings tab can rebind them); kept equal to ours. */
const ENGINE_KEYS: [TabId, "combat_key" | "inventory_key" | "prayer_key" | "equipment_key" | "spellbook_key"][] = [
    ["combat", "combat_key"],
    ["inventory", "inventory_key"],
    ["prayer", "prayer_key"],
    ["equipment", "equipment_key"],
    ["spellbook", "spellbook_key"],
];

let keys: KeyMap = parseKeys(readStorage());
const mirrored: Partial<Record<TabId, string>> = {};
const listeners = new Set<() => void>();

function readStorage(): string | null {
    try {
        return window.localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
}

export const tabKeys = {
    get: () => keys,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    set(next: KeyMap) {
        keys = next;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
        } catch {
            // Private windows may refuse storage; the keys still hold for this page.
        }
        mirrorToEngine();
        listeners.forEach((listener) => listener());
    },
    bind(tab: TabId, key: string | null) {
        tabKeys.set(bind(keys, tab, key));
    },
};

/**
 * The engine reads its five keys back from its own saved settings now and then, so they are written again
 * before every key press reaches its handler; otherwise an old engine key could open a different tab.
 */
function mirrorToEngine() {
    for (const [tab, setting] of ENGINE_KEYS) {
        const key = keys[tab] ?? "";
        Settings[setting] = key;
        mirrored[tab] = key;
    }
}

/** Hides the keys from the engine's handler for the key press being handled: it is meant for the open window. */
function muteEngineKeys() {
    for (const [, setting] of ENGINE_KEYS) Settings[setting] = "";
    setTimeout(mirrorToEngine, 0);
}

/** A key bound in the engine's in-game Settings tab becomes ours too. */
function adoptEngineKeys() {
    let next = keys;
    for (const [tab, setting] of ENGINE_KEYS) {
        const key = Settings[setting];
        if (key !== mirrored[tab]) next = bind(next, tab, key || null);
    }
    if (next !== keys) tabKeys.set(next);
}

function typingIn(target: EventTarget | null) {
    const element = target as HTMLElement | null;
    return !!element && (element.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(element.tagName));
}

let installed = false;

/** Tab keys for every sim page: runs before the engine's own key handler, which then agrees with it. */
export function installTabKeys() {
    if (installed) return;
    installed = true;
    const readFromStorage = Settings.readFromStorage.bind(Settings);
    Settings.readFromStorage = () => {
        readFromStorage();
        mirrorToEngine();
    };
    mirrorToEngine();
    window.addEventListener(
        "keydown",
        (event) => {
            if (Settings.is_keybinding) {
                setTimeout(adoptEngineKeys, 50);
                return;
            }
            if (dialogOpen()) {
                muteEngineKeys();
                return;
            }
            mirrorToEngine();
            if (event.ctrlKey || event.metaKey || event.altKey || typingIn(event.target)) return;
            const tab = tabFor(keys, event.key);
            if (!tab || ControlPanelController.controller.isUsingExternalUI) return;
            ControlPanelController.controller.setActiveControl(CONTROLS[tab]);
            event.preventDefault();
        },
        true,
    );
}

/** The panel image the engine draws for [tab]'s button, for the keys dialog. */
export function tabIcon(tab: TabId): string | undefined {
    return ControlPanelController.controls[CONTROLS[tab]].tabImage?.src;
}
