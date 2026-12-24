import { ControlPanelController, ImageLoader, Settings, StandardSpellbookControls, Trainer } from "osrs-sdk";
import type { BaseControls, Player } from "osrs-sdk";
import { chat } from "../../../app/chat";
import { CRUMBLE_UNDEAD_RUNES } from "../../../core/runes";
import { pouchOf } from "../../../site/runePouch";
import { CrumbleUndead } from "./VorkathItems";

const ON = ImageLoader.createImage("site-sprites/spell-crumble_undead.png");
const OFF = ImageLoader.createImage("site-sprites/spell-crumble_undead-off.png");

/** Crumble Undead's slot in the standard spellbook: the 23rd spell, seven to a row. */
const SLOT = { x: 37, y: 80, size: 24 };
const CRUMBLE_LEVEL = 39;

/** The wiki's setups carry dust and chaos runes in a rune pouch. */
const canCast = (player: Player) => player.stats.magic >= CRUMBLE_LEVEL && pouchOf(player)?.has(CRUMBLE_UNDEAD_RUNES) === true;

/**
 * The magic tab for Vorkath: Crumble Undead from the standard spellbook, lit while the rune pouch holds
 * its runes. Click it, then the spawn. Only that spell is drawn; the rest of the book is not needed here.
 */
export class VorkathSpellbook extends StandardSpellbookControls {
    override get isAvailable() {
        return true;
    }

    override get keyBinding() {
        return Settings.spellbook_key;
    }

    private onSlot(x: number, y: number) {
        const px = x / Settings.controlPanelScale;
        const py = y / Settings.controlPanelScale;
        return px >= SLOT.x && px <= SLOT.x + SLOT.size && py >= SLOT.y && py <= SLOT.y + SLOT.size;
    }

    override hoverAction(x: number, y: number) {
        if (!this.onSlot(x, y)) return null;
        return [
            { text: "Cast ", fillStyle: "white" },
            { text: "Crumble Undead", fillStyle: "#00FF00" },
        ];
    }

    override panelClickDown(x: number, y: number) {
        const player = Trainer.player;
        player.manualSpellCastSelection = null as unknown as CrumbleUndead;
        if (!this.onSlot(x, y)) return;
        if (canCast(player)) player.manualSpellCastSelection = new CrumbleUndead(false);
        else if (player.stats.magic < CRUMBLE_LEVEL) chat.push(`You need a Magic level of ${CRUMBLE_LEVEL} to cast this spell.`);
        else chat.push("You do not have enough runes to cast this spell.");
    }

    override draw(context: CanvasRenderingContext2D, ctrl: ControlPanelController, x: number, y: number) {
        super.draw(context, ctrl, x, y);
        const scale = Settings.controlPanelScale;
        const player = Trainer.player;
        if (player?.manualSpellCastSelection instanceof CrumbleUndead) {
            context.fillStyle = "#D1BB7773";
            context.fillRect(x + (SLOT.x - 1) * scale, y + (SLOT.y - 1) * scale, (SLOT.size + 2) * scale, (SLOT.size + 2) * scale);
        }
        const icon = player && canCast(player) ? ON : OFF;
        if (icon.complete && icon.naturalWidth > 0) context.drawImage(icon, x + SLOT.x * scale, y + SLOT.y * scale, icon.naturalWidth * scale, icon.naturalHeight * scale);
    }
}

/** Puts the Vorkath spellbook in place of the engine's Ancients tab (desktop and mobile layouts). */
export function useVorkathSpellbook() {
    const ctrl = ControlPanelController.controller;
    const ancients = ControlPanelController.controls.ANCIENTSSPELLBOOK as BaseControls;
    const book = new VorkathSpellbook();
    for (const list of [ctrl.desktopControls, ctrl.mobileControls, ctrl.controls]) {
        const i = list?.indexOf(ancients) ?? -1;
        if (i >= 0) list[i] = book;
    }
    if (ctrl.selectedControl === ancients) ctrl.selectedControl = book;
    const debug = window as unknown as { simDebug?: Record<string, unknown> };
    debug.simDebug = { ...debug.simDebug, spellbook: book };
}
