import React from "react";
import { GEAR_TIERS, GearSetup, GearSlot } from "./gear";
import { POUCH_CAPACITY } from "../core/runes";
import { gearItem, iconOf } from "./gearCatalog";

/** The equipment tab's layout: three columns, empty cells are null. */
const WORN_LAYOUT: (GearSlot | null)[] = [null, "head", null, "cape", "neck", "ammo", "weapon", "body", "shield", null, "legs", null, "hands", "feet", "ring"];

/** The equipment tab's empty-slot silhouette for each slot (site-sprites/worn-*.png). */
const SILHOUETTES: Record<GearSlot, string> = {
    head: "head",
    cape: "cape",
    neck: "neck",
    ammo: "ammunition",
    weapon: "weapon",
    body: "torso",
    shield: "shield",
    legs: "legs",
    hands: "hands",
    feet: "feet",
    ring: "ring",
};

/** A setup item's hover text: the wiki's name, and the item the sim plays it as when the cache is older. */
function label(name: string): string {
    const item = gearItem(name);
    return item.name.toLowerCase() === name.toLowerCase() ? item.name : `${name} (sim: ${item.name})`;
}

/** An inventory item's hover text; a rune pouch also lists what the setup keeps in it. */
function packLabel(setup: GearSetup, name: string): string {
    if (!POUCH_CAPACITY[name.toLowerCase()] || !setup.pouch) return label(name);
    const runes = setup.pouch.map((rune) => (Array.isArray(rune) ? rune[0] : rune));
    return `${label(name)}: ${runes.length > 0 ? runes.join(", ") : "empty"}`;
}

/** The hover box's text (src/site/hoverTip.ts): the item's name, then what the sim plays it as or what a rune pouch holds. */
function tipOf(text: string): { "data-tip": string; "data-tip-hint"?: string } {
    const split = text.match(/^(.*?)(?: \((sim: .*)\)|: (.*))$/);
    return split ? { "data-tip": split[1], "data-tip-hint": split[2] ?? split[3] } : { "data-tip": text };
}

const wikiUrl = (source: string) => `https://oldschool.runescape.wiki/w/${encodeURI(source.replace(/ /g, "_"))}`;

/** A boss's gear setups by budget: tier tabs, the setups of the tier, and the chosen one as the game's equipment and inventory. */
export function GearPanel({ setups, chosen, onChoose, builder }: { setups: GearSetup[]; chosen: GearSetup; onChoose: (setup: GearSetup) => void; builder?: string }) {
    const ofTier = setups.filter((setup) => setup.tier === chosen.tier);
    return (
        <div className="gear">
            <div className="gear-head">
                <span className="gear-label">Gear</span>
                <nav className="gear-tiers">
                    {GEAR_TIERS.map(({ tier, label }) => {
                        const first = setups.find((setup) => setup.tier === tier);
                        return (
                            <button
                                key={tier}
                                type="button"
                                className={`gear-tier ${tier === chosen.tier ? "gear-tier-on" : ""}`}
                                disabled={!first}
                                onClick={() => first && tier !== chosen.tier && onChoose(first)}
                            >
                                {label}
                            </button>
                        );
                    })}
                </nav>
            </div>
            <div className="gear-body well">
                <div className="gear-side">
                    <ul className="gear-setups">
                        {ofTier.map((setup) => (
                            <li key={setup.key}>
                                <button type="button" aria-pressed={setup === chosen} className={`gear-setup ${setup === chosen ? "gear-setup-on" : ""}`} onClick={() => onChoose(setup)}>
                                    {setup.name}
                                </button>
                            </li>
                        ))}
                    </ul>
                    <WornStats setup={chosen} />
                    <div className="gear-links">
                        {builder ? (
                            <a className="gear-build" href={builder}>
                                Change it in the builder ▸
                            </a>
                        ) : null}
                        {chosen.source ? (
                            <a className="gear-source" href={wikiUrl(chosen.source)} target="_blank" rel="noreferrer">
                                From the OSRS Wiki
                            </a>
                        ) : null}
                    </div>
                </div>
                <div className="gear-worn" aria-label="Worn equipment">
                    {WORN_LAYOUT.map((slot, i) => (slot ? <WornSlot key={slot} slot={slot} name={chosen.worn[slot]} /> : <span key={`gap${i}`} />))}
                </div>
                <div className="gear-pack" aria-label="Inventory">
                    {Array.from({ length: 28 }, (_, i) => chosen.inventory[i] ?? null).map((name, i) => (
                        <span key={i} className="gear-cell" {...(name ? tipOf(packLabel(chosen, name)) : {})}>
                            {name ? <img src={iconOf(gearItem(name).id)} alt={name} /> : null}
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** The equipment tab's totals that tell budgets apart: strength bonuses, magic damage and prayer. */
function WornStats({ setup }: { setup: GearSetup }) {
    const worn = Object.values(setup.worn).map((name) => gearItem(name as string));
    const sum = (of: (item: (typeof worn)[number]) => number) => worn.reduce((total, item) => total + of(item), 0);
    const rows: [string, string][] = [
        ["Melee strength", `+${sum((item) => item.meleeStrength)}`],
        ["Ranged strength", `+${sum((item) => item.rangedStrength)}`],
        ["Magic damage", `+${Math.round(sum((item) => item.magicDamage) * 100)}%`],
        ["Prayer", `+${sum((item) => item.prayer)}`],
    ];
    return (
        <dl className="gear-stats">
            {rows.map(([name, value]) => (
                <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                </div>
            ))}
        </dl>
    );
}

function WornSlot({ slot, name }: { slot: GearSlot; name?: string }) {
    const item = name ? gearItem(name) : null;
    return (
        <span className="gear-slot" {...(item && name ? tipOf(label(name)) : {})}>
            {item && name ? (
                <img src={iconOf(item.id)} alt={name} />
            ) : (
                <img className="gear-empty" src={`site-sprites/worn-${SILHOUETTES[slot]}.png`} alt="" />
            )}
        </span>
    );
}
