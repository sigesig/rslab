/** Side tabs a key can open, in the client's tab-bar order. */
export const TABS = ["combat", "skills", "inventory", "equipment", "prayer", "spellbook", "settings"] as const;
export type TabId = (typeof TABS)[number];

/** Which key (a KeyboardEvent.key) opens each tab; null leaves the tab without one. */
export type KeyMap = Record<TabId, string | null>;

/** The game client's default F-keys (Esc opens the inventory). */
export const OSRS_KEYS: KeyMap = {
    combat: "F1",
    skills: "F2",
    inventory: "Escape",
    equipment: "F4",
    prayer: "F5",
    spellbook: "F6",
    settings: "F10",
};

export const NUMBER_KEYS: KeyMap = {
    combat: "1",
    skills: "2",
    inventory: "3",
    equipment: "4",
    prayer: "5",
    spellbook: "6",
    settings: "7",
};

/** Keys offered in the picker: the client's own set (F1-F12, Esc) plus the number row. */
export const KEY_CHOICES: string[] = [
    ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
    "Escape",
    ..."1234567890".split(""),
];

export function keyLabel(key: string | null): string {
    if (!key) return "None";
    return key === "Escape" ? "Esc" : key.length === 1 ? key.toUpperCase() : key;
}

/** [map] with [key] on [tab]; a tab that held the same key loses it, as in the client's keybinding menu. */
export function bind(map: KeyMap, tab: TabId, key: string | null): KeyMap {
    const next = { ...map };
    if (key) for (const other of TABS) if (next[other] === key) next[other] = null;
    next[tab] = key;
    return next;
}

export function tabFor(map: KeyMap, key: string): TabId | null {
    return TABS.find((tab) => map[tab] === key) ?? null;
}

/** A saved map, read leniently: unknown tabs and non-string keys are dropped, and a key is kept on one tab only. */
export function parseKeys(saved: string | null): KeyMap {
    let raw: unknown;
    try {
        raw = saved ? JSON.parse(saved) : null;
    } catch {
        raw = null;
    }
    if (!raw || typeof raw !== "object") return { ...OSRS_KEYS };
    const values = raw as Record<string, unknown>;
    let map: KeyMap = { ...OSRS_KEYS };
    for (const tab of TABS) {
        if (!(tab in values)) continue;
        const key = values[tab];
        map = bind(map, tab, typeof key === "string" && key.length > 0 ? key : null);
    }
    return map;
}

/** Prayers a key can flip (quick-prayers flips the saved set), as RuneLite's prayer hotkey plugins offer. */
export const PRAYER_ACTIONS = ["protectMagic", "protectMissiles", "protectMelee", "quickPrayers"] as const;
export type PrayerAction = (typeof PRAYER_ACTIONS)[number];
export type PrayerKeyMap = Record<PrayerAction, string | null>;

export const NO_PRAYER_KEYS: PrayerKeyMap = { protectMagic: null, protectMissiles: null, protectMelee: null, quickPrayers: null };

/** Prayer keys may also be letters away from the camera's WASD. */
export const PRAYER_KEY_CHOICES: string[] = [...KEY_CHOICES, ..."qertfgzxcv".split("")];

const sameKey = (a: string | null, b: string) => !!a && (a.length === 1 ? a.toLowerCase() === b.toLowerCase() : a === b);

/** [key] on prayer [action]; every tab and other prayer holding it loses it, so one key does one thing. */
export function bindPrayerKey(tabs: KeyMap, prayers: PrayerKeyMap, action: PrayerAction, key: string | null): { tabs: KeyMap; prayers: PrayerKeyMap } {
    const nextTabs = { ...tabs };
    const nextPrayers = { ...prayers };
    if (key) {
        for (const tab of TABS) if (sameKey(nextTabs[tab], key)) nextTabs[tab] = null;
        for (const other of PRAYER_ACTIONS) if (sameKey(nextPrayers[other], key)) nextPrayers[other] = null;
    }
    nextPrayers[action] = key;
    return { tabs: nextTabs, prayers: nextPrayers };
}

/** [prayers] without any key a tab in [tabs] now holds. */
export function withoutTabKeys(prayers: PrayerKeyMap, tabs: KeyMap): PrayerKeyMap {
    const next = { ...prayers };
    for (const action of PRAYER_ACTIONS) if (TABS.some((tab) => tabs[tab] !== null && sameKey(next[action], tabs[tab] as string))) next[action] = null;
    return next;
}

export function prayerFor(prayers: PrayerKeyMap, key: string): PrayerAction | null {
    return PRAYER_ACTIONS.find((action) => sameKey(prayers[action], key)) ?? null;
}

/** Saved prayer keys, read leniently; a key a tab already holds is dropped. */
export function parsePrayerKeys(saved: string | null, tabs: KeyMap): PrayerKeyMap {
    let raw: unknown;
    try {
        raw = saved ? JSON.parse(saved) : null;
    } catch {
        raw = null;
    }
    let prayers = { ...NO_PRAYER_KEYS };
    if (raw && typeof raw === "object") {
        const values = raw as Record<string, unknown>;
        for (const action of PRAYER_ACTIONS) {
            const key = values[action];
            if (typeof key === "string" && key.length > 0) prayers = bindPrayerKey(tabs, prayers, action, key).prayers;
        }
    }
    return withoutTabKeys(prayers, tabs);
}
