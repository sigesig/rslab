import { ClickController, ContextMenu, InputController, Mob, Player, Region, Settings, TileMarker, TileMarkerModel, Trainer, Viewport, World } from "osrs-sdk";
import type { MenuOption, UILayerProjector } from "osrs-sdk";
import { attackTimerLabel, dragDelay, npcNameMatcher, toggleNpcTag } from "../../core/plugins";
import { findCustomMenuSwapIndex, menuEntryParts, parseCustomMenuSwaps } from "../../core/menuSwaps";
import type { CustomMenuSwap } from "../../core/menuSwaps";
import { pluginSettings } from "./settings";
import { addTakeoverRoot, addTakeoverSlot } from "../replay/takeover";

type HighlightStyle = "tile" | "trueTile" | "southWestTrueTile";

const WALK = Symbol("plugins-walk-here");
type PluginMenuOption = MenuOption & { [WALK]?: true };

interface ClickInternals {
    contextActionsFor(region: Region, mobs: Mob[], players: Player[], groundItems: unknown[], x: number, y: number): PluginMenuOption[];
    getClickedOn(e: MouseEvent, world: World, region: Region): { mobs: Mob[]; players: Player[]; groundItems: unknown[]; x: number; y: number } | null | undefined;
    clickDown(e: MouseEvent): void;
    rightClickDown(e: MouseEvent): void;
    redClick(): void;
    yellowClick(): void;
    playerWalkClick(x: number, y: number): void;
}

function isDead(mob: Mob): boolean {
    return mob.dying > -1 || mob.currentStats.hitpoint <= 0;
}

let matcherSource = "";
let matcher: (name: string) => boolean = () => false;

function tagged(mob: Mob): boolean {
    const { names } = pluginSettings.get().npcIndicators;
    if (names !== matcherSource) {
        matcherSource = names;
        matcher = npcNameMatcher(names);
    }
    return matcher(mob.mobName());
}

function highlighted(mob: Mob): boolean {
    const settings = pluginSettings.get().npcIndicators;
    return settings.on && tagged(mob) && !(settings.ignoreDead && isDead(mob));
}

const HIGHLIGHT_RENDER_ORDER = 350;

/** One NPC Indicators outline: a tile marker that follows its npc, drawn by the engine like any marked tile. */
class NpcHighlight extends TileMarker {
    constructor(readonly mob: Mob, readonly style: HighlightStyle) {
        super(mob.region, { ...mob.location }, pluginSettings.get().npcIndicators.colour, style === "southWestTrueTile" ? 1 : mob.size, false);
    }

    override get color() {
        return pluginSettings.get().npcIndicators.colour;
    }

    /** Over the engine's own NPC tiles and true tiles, under the hovered tile, as RuneLite paints its overlays. */
    override create3dModel() {
        return TileMarkerModel.forRenderable(this, HIGHLIGHT_RENDER_ORDER);
    }

    override get selectable() {
        return false;
    }

    override getPerceivedLocation(tickPercent: number) {
        if (this.style === "tile") return this.mob.getPerceivedLocation(tickPercent);
        const { x, y } = this.mob.location;
        this.location = this.style === "trueTile" ? { x, y } : { x, y: y - this.mob.size + 1 };
        return super.getPerceivedLocation(tickPercent);
    }

    override visible() {
        return this.mob.visible() && highlighted(this.mob);
    }
}

const highlights = new Map<Mob, NpcHighlight[]>();
let highlightStyles = "";

function wantedStyles(): HighlightStyle[] {
    const settings = pluginSettings.get().npcIndicators;
    const styles: HighlightStyle[] = [];
    if (settings.tile) styles.push("tile");
    if (settings.trueTile) styles.push("trueTile");
    if (settings.southWestTrueTile) styles.push("southWestTrueTile");
    return styles;
}

function dropHighlights(mob: Mob) {
    highlights.get(mob)?.forEach((marker) => marker.region.removeEntity(marker));
    highlights.delete(mob);
}

/** Puts an outline under every highlighted npc in the player's region and takes it off the rest. */
function syncHighlights() {
    const region = Trainer.player?.region;
    const styles = wantedStyles();
    const styleKey = styles.join();
    const wanted = new Set<Mob>();
    if (region && styles.length) region.mobs.forEach((mob) => highlighted(mob) && wanted.add(mob));
    for (const [mob, markers] of highlights) {
        const lost = markers.some((marker) => !marker.region.entities.includes(marker));
        if (!wanted.has(mob) || styleKey !== highlightStyles || lost) dropHighlights(mob);
    }
    highlightStyles = styleKey;
    wanted.forEach((mob) => {
        if (highlights.has(mob)) return;
        const markers = styles.map((style) => new NpcHighlight(mob, style));
        markers.forEach((marker) => mob.region.addEntity(marker));
        highlights.set(mob, markers);
    });
}

let swapSource: string | null = null;
let swaps: CustomMenuSwap[] = [];

function activeSwaps(): CustomMenuSwap[] {
    const settings = pluginSettings.get().menuSwaps;
    if (!settings.on) return [];
    if (settings.rules !== swapSource) {
        swapSource = settings.rules;
        swaps = parseCustomMenuSwaps(settings.rules);
    }
    return swaps;
}

function walkHere(controller: ClickInternals, x: number, y: number): PluginMenuOption {
    return {
        text: [{ text: "Walk Here", fillStyle: "white" }],
        action: () => {
            controller.yellowClick();
            Trainer.player.showTargetMarker({ x: Math.floor(x), y: Math.floor(y) });
            InputController.controller.queueAction(() => controller.playerWalkClick(x, y));
        },
        [WALK]: true,
    };
}

/** NPC Indicators' "Name" menu style: the npc's name in its highlight colour wherever a menu line names it. */
function recolourNames(options: PluginMenuOption[], mobs: Mob[]): PluginMenuOption[] {
    const settings = pluginSettings.get().npcIndicators;
    if (!settings.on || !settings.menuNames) return options;
    const names = new Set(mobs.filter((mob) => highlighted(mob)).map((mob) => mob.mobName()));
    if (!names.size) return options;
    return options.map((option) =>
        option.text.some((block) => names.has(block.text)) ? { ...option, text: option.text.map((block) => (names.has(block.text) ? { ...block, fillStyle: settings.colour } : block)) } : option,
    );
}

function tagOptions(mobs: Mob[]): PluginMenuOption[] {
    const seen = new Set<string>();
    return mobs.flatMap((mob) => {
        const name = mob.mobName();
        if (seen.has(name)) return [];
        seen.add(name);
        return [
            {
                text: [
                    { text: tagged(mob) ? "Un-tag " : "Tag ", fillStyle: "white" },
                    { text: name, fillStyle: "yellow" },
                ],
                action: () => {
                    const settings = pluginSettings.get().npcIndicators;
                    pluginSettings.set("npcIndicators", { names: toggleNpcTag(settings.names, name) });
                },
            },
        ];
    });
}

let leftClick: MouseEvent | null = null;
let rightClickShift = false;
let swappedTop = false;

function installMenus() {
    const proto = ClickController.prototype as unknown as ClickInternals;

    const contextActionsFor = proto.contextActionsFor;
    proto.contextActionsFor = function (this: ClickInternals, region, mobs, players, groundItems, x, y) {
        let options = recolourNames(contextActionsFor.call(this, region, mobs, players, groundItems, x, y), mobs);
        if (rightClickShift && pluginSettings.get().npcIndicators.on) options = options.concat(tagOptions(mobs.filter((mob) => mob.visible())));
        swappedTop = false;
        const rules = activeSwaps();
        if (rules.length && options.length) {
            const entries = [...options, walkHere(this, x, y)];
            const index = findCustomMenuSwapIndex(
                entries.map((entry) => menuEntryParts(entry.text)),
                rules,
            );
            if (index > 0) {
                swappedTop = true;
                const chosen = entries[index];
                options = [chosen, ...options.filter((option) => option !== chosen)];
            }
        }
        return options;
    };

    const getClickedOn = proto.getClickedOn;
    proto.getClickedOn = function (this: ClickInternals, e, world, region) {
        const hit = getClickedOn.call(this, e, world, region);
        if (!hit || e !== leftClick || !activeSwaps().length) return hit;
        const options = this.contextActionsFor(region, hit.mobs, hit.players, hit.groundItems, hit.x, hit.y);
        if (!swappedTop) return hit;
        Trainer.player.interruptCombat();
        if (!options[0][WALK]) this.redClick();
        options[0].action();
        Viewport.viewport.contextMenu.setInactive();
        return null;
    };

    const clickDown = proto.clickDown;
    proto.clickDown = function (this: ClickInternals, e) {
        leftClick = e.button === 0 && !e.shiftKey ? e : null;
        try {
            clickDown.call(this, e);
        } finally {
            leftClick = null;
        }
    };

    const rightClickDown = proto.rightClickDown;
    proto.rightClickDown = function (this: ClickInternals, e) {
        rightClickShift = e.shiftKey;
        try {
            rightClickDown.call(this, e);
        } finally {
            rightClickShift = false;
        }
    };

    const setMenuOptions = ContextMenu.prototype.setMenuOptions;
    ContextMenu.prototype.setMenuOptions = function (this: ContextMenu, options: PluginMenuOption[]) {
        const swappedWalk = options[0]?.[WALK];
        setMenuOptions.call(this, swappedWalk ? options.filter((option, index) => index === 0 || option.text[0]?.text !== "Walk Here") : options);
    };
}

let lostTicks = 0;
let trackingLost = false;
let timerPlayer: Player | null = null;

function tickAttackTimer() {
    const me = Trainer.player;
    if (!me) return;
    if (me !== timerPlayer) {
        timerPlayer = me;
        trackingLost = false;
        lostTicks = 0;
    }
    const settings = pluginSettings.get().attackTimer;
    if (me.attackDelay > 0) {
        trackingLost = true;
        lostTicks = 0;
    } else if (trackingLost) {
        lostTicks++;
        if (lostTicks > settings.maxLostTicks) {
            trackingLost = false;
            lostTicks = 0;
        }
    }
}

function drawAttackTimer(player: Player, projector: UILayerProjector, context: OffscreenCanvasRenderingContext2D) {
    const settings = pluginSettings.get().attackTimer;
    if (!settings.on || player !== Trainer.player || player.dying > -1 || !projector.visible) return;
    const head = projector.atHeight(projector.logicalHeight);
    context.save();
    if (settings.showTick) {
        const label = attackTimerLabel(player.attackDelay, lostTicks, settings);
        if (label) {
            context.font = `${settings.fontSize}px OSRS`;
            context.textAlign = "center";
            context.textBaseline = "bottom";
            const y = head.y - 44;
            context.fillStyle = "black";
            context.fillText(label.text, head.x + 1, y + 1);
            context.fillStyle = label.kind === "lost" ? settings.lostColour : label.kind === "last" ? settings.lastColour : settings.colour;
            context.fillText(label.text, head.x, y);
        }
    }
    if (settings.showBar && player.attackDelay > 0) {
        const speed = Math.max(player.attackSpeed, player.attackDelay);
        const width = 30;
        const x = Math.round(head.x - width / 2);
        const y = Math.round(head.y - 40);
        context.fillStyle = "black";
        context.fillRect(x - 1, y - 1, width + 2, 7);
        context.fillStyle = settings.colour;
        context.fillRect(x, y, Math.round((width * player.attackDelay) / speed), 5);
    }
    context.restore();
}

function installAttackTimer() {
    const drawUILayer = Player.prototype.drawUILayer;
    Player.prototype.drawUILayer = function (this: Player, tickPercent, projector, context, scale) {
        drawUILayer.call(this, tickPercent, projector, context, scale);
        drawAttackTimer(this, projector, context);
    };
}

const keys = { shift: false, ctrl: false };

function applyDragDelay() {
    Settings.antiDrag = dragDelay(pluginSettings.get().antiDrag, keys);
}

function installAntiDrag() {
    const track = (event: KeyboardEvent | MouseEvent) => {
        keys.shift = event.shiftKey;
        keys.ctrl = event.ctrlKey;
        applyDragDelay();
    };
    window.addEventListener("keydown", track, true);
    window.addEventListener("keyup", track, true);
    window.addEventListener("mousedown", track, true);
    window.addEventListener("blur", () => {
        keys.shift = keys.ctrl = false;
        applyDragDelay();
    });
}

function applyEntityHider() {
    const settings = pluginSettings.get().entityHider;
    Settings.hideDeadNpcs = settings.on && settings.hideDeadNpcs;
}

let installed = false;

/**
 * Hooks the engine once for the plugins panel. Everything is presentation or input, like RuneLite: menus, outlines,
 * text over the player, the inventory's drag delay and which npcs are drawn; no fight logic changes.
 */
export function installPlugins() {
    if (installed) return;
    installed = true;
    installMenus();
    installAttackTimer();
    installAntiDrag();
    addTakeoverRoot(() => highlights);
    addTakeoverSlot({
        get: () => Object.freeze([lostTicks, trackingLost, timerPlayer] as const),
        set: (value) => {
            [lostTicks, trackingLost, timerPlayer] = value as readonly [number, boolean, Player | null];
        },
    });
    const tickRegion = World.prototype.tickRegion;
    World.prototype.tickRegion = function (this: World, current: Region) {
        tickRegion.call(this, current);
        if (current === Trainer.player?.region) {
            tickAttackTimer();
            syncHighlights();
        }
    };
    const readFromStorage = Settings.readFromStorage.bind(Settings);
    Settings.readFromStorage = () => {
        readFromStorage();
        applyEntityHider();
        applyDragDelay();
    };
    pluginSettings.subscribe(() => {
        applyEntityHider();
        applyDragDelay();
        syncHighlights();
    });
    applyEntityHider();
    applyDragDelay();
    const debug = window as unknown as { simDebug?: Record<string, unknown> };
    debug.simDebug = { ...debug.simDebug, plugins: pluginSettings };
}

