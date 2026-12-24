import React from "react";
import { Modal, RuneScapeButton, RuneScapePanel, useSettingsStore } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { setParam, usePoll } from "../../boss-kit/hooks";
import { colosseumLoadout, wavesLoadout } from "./ColosseumLoadout";
import { colosseumSettings, ColosseumSettingsState } from "./ColosseumSettings";
import { MODIFIERS, MODIFIER_KEYS, ModifierKey, decodeLevels, encodeLevels, level, modifierGlory } from "./modifiers";
import { FINAL_WAVE, REINFORCEMENT_TICKS, WAVES, reinforcementsOf } from "./run";
import { ColosseumRunRegion } from "./RunRegion";
import { formatWaveTime } from "./WaveTimer";
import { modifierIcon } from "./icons";

const ROMAN = ["", "I", "II", "III"];

const waveText = (wave: number) => {
    if (wave === FINAL_WAVE) return "Sol Heredit";
    const w = WAVES[wave];
    const parts = [
        w.shaman && `${w.shaman > 1 ? `${w.shaman}x ` : ""}Shaman`,
        w.javelin && `${w.javelin > 1 ? `${w.javelin}x ` : ""}Javelin`,
        w.manticore && `${w.manticore > 1 ? `${w.manticore}x ` : ""}Manticore`,
        w.shockwave && `${w.shockwave > 1 ? `${w.shockwave}x ` : ""}Shockwave`,
    ].filter(Boolean);
    return `Frems, ${parts.join(", ")}`;
};

const label = (key: ModifierKey, lvl: number) => `${MODIFIERS[key].name}${MODIFIERS[key].maxLevel > 1 ? ` (${ROMAN[lvl]})` : ""}`;

/** Minimus's offer between waves: three modifiers, one to take. */
function ModifierChoice({ region }: { region: ColosseumRunRegion }) {
    usePoll(200);
    const run = region.run;
    const open = !!run && run.phase === "choosing" && region.players.length > 0;
    return (
        <Modal blocking={false} open={open} aria-label="Choose a modifier">
            <RuneScapePanel style={{ width: 520, textAlign: "center" }}>
                <p className="death-title" style={{ marginTop: 0 }}>
                    Wave {run?.wave}: {run ? waveText(run.wave) : ""}
                </p>
                <p style={{ color: "#ff981f", margin: "0 0 8px" }}>Choose a modifier</p>
                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    {(run?.offer ?? []).map((offer, index) => (
                        <button
                            key={offer.key}
                            type="button"
                            className="colo-modifier"
                            onClick={() => region.pick(index)}
                            style={{ flex: 1, background: "rgba(0,0,0,0.35)", border: "1px solid #5c5244", color: "#fff", padding: 6, cursor: "pointer" }}
                        >
                            <img src={modifierIcon(offer.key, offer.level)} alt="" width={48} height={48} style={{ imageRendering: "pixelated" }} />
                            <div style={{ color: "#ffff00", font: "16px Stats_12" }}>{label(offer.key, offer.level)}</div>
                            <div style={{ fontSize: 12, color: "#ffffff", marginTop: 4 }}>{MODIFIERS[offer.key].levels[offer.level - 1]}</div>
                        </button>
                    ))}
                </div>
                {run && run.wave === 1 ? <p style={{ color: "#9f9f9f", fontSize: 12, margin: "8px 0 0" }}>Set up where you like first: the wave starts 5 ticks after you choose.</p> : null}
            </RuneScapePanel>
        </Modal>
    );
}

/** Wave timer, Doom stacks and the wave's own timers over the game view. */
function Hud({ region }: { region: ColosseumRunRegion }) {
    usePoll(150);
    const run = region.run;
    if (!run) return null;
    const doomOn = level(run.levels, "doom") > 0;
    const reinforce = !run.isSol && run.phase === "active" ? Math.max(0, REINFORCEMENT_TICKS - run.waveTicks) : null;
    return (
        <div style={{ position: "absolute", left: 10, bottom: 90, color: "white", font: "20px Stats_12", textShadow: "1px 1px 0 black", pointerEvents: "none", zIndex: 1 }}>
            <div>
                Wave {run.wave} · {formatWaveTime(run.waveTicks)}
            </div>
            {reinforce !== null && reinforce > 0 ? <div style={{ color: "#ff981f", fontSize: 16 }}>Reinforcements in {formatWaveTime(reinforce)}</div> : null}
            {doomOn ? (
                <div style={{ color: run.doom >= run.doomLimit - 2 ? "#ff0000" : "#c080ff", fontSize: 16 }}>
                    Doom {run.doom} / {run.doomLimit}
                </div>
            ) : null}
        </div>
    );
}

function Overlay({ region }: { region: ColosseumRunRegion }) {
    return (
        <>
            <Hud region={region} />
            <ModifierChoice region={region} />
        </>
    );
}

type AttackSetting = "useShields" | "useSpears" | "useTriple" | "useGrapple" | "usePhaseTransitions";

function AttackCheckbox({ text, setting }: { text: string; setting: AttackSetting }) {
    const settings = useSettingsStore(colosseumSettings) as ColosseumSettingsState;
    return (
        <label style={{ display: "block", fontSize: 13 }}>
            <input type="checkbox" checked={settings[setting]} onChange={(event) => colosseumSettings.set({ [setting]: event.currentTarget.checked })} /> {text}
        </label>
    );
}

const PRACTICE = [1, 4, 7, 10, 11, FINAL_WAVE];

/** The wave, what's in it and its reinforcements. */
function live(region: ColosseumRunRegion): LiveInfo | null {
    const run = region.run;
    if (!run) return null;
    const next = run.wave < FINAL_WAVE ? reinforcementsOf(run.wave) : [];
    return {
        title: `Wave ${run.wave} / ${FINAL_WAVE}`,
        alert: run.phase === "won" ? "Run complete!" : undefined,
        next: `${waveText(run.wave)}${next.length ? `. Reinforcements at 0:40: ${next.join(" + ")}` : ""}`,
    };
}

function Panel({ region }: { region: ColosseumRunRegion }) {
    usePoll(300);
    const run = region.run;
    const settings = useSettingsStore(colosseumSettings) as ColosseumSettingsState;
    if (!run) return null;
    const active = MODIFIER_KEYS.filter((key) => level(run.levels, key) > 0);
    const share = () => {
        const url = new URL(window.location.href);
        url.searchParams.set("wave", String(run.wave));
        const mods = encodeLevels(run.levels);
        if (mods) url.searchParams.set("mods", mods);
        else url.searchParams.delete("mods");
        void navigator.clipboard?.writeText(url.href);
    };
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ff981f", margin: "8px 0 2px" }}>Modifiers ({modifierGlory(run.levels)} glory a wave)</p>
            {active.length === 0 ? <p style={{ color: "#9f9f9f", margin: "2px 0" }}>None yet.</p> : null}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
                {active.map((key) => (
                    <img key={key} src={modifierIcon(key, level(run.levels, key))} title={label(key, level(run.levels, key))} alt={label(key, level(run.levels, key))} width={32} height={32} />
                ))}
            </div>
            {run.splits.length ? (
                <p style={{ color: "#9f9f9f", margin: "6px 0 2px" }}>
                    Splits: {run.splits.map((ticks) => formatWaveTime(ticks)).join(", ")}
                </p>
            ) : null}
            <RuneScapeButton type="button" onClick={share}>Copy link to this wave</RuneScapeButton>
            <p style={{ color: "#ff981f", margin: "8px 0 2px" }}>Start at wave</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {PRACTICE.map((wave) => (
                    <RuneScapeButton key={wave} type="button" disabled={region.startWave === wave} onClick={() => setParam("wave", wave === 1 ? null : String(wave))}>
                        {wave === FINAL_WAVE ? "Sol" : wave}
                    </RuneScapeButton>
                ))}
            </div>
            {run.isSol ? (
                <>
                    <p style={{ color: "#ff981f", margin: "8px 0 2px" }}>Sol's attacks</p>
                    <AttackCheckbox text="Shields" setting="useShields" />
                    <AttackCheckbox text="Spears" setting="useSpears" />
                    <AttackCheckbox text="Triple parry" setting="useTriple" />
                    <AttackCheckbox text="Grapple" setting="useGrapple" />
                    <AttackCheckbox text="Phase transitions" setting="usePhaseTransitions" />
                    <label style={{ display: "block", fontSize: 13 }}>
                        <input type="checkbox" checked={settings.showSolarFlareTiles} onChange={(event) => region.setShowSolarFlareTiles(event.currentTarget.checked)} /> Show flare paths
                    </label>
                    <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Right-click Sol to jump to a phase.</p>
                </>
            ) : null}
            <p style={{ color: "#9f9f9f", margin: "8px 0 0", fontSize: 11 }}>
                Engine and Sol Heredit, waves and NPCs ported from Supalosa's open-source trainer (GPL-3).
            </p>
        </div>
    );
}

const intParam = (params: URLSearchParams, key: string, min: number, max: number) => {
    const value = Number(params.get(key));
    return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
};

export default bossSim({
    create: (loadouts, params) => {
        colosseumSettings.load();
        return new ColosseumRunRegion(loadouts ?? [wavesLoadout, colosseumLoadout], intParam(params, "wave", 1, FINAL_WAVE) ?? 1, decodeLevels(params.get("mods")));
    },
    loadouts: [wavesLoadout, colosseumLoadout],
    kills: (region) => (region.run?.phase === "won" ? 1 : 0),
    Panel,
    live,
    Overlay,
    deathNotes: (region) => {
        const run = region.run;
        if (!run) return [];
        return [`You fell on wave ${run.wave}${run.isSol ? " (Sol Heredit)" : ""}.`, run.splits.length ? `${run.splits.length} waves cleared.` : ""].filter(Boolean);
    },
});
