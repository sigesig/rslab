import { PluginKey, PluginSettings, parsePlugins, serializePlugins } from "../../core/plugins";

const STORAGE_KEY = "rs-lab-plugins";

function read(): string | null {
    try {
        return window.localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
}

let current: PluginSettings = parsePlugins(typeof window === "undefined" ? null : read());
const listeners = new Set<() => void>();

/** The plugins' options (src/core/plugins.ts), saved in this browser for every sim. */
export const pluginSettings = {
    get: () => current,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    set<K extends PluginKey>(key: K, patch: Partial<PluginSettings[K]>) {
        current = { ...current, [key]: { ...current[key], ...patch } };
        try {
            window.localStorage.setItem(STORAGE_KEY, serializePlugins(current));
        } catch {
            // Private windows may refuse storage; the choice still holds for this page.
        }
        listeners.forEach((listener) => listener());
    },
};
