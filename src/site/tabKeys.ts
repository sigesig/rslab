import { ControlPanelController, InputController, MapController, Settings, Trainer } from "osrs-sdk";
import { bind, bindPrayerKey, KeyMap, parseKeys, parsePrayerKeys, PrayerAction, prayerFor, PrayerKeyMap, TabId, tabFor, withoutTabKeys } from "../core/keybinds";

const STORAGE_KEY = "rs-lab-keys";
const PRAYER_STORAGE_KEY = "rs-lab-prayer-keys";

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

let keys: KeyMap = parseKeys(readStorage(STORAGE_KEY));
let prayerKeys: PrayerKeyMap = parsePrayerKeys(readStorage(PRAYER_STORAGE_KEY), keys);
const mirrored: Partial<Record<TabId, string>> = {};
const listeners = new Set<() => void>();

function readStorage(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeStorage(key: string, value: unknown) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Private windows may refuse storage; the keys still hold for this page.
    }
}

export const tabKeys = {
    get: () => keys,
    prayers: () => prayerKeys,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    set(next: KeyMap, nextPrayers: PrayerKeyMap = withoutTabKeys(prayerKeys, next)) {
        keys = next;
        prayerKeys = nextPrayers;
        writeStorage(STORAGE_KEY, keys);
        writeStorage(PRAYER_STORAGE_KEY, prayerKeys);
        mirrorToEngine();
        listeners.forEach((listener) => listener());
    },
    bind(tab: TabId, key: string | null) {
        tabKeys.set(bind(keys, tab, key));
    },
    bindPrayer(action: PrayerAction, key: string | null) {
        const next = bindPrayerKey(keys, prayerKeys, action, key);
        tabKeys.set(next.tabs, next.prayers);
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
    mirrorToEngine();
    window.addEventListener(
        "keydown",
        (event) => {
            if (Settings.is_keybinding) {
                setTimeout(adoptEngineKeys, 50);
                return;
            }
            mirrorToEngine();
            if (event.ctrlKey || event.metaKey || event.altKey || typingIn(event.target)) return;
            const prayer = prayerFor(prayerKeys, event.key);
            if (prayer) {
                if (!event.repeat) flipPrayer(prayer);
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
            const tab = tabFor(keys, event.key);
            if (!tab || ControlPanelController.controller.isUsingExternalUI) return;
            ControlPanelController.controller.setActiveControl(CONTROLS[tab]);
            event.preventDefault();
        },
        true,
    );
}

const PRAYER_NAMES: Record<Exclude<PrayerAction, "quickPrayers">, string> = {
    protectMagic: "Protect from Magic",
    protectMissiles: "Protect from Range",
    protectMelee: "Protect from Melee",
};

/** Flips a prayer the way a click on its prayer-tab icon (or the quick-prayer orb) does, tick timing included. */
function flipPrayer(action: PrayerAction) {
    const player = Trainer.player;
    if (!player || (player.currentStats.prayer ?? 0) <= 0) return;
    if (action === "quickPrayers") {
        MapController.controller.toggleQuickprayers();
        return;
    }
    const prayer = player.prayerController.findPrayerByName(PRAYER_NAMES[action]);
    if (!prayer) return;
    InputController.controller.queueClientAction(() => {
        if ((player.currentStats.prayer ?? 0) <= 0 || !prayer.toggleClient(player)) return;
        InputController.controller.queueAction(() => prayer.toggleServer(player));
    });
}

/** The panel image the engine draws for [tab]'s button, for the keys dialog. */
export function tabIcon(tab: TabId): string | undefined {
    return ControlPanelController.controls[CONTROLS[tab]].tabImage?.src;
}
