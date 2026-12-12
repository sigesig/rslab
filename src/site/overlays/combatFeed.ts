import { Player, Region, Settings, Trainer, Unit, Weapon, World, XpDrop, XpDropController } from "osrs-sdk";
import type { AttackBonuses, ProjectileOptions } from "osrs-sdk";
import { DpsMeter, HitRoll } from "../../core/dpsMeter";
import { TICK_MS, XP_SKILLS, XpDropQueue, XpGain, XpSkill } from "../../core/xpDrops";
import { overlayFeed } from "./feed";
import { overlaySettings } from "./settings";
import { addTakeoverRoot } from "../replay/takeover";

export interface CombatSnapshot {
    readonly version: number;
}

const meter = new DpsMeter();
const drops = new XpDropQueue();
const listeners = new Set<() => void>();
let snapshot: CombatSnapshot = { version: 0 };
let player: Player | null = null;
let pendingXp: XpGain[] = [];
let pendingHit = 0;
let changed = false;

/** The player's attacks as the engine rolls them, and the xp they earn: what the DPS panel and the xp drops show. */
export const combatFeed = {
    meter,
    get: () => snapshot,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};

function restart(next: Player) {
    player = next;
    meter.reset();
    drops.reset();
    pendingXp = [];
    pendingHit = 0;
    changed = true;
}

function publish() {
    if (!changed) return;
    changed = false;
    snapshot = { version: snapshot.version + 1 };
    listeners.forEach((listener) => listener());
}

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function targetName(to: Unit): string {
    const named = to as Unit & { mobName?: () => string };
    const name = typeof named.mobName === "function" ? named.mobName() : "";
    return name ? upperFirst(String(name).replace(/_/g, " ").toLowerCase()) : "Target";
}

function styleName(weapon: Weapon, bonuses: AttackBonuses): string {
    const type = bonuses.attackStyle ? upperFirst(String(bonuses.attackStyle)) : "";
    try {
        const button = weapon.attackStyleName?.(weapon.attackStyle());
        if (button && type && button.toLowerCase() !== type.toLowerCase()) return `${button} (${type})`;
        return button || type || "Attack";
    } catch {
        return type || "Attack";
    }
}

/**
 * The calculation behind one attack the player just made, read back from the weapon with the very bonuses the
 * engine rolled with (prayers, style, slayer helm, specials), so it shows what the sim did, not a separate
 * estimate. The fang's stabs land between 15% of max and max less 15%.
 */
function readRoll(weapon: Weapon, from: Player, to: Unit, bonuses: AttackBonuses, special: boolean): HitRoll | null {
    try {
        const attackRoll = Math.floor(weapon._attackRoll(from, to, bonuses));
        const defenceRoll = Math.floor(weapon._defenceRoll(from, to, bonuses));
        const accuracy = Math.max(0, Math.min(1, weapon._hitChance(from, to, bonuses)));
        let maxHit = Math.max(0, Math.floor(weapon._maxHit(from, to, bonuses)));
        let minHit = 0;
        if (/osmumten's fang/i.test(String(weapon.itemName)) && bonuses.attackStyle === "stab") {
            minHit = Math.floor(maxHit * 0.15);
            maxHit -= minHit;
        }
        return {
            tick: overlayFeed.get().ticks,
            weapon: upperFirst(String(weapon.itemName ?? "Weapon")),
            style: styleName(weapon, bonuses),
            target: targetName(to),
            attackRoll,
            defenceRoll,
            accuracy,
            maxHit,
            minHit,
            damage: Math.max(0, weapon.damage),
            landed: !!weapon.lastHitHit || weapon.damage > 0,
            speedTicks: from.attackSpeed,
            special,
        };
    } catch {
        return null;
    }
}

function hookAttacks() {
    const attack = Weapon.prototype.attack;
    Weapon.prototype.attack = function (this: Weapon, from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        const me = Trainer.player;
        const mine = !!me && from === me && !!to;
        const special = mine && !!me.useSpecialAttack && this.hasSpecialAttack();
        const done = attack.call(this, from, to, bonuses, options);
        if (mine && done && this.damage >= 0) {
            const roll = readRoll(this, me, to, bonuses, special);
            if (roll) {
                meter.record(roll);
                changed = true;
            }
        }
        return done;
    };
}

/**
 * The engine's xp drop box (a fixed four-row list under a 200,000,000 counter) swapped for the game's rising
 * drops. Each tick's xp becomes one drop, drawn into the game canvas so replays keep them.
 */
function hookXpDrops() {
    const controller = XpDropController.controller;
    controller.registerXpDrop = (drop: XpDrop) => {
        if (Trainer.player !== player) restart(Trainer.player);
        const skill = drop.skill as XpSkill;
        if (!XP_SKILLS.includes(skill) || !(drop.xp > 0)) return;
        pendingXp.push({ skill, xp: drop.xp });
        if (skill !== "hitpoint") pendingHit = Math.max(pendingHit, drop.damage ?? 0);
    };
    controller.tick = () => {
        if (!pendingXp.length) return;
        const settings = overlaySettings.get();
        drops.add(overlayFeed.get().ticks * TICK_MS, pendingXp, pendingHit, settings.xpGrouped);
        pendingXp = [];
        pendingHit = 0;
    };
    controller.draw = (context: CanvasRenderingContext2D, x: number, y: number, tickPercent: number) => {
        if (!Settings.displayXpDrops || Trainer.player !== player) return;
        drawDrops(context, x + 120, y, tickPercent);
    };
}

function skillImage(skill: XpSkill): HTMLImageElement | undefined {
    return XpDropController.skills.find((entry) => entry.type === skill)?.image;
}

/** White text with the game's hard black shadow, right-aligned at [right]; icons sit to the left of the number. */
function drawDrops(context: CanvasRenderingContext2D, right: number, top: number, tickPercent: number) {
    const now = (overlayFeed.get().ticks + Math.max(0, Math.min(1, tickPercent))) * TICK_MS;
    const visible = drops.visible(now);
    if (!visible.length) return;
    const scale = Settings.maxUiScale || 1;
    const fontSize = Math.round(16 * scale);
    const icon = fontSize;
    const spawnY = top + 150 * scale;
    const settings = overlaySettings.get();
    context.save();
    context.font = `${fontSize}px Stats_11`;
    context.textAlign = "right";
    context.textBaseline = "top";
    for (const { line, rise, alpha } of visible) {
        const y = Math.round(spawnY - rise * scale);
        if (y < top + 4 * scale) continue;
        context.globalAlpha = alpha;
        let x = right;
        if (settings.xpPredictedHit && line.hit > 0) {
            const hit = ` (${line.hit})`;
            shadowText(context, hit, x, y, "#ff981f");
            x -= context.measureText(hit).width;
        }
        const xp = line.xp.toLocaleString("en-US");
        shadowText(context, xp, x, y, "#ffffff");
        x -= context.measureText(xp).width + 2 * scale;
        for (let i = line.skills.length - 1; i >= 0; i--) {
            const image = skillImage(line.skills[i]);
            x -= icon;
            if (image?.complete && image.naturalWidth) context.drawImage(image, Math.round(x), y, icon, icon);
            x -= 2 * scale;
        }
    }
    context.restore();
}

function shadowText(context: CanvasRenderingContext2D, text: string, x: number, y: number, colour: string) {
    context.fillStyle = "#000000";
    context.fillText(text, x + 1, y + 1);
    context.fillStyle = colour;
    context.fillText(text, x, y);
}

let installed = false;

/** Hooks the engine once (after installOverlayFeed): every attack the player rolls and every xp drop. */
export function installCombatFeed() {
    if (installed) return;
    installed = true;
    addTakeoverRoot(() => meter);
    hookAttacks();
    hookXpDrops();
    const tickRegion = World.prototype.tickRegion;
    World.prototype.tickRegion = function (this: World, current: Region) {
        if (Trainer.player !== player) restart(Trainer.player);
        try {
            tickRegion.call(this, current);
        } finally {
            meter.flush();
            publish();
        }
    };
}

