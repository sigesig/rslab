import React, { useState, useSyncExternalStore } from "react";
import { PLUGIN_DEFAULTS, PluginKey, PluginSettings, splitNames } from "../../core/plugins";
import { Switch } from "../overlays/OverlaysPanel";
import { pluginSettings } from "./settings";

type Options<K extends PluginKey> = PluginSettings[K];
type BoolOption<K extends PluginKey> = { [O in keyof Options<K>]: Options<K>[O] extends boolean ? O : never }[keyof Options<K>];
type NumberOption<K extends PluginKey> = { [O in keyof Options<K>]: Options<K>[O] extends number ? O : never }[keyof Options<K>];
type TextOption<K extends PluginKey> = { [O in keyof Options<K>]: Options<K>[O] extends string ? O : never }[keyof Options<K>];

function usePlugins() {
    return useSyncExternalStore(pluginSettings.subscribe, pluginSettings.get, pluginSettings.get);
}

function Check<K extends PluginKey>({ plugin, option, label, hint }: { plugin: K; option: BoolOption<K>; label: string; hint?: string }) {
    const value = usePlugins()[plugin][option] as boolean;
    return (
        <label className="plg-option" title={hint}>
            <input type="checkbox" checked={value} onChange={() => pluginSettings.set(plugin, { [option]: !value } as Partial<Options<K>>)} />
            <span>{label}</span>
        </label>
    );
}

function NumberField<K extends PluginKey>({ plugin, option, label, min, max, hint }: { plugin: K; option: NumberOption<K>; label: string; min: number; max: number; hint?: string }) {
    const value = usePlugins()[plugin][option] as number;
    return (
        <label className="plg-option" title={hint}>
            <span>{label}</span>
            <input
                type="number"
                className="plg-number"
                min={min}
                max={max}
                value={value}
                onChange={(event) => {
                    const next = Number(event.currentTarget.value);
                    if (Number.isFinite(next)) pluginSettings.set(plugin, { [option]: Math.min(max, Math.max(min, Math.round(next))) } as Partial<Options<K>>);
                }}
            />
        </label>
    );
}

function Colour<K extends PluginKey>({ plugin, option, label }: { plugin: K; option: TextOption<K>; label: string }) {
    const value = usePlugins()[plugin][option] as string;
    return (
        <label className="plg-option">
            <span>{label}</span>
            <input type="color" className="ovl-colour" value={value} onChange={(event) => pluginSettings.set(plugin, { [option]: event.currentTarget.value } as Partial<Options<K>>)} />
        </label>
    );
}

function TextList<K extends PluginKey>({ plugin, option, label, rows, placeholder }: { plugin: K; option: TextOption<K>; label: string; rows: number; placeholder: string }) {
    const value = usePlugins()[plugin][option] as string;
    return (
        <label className="plg-option plg-text">
            <span>{label}</span>
            <textarea
                className="ovl-import"
                rows={rows}
                spellCheck={false}
                placeholder={placeholder}
                value={value}
                onChange={(event) => pluginSettings.set(plugin, { [option]: event.currentTarget.value } as Partial<Options<K>>)}
            />
        </label>
    );
}

/** One row of RuneLite's plugin list: name, a cog that opens its options, and its On/Off switch. */
function Plugin({ plugin, name, about, children }: { plugin: PluginKey; name: string; about: string; children: React.ReactNode }) {
    const on = usePlugins()[plugin].on;
    const [open, setOpen] = useState(false);
    const modified = JSON.stringify({ ...pluginSettings.get()[plugin], on: false }) !== JSON.stringify({ ...PLUGIN_DEFAULTS[plugin], on: false });
    return (
        <div className={`plg${open ? " open" : ""}`} data-setting={`${name} ${about} plugin`}>
            <div className={`ovl-row plg-row${on ? " on" : ""}`} title={about}>
                <Switch on={on} label={name} onChange={(next) => pluginSettings.set(plugin, { on: next })} />
                <span onClick={() => setOpen(!open)}>
                    {name}
                    <small className="ovl-pack-hint">{about}</small>
                </span>
                <button type="button" className={`plg-cog${open ? " on" : ""}`} aria-expanded={open} aria-label={`${name} options`} title="Options" onClick={() => setOpen(!open)}>
                    ⚙
                </button>
            </div>
            {open ? (
                <div className="plg-options">
                    {children}
                    <button type="button" className="plg-reset" disabled={!modified} onClick={() => pluginSettings.set(plugin, { ...PLUGIN_DEFAULTS[plugin], on } as Partial<PluginSettings[typeof plugin]>)}>
                        Reset options
                    </button>
                </div>
            ) : null}
        </div>
    );
}

function TaggedCount() {
    const count = splitNames(usePlugins().npcIndicators.names).length;
    return <p className="tab-keys-note">{count ? `${count} ${count === 1 ? "name" : "names"} listed. ` : ""}Shift + right-click an NPC for Tag / Un-tag.</p>;
}

/** The Plugins tab: RuneLite core and plugin-hub plugins the real client has, each off until switched on. */
export function PluginsBody() {
    return (
        <>
            <fieldset className="ovl-section plg-list">
                <legend>Plugins</legend>
                <Plugin plugin="npcIndicators" name="NPC Indicators" about="Highlight NPCs you name or tag">
                    <TextList plugin="npcIndicators" option="names" label="NPCs to highlight" rows={2} placeholder="Vorkath,Zombified Spawn,*crab*" />
                    <TaggedCount />
                    <Check plugin="npcIndicators" option="tile" label="Highlight tile" hint="The tile the NPC is drawn on, moving with it" />
                    <Check plugin="npcIndicators" option="trueTile" label="Highlight true tile" hint="The tile the game has the NPC on, ahead of its walk" />
                    <Check plugin="npcIndicators" option="southWestTrueTile" label="Highlight south west true tile" hint="Only the NPC's south-west true tile" />
                    <Colour plugin="npcIndicators" option="colour" label="Highlight color" />
                    <Check plugin="npcIndicators" option="menuNames" label="Highlight menu names" hint="The NPC's name in menus and hover text takes the highlight colour" />
                    <Check plugin="npcIndicators" option="ignoreDead" label="Ignore dead NPCs" hint="No highlight once an NPC is dying" />
                </Plugin>
                <Plugin plugin="entityHider" name="Entity Hider" about="Hide dead NPCs">
                    <Check plugin="entityHider" option="hideDeadNpcs" label="Hide dead NPCs" hint="Stop drawing an NPC from the start of its death animation; it can't be clicked either" />
                </Plugin>
                <Plugin plugin="attackTimer" name="Attack Timer Metronome" about="Ticks until your next attack, over your head">
                    <Check plugin="attackTimer" option="showTick" label="Show attack cooldown ticks" />
                    <Colour plugin="attackTimer" option="colour" label="Tick number color" />
                    <Colour plugin="attackTimer" option="lastColour" label="Last tick color" />
                    <NumberField plugin="attackTimer" option="fontSize" label="Font size" min={8} max={40} />
                    <Check plugin="attackTimer" option="zeroBased" label="Zero-based tick count" hint="Count down to 0 instead of 1" />
                    <Check plugin="attackTimer" option="showLostTicks" label="Show lost attack ticks" hint="After your cooldown ends, count the ticks you could have attacked but didn't, in red" />
                    <NumberField plugin="attackTimer" option="maxLostTicks" label="Maximum lost ticks" min={0} max={10} />
                    <Colour plugin="attackTimer" option="lostColour" label="Lost tick color" />
                    <Check plugin="attackTimer" option="showBar" label="Show attack bar" hint="A bar over your head that drains until you can attack" />
                </Plugin>
                <Plugin plugin="menuSwaps" name="Custom Menu Swaps" about="Choose what left-click does">
                    <TextList plugin="menuSwaps" option="rules" label="Custom swaps" rows={4} placeholder={"walk here,,attack,*spawn*\nattack,vorkath"} />
                    <p className="tab-keys-note">
                        One rule per line: option,target[,top option[,top target]]. * matches anything; later lines win. Same format as the plugin, so your own rules paste in.
                    </p>
                </Plugin>
                <Plugin plugin="antiDrag" name="Anti Drag" about="Stop inventory items moving on a quick click">
                    <NumberField plugin="antiDrag" option="delay" label="Drag delay (client ticks)" min={1} max={100} hint="20 ms each; 30 is one game tick" />
                    <Check plugin="antiDrag" option="onShiftOnly" label="On shift only" hint="Only hold items while Shift is down" />
                    <Check plugin="antiDrag" option="disableOnCtrl" label="Disable on control pressed" />
                </Plugin>
            </fieldset>
            <p className="tab-keys-note">
                Only plugins the real RuneLite client has, with its option names and defaults. Saved in this browser for every boss.
            </p>
        </>
    );
}
