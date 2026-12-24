import React, { useCallback, useEffect, useRef, useState } from "react";
import { ControlPanelController, Trainer } from "osrs-sdk";
import type { EditableSkill } from "osrs-sdk";
import { usePoll } from "../boss-kit/hooks";
import { useEscape } from "./dialogs";

const MIN_LEVEL = 1;
const MAX_LEVEL = 99;

const signed = (n: number) => (n >= 0 ? `+${n}` : String(n));
const percent = (share: number) => `${signed(Math.round(share * 1000) / 10)}%`;

/** A small steel window over the game view that leaves the fight running. */
function GameWindow({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
    const panel = useRef<HTMLDivElement>(null);
    useEscape(true, onClose);
    useEffect(() => {
        const onDown = (event: MouseEvent) => !panel.current?.contains(event.target as Node) && onClose();
        window.addEventListener("mousedown", onDown, true);
        return () => window.removeEventListener("mousedown", onDown, true);
    }, [onClose]);
    return (
        <div ref={panel} className="pouch steel" role="dialog" aria-label={title}>
            <div className="pouch-title">{title}</div>
            <button type="button" className="pouch-close" aria-label="Close" onClick={onClose}>
                ✕
            </button>
            {children}
        </div>
    );
}

function BonusList({ title, rows }: { title: string; rows: [string, string][] }) {
    return (
        <section>
            <h3>{title}</h3>
            {rows.map(([name, value]) => (
                <p key={name}>
                    {name}: <b>{value}</b>
                </p>
            ))}
        </section>
    );
}

function EquipmentStats({ onClose }: { onClose: () => void }) {
    usePoll(300);
    const bonuses = Trainer.player?.bonuses;
    if (!bonuses) return null;
    const styles = ({ stab, slash, crush, magic, range }: typeof bonuses.attack): [string, string][] => [
        ["Stab", signed(stab)],
        ["Slash", signed(slash)],
        ["Crush", signed(crush)],
        ["Magic", signed(magic)],
        ["Range", signed(range)],
    ];
    const { meleeStrength, rangedStrength, magicDamage, prayer } = bonuses.other;
    return (
        <GameWindow title="Equipment stats" onClose={onClose}>
            <div className="bonus-lists">
                <BonusList title="Attack bonus" rows={styles(bonuses.attack)} />
                <BonusList title="Defence bonus" rows={styles(bonuses.defence)} />
                <BonusList
                    title="Other bonuses"
                    rows={[
                        ["Melee STR", signed(meleeStrength)],
                        ["Ranged STR", signed(rangedStrength)],
                        ["Magic DMG", percent(magicDamage - 1)],
                        ["Prayer", signed(prayer)],
                    ]}
                />
            </div>
        </GameWindow>
    );
}

interface LevelEdit extends EditableSkill {
    setLevel: (level: number) => void;
}

function LevelWindow({ edit, onClose }: { edit: LevelEdit; onClose: () => void }) {
    const [text, setText] = useState(String(edit.level));
    const level = Number(text);
    const valid = Number.isInteger(level) && level >= MIN_LEVEL && level <= MAX_LEVEL;
    return (
        <GameWindow title={`${edit.name} level`} onClose={onClose}>
            <form
                className="level-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!valid) return;
                    edit.setLevel(level);
                    onClose();
                }}
            >
                <input
                    type="number"
                    min={MIN_LEVEL}
                    max={MAX_LEVEL}
                    aria-label={`${edit.name} level`}
                    value={text}
                    autoFocus
                    onFocus={(event) => event.currentTarget.select()}
                    // The engine's own tab keys would otherwise take the digits when they are bound to the number row.
                    onKeyDown={(event) => event.key !== "Escape" && event.stopPropagation()}
                    onChange={(event) => setText(event.currentTarget.value)}
                />
                <button type="submit" disabled={!valid}>
                    Set
                </button>
            </form>
            <p className="pouch-note">
                {MIN_LEVEL} to {MAX_LEVEL}. Saved in this browser.
            </p>
        </GameWindow>
    );
}

/** The windows the game's side panel opens: "View equipment stats" and a clicked skill's level. */
export function PanelWindows() {
    const [stats, setStats] = useState(false);
    const [edit, setEdit] = useState<LevelEdit | null>(null);
    const closeStats = useCallback(() => setStats(false), []);
    const closeEdit = useCallback(() => setEdit(null), []);
    useEffect(() => {
        const { EQUIPMENT, STATS } = ControlPanelController.controls;
        EQUIPMENT.onViewStats = () => setStats(true);
        STATS.onEditLevel = (skill, setLevel) => setEdit({ ...skill, setLevel });
        return () => {
            EQUIPMENT.onViewStats = null;
            STATS.onEditLevel = null;
        };
    }, []);
    if (edit) return <LevelWindow key={edit.name} edit={edit} onClose={closeEdit} />;
    return stats ? <EquipmentStats onClose={closeStats} /> : null;
}
