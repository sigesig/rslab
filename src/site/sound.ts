import { AttackStylesController, Settings, SoundCache, Weapon } from "osrs-sdk";
import { WEAPON_SOUNDS } from "../generated/weapon-sounds";

const STORAGE_KEY = "rs-lab-sound";

/** Volume in percent per channel; 0 mutes it. Kept in the browser for every boss. */
export interface SoundLevels {
    effects: number;
    area: number;
}

/** Sounds are on at first visit (the engine's own default is off, which is why the sims used to be silent). */
const DEFAULTS: SoundLevels = { effects: 60, area: 60 };

const listeners = new Set<() => void>();
let levels: SoundLevels = load();

function clamp(value: unknown, fallback: number) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : fallback;
}

function load(): SoundLevels {
    try {
        const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
        if (saved && typeof saved === "object") return { effects: clamp(saved.effects, DEFAULTS.effects), area: clamp(saved.area, DEFAULTS.area) };
    } catch {
        // Unreadable or refused storage: start from the defaults.
    }
    return { ...DEFAULTS };
}

/**
 * Gains follow a square curve so the low half of the slider stays usable, the way the game client's own
 * sliders feel; the engine's on/off flags follow whether a level is above zero.
 */
function apply() {
    SoundCache.effectGain = (levels.effects / 100) ** 2 * 3;
    SoundCache.areaGain = (levels.area / 100) ** 2 * 3;
    const playsAudio = levels.effects > 0;
    const playsAreaAudio = levels.area > 0;
    if (Settings.playsAudio !== playsAudio || Settings.playsAreaAudio !== playsAreaAudio) Settings.set({ playsAudio, playsAreaAudio });
}

/** The engine's in-game Settings tab toggles sound on and off; a toggle there moves our level to 0 or back. */
function adoptEngineToggles() {
    const next = { ...levels };
    if (!Settings.playsAudio && levels.effects > 0) next.effects = 0;
    if (Settings.playsAudio && levels.effects === 0) next.effects = DEFAULTS.effects;
    if (!Settings.playsAreaAudio && levels.area > 0) next.area = 0;
    if (Settings.playsAreaAudio && levels.area === 0) next.area = DEFAULTS.area;
    if (next.effects !== levels.effects || next.area !== levels.area) soundLevels.set(next);
}

export const soundLevels = {
    get: () => levels,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    set(next: SoundLevels) {
        levels = { effects: clamp(next.effects, 0), area: clamp(next.area, 0) };
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(levels));
        } catch {
            // Private windows may refuse storage; the levels still hold for this page.
        }
        apply();
        listeners.forEach((listener) => listener());
    },
};

let installed = false;

/**
 * Called after the engine has read its saved settings: applies our levels, then keeps following the engine's
 * own sound toggles. Safe to call more than once.
 */
export function installSound() {
    apply();
    if (installed) return;
    installed = true;
    Weapon.defaultAttackSound = weaponAttackSound;
    let syncing = false;
    Settings.subscribe(() => {
        if (syncing) return;
        syncing = true;
        try {
            adoptEngineToggles();
        } finally {
            syncing = false;
        }
    });
}

/**
 * The attack sound the game plays for a worn weapon: its attack_sound param for the chosen stance (styles in
 * combat-tab order; ranged's third style is stance 4), else its first one. Mob weapons have no item id.
 */
export function weaponAttackSound(weapon: Weapon): number | null {
    const id = weapon.cacheItemId;
    const stances = typeof id === "number" ? WEAPON_SOUNDS[id] : undefined;
    if (!stances) return null;
    const styles = Object.keys(AttackStylesController.attackStyleImageMap[weapon.attackStyleCategory()] ?? {});
    const index = styles.indexOf(String(weapon.attackStyle()));
    const stance = index === 2 && stances[2] === 0 ? stances[3] : stances[index] ?? 0;
    return stance || stances.find((sound) => sound > 0) || null;
}
