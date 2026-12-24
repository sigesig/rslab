import React, { useState } from "react";
import { Trainer, TrainerLoadingState } from "osrs-sdk";
import {
    DefaultSidebar,
    GameOverlay,
    LoadoutManager,
    RuneScapeButton,
    TrainerApp,
} from "osrs-sdk-react";
import { OlmRegion } from "../cox/sdk/OlmRegion";
import { TektonRegion } from "../cox/sdk/TektonRegion";
import { VasaRegion } from "../cox/sdk/VasaRegion";
import { VanguardsRegion } from "../cox/sdk/VanguardsRegion";
import { VespulaRegion } from "../cox/sdk/VespulaRegion";
import { MuttadilesRegion } from "../cox/sdk/MuttadilesRegion";
import { GuardiansRegion } from "../cox/sdk/GuardiansRegion";
import { MysticsRegion } from "../cox/sdk/MysticsRegion";
import { ShamansRegion } from "../cox/sdk/ShamansRegion";
import { IceDemonRegion } from "../cox/sdk/IceDemonRegion";
import { TightropeRegion } from "../cox/sdk/TightropeRegion";
import { CrabsRegion } from "../cox/sdk/CrabsRegion";
import { ThievingRegion } from "../cox/sdk/ThievingRegion";
import { AkkhaRegion, akkhaLoadout } from "../toa/sdk/AkkhaRegion";
import { HetRegion, hetLoadout } from "../toa/sdk/HetRegion";
import { ScabarasRegion, scabarasLoadout } from "../toa/sdk/ScabarasRegion";
import { KephriRegion, kephriLoadout } from "../toa/sdk/KephriRegion";
import { ApmekenRegion, apmekenLoadout } from "../toa/sdk/ApmekenRegion";
import { BabaRegion, babaLoadout } from "../toa/sdk/BabaRegion";
import { CrondisRegion, crondisLoadout } from "../toa/sdk/CrondisRegion";
import { ZebakRegion, zebakLoadout } from "../toa/sdk/ZebakRegion";
import { WardensRegion, wardensLoadout } from "../toa/sdk/WardensRegion";
import { WardensFinalRegion, wardensFinalLoadout } from "../toa/sdk/WardensFinalRegion";
import { olmLoadout, tektonLoadout, vanguardsLoadout, vasaLoadout, vespulaLoadout, muttadilesLoadout, guardiansLoadout, mysticsLoadout, shamansLoadout, iceDemonLoadout, tightropeLoadout, crabsLoadout, thievingLoadout } from "../cox/sdk/CoxLoadout";
import { chat } from "./chat";
import { raidEvents } from "./raidEvents";
import { Rng, randomSeed } from "../core/rng";
import { planRaid, playable, RaidRoom } from "../cox/raid";
import { planToa, ToaStep } from "../toa/raid";
import { toaSettings } from "../toa/sdk/ToaSettings";
import { armPlayer, installInvocationEffects } from "../toa/sdk/ToaInvocationEffects";
import { invocationParam } from "../toa/invocations";
import { InvocationsButton } from "./InvocationsPanel";
import { MAX_PATH_LEVEL } from "../toa/scaling";
import { Carry, restore, snapshot } from "../cox/sdk/RaidCarry";
import { raidLoadout } from "../cox/sdk/CoxLoadout";
import { toaRaidLoadout } from "../toa/sdk/ToaLoadout";
import { suppliesOf } from "../toa/sdk/ToaSupplyItems";
import { rollBundles } from "../toa/supplies";
import { SpiritOffer, SupplyBagPanel } from "./SupplyPanels";
import { Entity } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import type { BossCard } from "../site/card";
import { Chatbox, Disclaimer, FightButtons, GearPicker, SimModule, SiteHeader, startTrainer, withGear } from "../site/bossSim";
import { SettingsButtons } from "../site/SettingsWindow";
import { DeathScreen } from "../site/DeathScreen";
import { fightLog } from "../site/replay/fightLog";
import { KillCard, ReplaysButton } from "../site/replay/ReplayPanels";
import { OverlayHud } from "../site/overlays/OverlayHud";
import { PracticeBanner, PracticeToggles, ShareLink } from "../site/practice/PracticePanel";
import { practice, rollSeed } from "../site/practice/state";
import { GuideButton } from "../site/GuideWindow";
import { PanelWindows } from "../site/PanelWindows";
import { RunePouchPanel } from "../site/RunePouchPanel";
import { AppliedToast, ChoiceButton, LoadingSplash } from "../site/ui";
import { GEAR_ITEMS } from "../generated/gear-items";
import { gv } from "../assets";
import type { Gameval } from "../generated/gamevals";
import { addTools } from "../core/gear";

type SeededRegion = OlmRegion | TektonRegion | VasaRegion | VanguardsRegion | VespulaRegion | MuttadilesRegion | GuardiansRegion | MysticsRegion | ShamansRegion | IceDemonRegion | TightropeRegion | CrabsRegion | ThievingRegion | AkkhaRegion | HetRegion | ScabarasRegion | KephriRegion | ApmekenRegion | BabaRegion | CrondisRegion | ZebakRegion | WardensRegion | WardensFinalRegion;

const ROOMS = {
    tekton: { title: "Tekton", loadouts: [tektonLoadout], create: (loadouts: Loadout[] = [tektonLoadout]) => new TektonRegion(loadouts) },
    vanguards: { title: "Vanguards", loadouts: [vanguardsLoadout], create: (loadouts: Loadout[] = [vanguardsLoadout]) => new VanguardsRegion(loadouts) },
    vasa: { title: "Vasa Nistirio", loadouts: [vasaLoadout], create: (loadouts: Loadout[] = [vasaLoadout]) => new VasaRegion(loadouts) },
    vespula: { title: "Vespula", loadouts: [vespulaLoadout], create: (loadouts: Loadout[] = [vespulaLoadout]) => new VespulaRegion(loadouts) },
    muttadiles: { title: "Muttadiles", loadouts: [muttadilesLoadout], create: (loadouts: Loadout[] = [muttadilesLoadout]) => new MuttadilesRegion(loadouts) },
    guardians: { title: "Guardians", loadouts: [guardiansLoadout], create: (loadouts: Loadout[] = [guardiansLoadout]) => new GuardiansRegion(loadouts) },
    mystics: { title: "Skeletal Mystics", loadouts: [mysticsLoadout], create: (loadouts: Loadout[] = [mysticsLoadout]) => new MysticsRegion(loadouts) },
    shamans: { title: "Lizardman Shamans", loadouts: [shamansLoadout], create: (loadouts: Loadout[] = [shamansLoadout]) => new ShamansRegion(loadouts) },
    iceDemon: { title: "Ice demon", loadouts: [iceDemonLoadout], create: (loadouts: Loadout[] = [iceDemonLoadout]) => new IceDemonRegion(loadouts) },
    tightrope: { title: "Tightrope", loadouts: [tightropeLoadout], create: (loadouts: Loadout[] = [tightropeLoadout]) => new TightropeRegion(loadouts) },
    crabs: { title: "Jewelled crabs", loadouts: [crabsLoadout], create: (loadouts: Loadout[] = [crabsLoadout]) => new CrabsRegion(loadouts) },
    thieving: { title: "Thieving", loadouts: [thievingLoadout], create: (loadouts: Loadout[] = [thievingLoadout]) => new ThievingRegion(loadouts) },
    olm: { title: "Great Olm", loadouts: [olmLoadout], create: (loadouts: Loadout[] = [olmLoadout]) => new OlmRegion(loadouts) },
    scabaras: { title: "Path of Scabaras", loadouts: [scabarasLoadout], create: (loadouts: Loadout[] = [scabarasLoadout]) => new ScabarasRegion(loadouts) },
    kephri: { title: "Kephri", loadouts: [kephriLoadout], create: (loadouts: Loadout[] = [kephriLoadout]) => new KephriRegion(loadouts) },
    baba: { title: "Ba-Ba", loadouts: [babaLoadout], create: (loadouts: Loadout[] = [babaLoadout]) => new BabaRegion(loadouts) },
    apmeken: { title: "Path of Apmeken", loadouts: [apmekenLoadout], create: (loadouts: Loadout[] = [apmekenLoadout]) => new ApmekenRegion(loadouts) },
    crondis: { title: "Path of Crondis", loadouts: [crondisLoadout], create: (loadouts: Loadout[] = [crondisLoadout]) => new CrondisRegion(loadouts) },
    zebak: { title: "Zebak", loadouts: [zebakLoadout], create: (loadouts: Loadout[] = [zebakLoadout]) => new ZebakRegion(loadouts) },
    het: { title: "Path of Het", loadouts: [hetLoadout], create: (loadouts: Loadout[] = [hetLoadout]) => new HetRegion(loadouts) },
    akkha: { title: "Akkha", loadouts: [akkhaLoadout], create: (loadouts: Loadout[] = [akkhaLoadout]) => new AkkhaRegion(loadouts) },
    wardens: { title: "The Wardens", loadouts: [wardensLoadout], create: (loadouts: Loadout[] = [wardensLoadout]) => new WardensRegion(loadouts) },
    wardensFinal: { title: "The Wardens (phase 3)", loadouts: [wardensFinalLoadout], create: (loadouts: Loadout[] = [wardensFinalLoadout]) => new WardensFinalRegion(loadouts) },
} as const;

type RoomKey = keyof typeof ROOMS;
const TOA_ROOMS: RoomKey[] = ["scabaras", "kephri", "apmeken", "baba", "crondis", "zebak", "het", "akkha", "wardens", "wardensFinal"];

/** A chained solo raid (CoX or ToA): its seed, which of its rooms this page plays, and the rooms in order. */
interface RaidRun {
    kind: "cox" | "toa";
    seed: number;
    large: boolean;
    step: number;
    rooms: RoomKey[];
    plan: RaidRoom[][];
    toa: ToaStep[];
}

function raidRun(): RaidRun | null {
    const params = new URLSearchParams(window.location.search);
    const cox = params.get("raid");
    const toa = params.get("toa");
    if (cox === null && toa === null) return null;
    const kind = cox !== null ? "cox" : "toa";
    const seed = Number(cox ?? toa) >>> 0;
    const large = kind === "cox" && params.get("large") === "1";
    const plan = kind === "cox" ? planRaid(new Rng(seed), large) : [];
    const steps = kind === "toa" ? planToa(new Rng(seed), toaSettings().invocations) : [];
    const rooms = (kind === "cox" ? playable(plan) : steps.map((s) => s.room)) as RoomKey[];
    const step = Math.min(rooms.length - 1, Math.max(0, Number(params.get("step") ?? 0) | 0));
    if (kind === "toa" && params.get("path") !== String(steps[step].level)) {
        const url = new URL(window.location.href);
        url.searchParams.set("path", String(steps[step].level));
        window.history.replaceState(null, "", url.href);
    }
    return { kind, seed, large, step, rooms, plan, toa: steps };
}

const RAID = raidRun();
const TOA = toaSettings().invocations;
const carryKey = (run: RaidRun, step: number) => `${run.kind}-raid-${run.seed}${run.large ? "-large" : ""}-${step}`;

function entryCarry(run: RaidRun): Carry | null {
    if (run.step === 0) return null;
    const saved = sessionStorage.getItem(carryKey(run, run.step));
    return saved ? (JSON.parse(saved) as Carry) : null;
}

/** Team deaths so far in this ToA raid (attempts invocations), kept across its rooms. */
const deathsKey = (run: RaidRun) => `toa-raid-${run.seed}-deaths`;
const raidDeaths = (run: RaidRun) => Number(sessionStorage.getItem(deathsKey(run)) ?? 0) || 0;
if (RAID?.kind === "toa" && RAID.step === 0) sessionStorage.removeItem(deathsKey(RAID));

/** Attempts left in a ToA raid, or null when no attempts invocation limits them. */
function attemptsLeft(run: RaidRun | null): number | null {
    const limit = TOA.attempts;
    if (!run || run.kind !== "toa" || limit === null) return null;
    return Math.max(0, limit - raidDeaths(run));
}

function countDeath() {
    if (RAID?.kind === "toa" && TOA.attempts !== null) sessionStorage.setItem(deathsKey(RAID), String(raidDeaths(RAID) + 1));
}

function deathNotes(): string[] {
    const left = attemptsLeft(RAID);
    if (left === null) return [];
    if (left === 0) return ["Your party failed to complete the challenge.", "No attempts left: the raid is over."];
    return [`Your party failed to complete the challenge. You have ${left} attempt${left === 1 ? "" : "s"} remaining.`];
}

/** Ticks the raid may take (time limit invocations), or null. */
const LIMIT_TICKS = TOA.timeLimitMinutes === null ? null : TOA.timeLimitMinutes * 100;

/** Which raid this page belongs to: picks the default room and which rooms the sidebar lists. */
let site: { raid: RaidRun["kind"] } = { raid: "cox" };

function currentRoom(): RoomKey {
    if (RAID) return RAID.rooms[RAID.step];
    const asked = new URLSearchParams(window.location.search).get("room");
    if (asked && asked in ROOMS) return asked as RoomKey;
    return site.raid === "toa" ? "akkha" : "olm";
}

/** Counts the ticks the raider spends in this room, for the raid's clock. */
class RaidClock extends Entity {
    ticks = 0;
    carried = 0;

    override tick() {
        this.ticks++;
        if (RAID?.kind === "toa" && LIMIT_TICKS !== null && this.carried + this.ticks === LIMIT_TICKS)
            chat.push(`You have run out of time. The raid level drops by ${TOA.timeLimitPenalty} to ${TOA.raidLevel - TOA.timeLimitPenalty}.`, "ef1020");
    }

    override draw() {}

    override create3dModel() {
        return null;
    }
}

const clock = { current: null as RaidClock | null };

function openStep(run: Pick<RaidRun, "kind" | "seed" | "large" | "toa">, step: number) {
    const url = new URL(window.location.href);
    url.searchParams.delete("room");
    url.searchParams.delete("god");
    if (run.large) url.searchParams.set("large", "1");
    else url.searchParams.delete("large");
    url.searchParams.delete(run.kind === "cox" ? "toa" : "raid");
    url.searchParams.set(run.kind === "cox" ? "raid" : "toa", String(run.seed));
    url.searchParams.set("step", String(step));
    if (run.kind === "toa") url.searchParams.set("path", String(run.toa[step]?.level ?? 0));
    else url.searchParams.delete("path");
    window.location.href = url.href;
}

function newRaid(kind: RaidRun["kind"], large = false) {
    const seed = randomSeed();
    openStep({ kind, seed, large, toa: kind === "toa" ? planToa(new Rng(seed), toaSettings().invocations) : [] }, 0);
}

/** Wires a raid room: the raid loadout or what the raider carried in, the clock, and moving on once it's cleared. */
function chain(run: RaidRun, region: SeededRegion) {
    region.seed = randomSeed();
    const carry = entryCarry(run);
    const reset = region.reset.bind(region);
    region.reset = (startWorld?: boolean) => {
        const out = reset(startWorld);
        if (carry) void restore(out.player, carry);
        clock.current = new RaidClock(region, { x: 0, y: 0 });
        clock.current.carried = carry?.ticks ?? 0;
        region.addEntity(clock.current);
        return out;
    };
    let moved = false;
    raidEvents.onCleared(() => {
        if (moved) return;
        moved = true;
        const ticks = (carry?.ticks ?? 0) + (clock.current?.ticks ?? 0);
        const last = run.step === run.rooms.length - 1;
        if (last) {
            chat.push(`Raid complete in ${formatTicks(ticks)}.`, "00ff00");
            if (run.kind === "toa") chat.push(`Raid level ${finalRaidLevel(ticks)}.`, "00ff00");
            return;
        }
        sessionStorage.setItem(carryKey(run, run.step + 1), JSON.stringify(snapshot(Trainer.player, ticks)));
        chat.push(`Next: ${ROOMS[run.rooms[run.step + 1]].title}. Moving on in 4 seconds.`, "ffff00");
        setTimeout(() => openStep(run, run.step + 1), 4000);
    });
}

/** The raid level a ToA raid finished at: a missed time limit costs its penalty (wiki). */
function finalRaidLevel(ticks: number): number {
    const missed = LIMIT_TICKS !== null && ticks > LIMIT_TICKS;
    return TOA.raidLevel - (missed ? TOA.timeLimitPenalty : 0);
}

/** Reloads with [keys] as the invocations: a ToA raid starts over (same seed), a single room just reloads. */
function applyInvocations(keys: string[]) {
    const url = new URL(window.location.href);
    const param = invocationParam(keys);
    if (param) url.searchParams.set("inv", param);
    else url.searchParams.delete("inv");
    if (RAID?.kind === "toa") {
        sessionStorage.removeItem(deathsKey(RAID));
        url.searchParams.set("step", "0");
    }
    window.location.href = url.href.replace(/%2C/g, ",");
}

function runLoadout(run: RaidRun): Loadout {
    return run.kind === "cox" ? raidLoadout : toaRaidLoadout;
}

function formatTicks(ticks: number): string {
    const seconds = Math.round(ticks * 0.6);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Tools a CoX room needs that gear setups don't pack: the Guardians' pickaxe, the axe and tinderbox for trees and braziers. */
const ROOM_TOOLS: Partial<Record<RoomKey, Gameval[]>> = {
    guardians: ["obj.dragon_pickaxe"],
    muttadiles: ["obj.dragon_axe"],
    iceDemon: ["obj.dragon_axe", "obj.tinderbox"],
};
const RAID_TOOLS: Gameval[] = ["obj.dragon_pickaxe", "obj.dragon_axe", "obj.tinderbox"];
const PICKAXES = new Set([gv("obj.dragon_pickaxe"), ...Object.values(GEAR_ITEMS).filter((item) => /pickaxe/i.test(item.name)).map((item) => item.id)]);

/** [loadout] with [tools] added (any pickaxe it holds counts as the pickaxe). */
function withTools(loadout: Loadout, tools: Gameval[]): Loadout {
    const held = [...loadout.inventory, ...Object.values(loadout.equipment)];
    const has = (tool: number) => (PICKAXES.has(tool) ? held.some((id) => id !== null && PICKAXES.has(id)) : held.includes(tool));
    return { ...loadout, inventory: addTools(loadout.inventory, tools.map(gv), has) };
}

/** The kits this page offers: the room's (or the raid's) own, then the raid's gear setups with the tools added. */
let pageLoadouts: Loadout[] = [];

function createTrainer() {
    const room = currentRoom();
    const tools = site.raid === "toa" ? [] : RAID ? RAID_TOOLS : (ROOM_TOOLS[room] ?? []);
    pageLoadouts = withGear(site.raid, RAID ? [runLoadout(RAID)] : [...ROOMS[room].loadouts], (loadout) => withTools(loadout, tools));
    if (TOA_ROOMS.includes(room)) installInvocationEffects(TOA);
    const region = ROOMS[room].create(pageLoadouts);
    if (RAID) chain(RAID, region);
    if (TOA_ROOMS.includes(room)) {
        const reset = region.reset.bind(region);
        region.reset = (startWorld?: boolean) => {
            const out = reset(startWorld);
            armPlayer(out.player);
            return out;
        };
    }
    let cleared = 0;
    raidEvents.onCleared(() => cleared++);
    fightLog.follow(`${site.raid}-${room}`, ROOMS[room].title, region, () => cleared, {}, () => practice.active, () => (TOA_ROOMS.includes(room) && TOA.raidLevel > 0 ? `Raid level ${TOA.raidLevel}` : ""));
    const debug = window as unknown as { simDebug?: Record<string, unknown> };
    debug.simDebug = { ...debug.simDebug, raidEvents, raid: RAID, suppliesOf };
    return startTrainer(region);
}

function openRoom(room: RoomKey) {
    const url = new URL(window.location.href);
    url.searchParams.delete("raid");
    url.searchParams.delete("toa");
    url.searchParams.delete("step");
    url.searchParams.delete("large");
    if (RAID?.kind === "toa") url.searchParams.delete("path");
    url.searchParams.set("room", room);
    window.location.href = url.href;
}

function RaidPanel({ run }: { run: RaidRun }) {
    const [, refresh] = useState(0);
    React.useEffect(() => {
        const timer = setInterval(() => refresh((n) => n + 1), 600);
        return () => clearInterval(timer);
    }, []);
    const carried = entryCarry(run)?.ticks ?? 0;
    const colourAt = (at: number) => (at === run.step ? "#ffff00" : at < run.step ? "#00ff00" : "#ffffff");
    let index = 0;
    return (
        <div>
            <p style={{ color: "#ff981f" }}>{run.kind === "toa" ? "Solo ToA raid" : run.large ? "Solo large raid" : "Solo raid"}</p>
            <RaidTime ticks={carried + (clock.current?.ticks ?? 0)} kind={run.kind} />
            {run.kind === "toa" && attemptsLeft(run) !== null ? (
                <p style={{ color: attemptsLeft(run) === 0 ? "#ff0000" : "#ffffff", fontSize: 13, margin: "2px 0" }}>
                    Attempts left {attemptsLeft(run)} of {TOA.attempts}
                </p>
            ) : null}
            {run.kind === "toa" ? (
                <div style={{ fontSize: 12 }}>
                    {run.toa.map((step, at) => (
                        <p key={at} style={{ color: colourAt(at), margin: "2px 0" }}>
                            {ROOMS[step.room].title}
                            {step.path && at % 2 === 1 ? ` (path level ${Math.min(MAX_PATH_LEVEL, step.level)})` : ""}
                        </p>
                    ))}
                </div>
            ) : (
                run.plan.map((floor, f) => (
                    <p key={f} style={{ fontSize: 12, margin: "4px 0" }}>
                        {floor.map((room, i) => {
                            const played = room !== "resources" && room !== "scavengers";
                            const at = played ? index++ : -1;
                            const colour = played ? colourAt(at) : "#9f9f9f";
                            const name = room === "resources" ? "Resources" : room === "scavengers" ? "Scavengers" : ROOMS[room as RoomKey].title;
                            return (
                                <span key={i} style={{ color: colour }}>
                                    {i > 0 ? ", " : ""}
                                    {name}
                                </span>
                            );
                        })}
                    </p>
                ))
            )}
            {run.kind === "cox" ? <p style={{ color: "#9f9f9f", fontSize: 11 }}>Grey rooms are prep rooms the sim skips.</p> : null}
        </div>
    );
}

/** The raid's clock; in ToA against the time limit, red once it has run out. */
function RaidTime({ ticks, kind }: { ticks: number; kind: RaidRun["kind"] }) {
    if (kind !== "toa" || LIMIT_TICKS === null) return <p style={{ color: "#ffffff", fontSize: 13 }}>Time {formatTicks(ticks)}</p>;
    const over = ticks > LIMIT_TICKS;
    return (
        <p style={{ color: over ? "#ff0000" : "#ffffff", fontSize: 13 }}>
            Time {formatTicks(ticks)} / {formatTicks(LIMIT_TICKS)}
            {over ? ` (raid level -${TOA.timeLimitPenalty})` : ""}
        </p>
    );
}

function Sidebar({ card, region, loadoutOpen, onLoadoutToggle }: { card: BossCard; region: SeededRegion; loadoutOpen: boolean; onLoadoutToggle: () => void }) {
    const room = currentRoom();
    const [, refresh] = useState(0);
    React.useEffect(() => {
        if (attemptsLeft(RAID) === null) return;
        const timer = setInterval(() => refresh((n) => n + 1), 600);
        return () => clearInterval(timer);
    }, []);
    return (
        <div>
            <SiteHeader card={card} />
            <p style={{ color: "#ffffff", margin: "6px 0 0" }}>{ROOMS[room].title} (solo)</p>
            <p style={{ color: "#9f9f9f", fontSize: 13, margin: "0 0 4px" }}>Seed {RAID ? RAID.seed : region.seed}</p>
            {attemptsLeft(RAID) === 0 ? (
                <RuneScapeButton type="button" onClick={() => newRaid(RAID!.kind, RAID!.large)}>
                    New raid
                </RuneScapeButton>
            ) : (
                <FightButtons
                    region={region}
                    newLabel={RAID ? "Retry room" : "New fight"}
                    other={RAID ? <RuneScapeButton type="button" onClick={() => newRaid(RAID.kind, RAID.large)}>New raid</RuneScapeButton> : undefined}
                />
            )}
            {RAID ? (
                <>
                    <hr />
                    <RaidPanel run={RAID} />
                </>
            ) : null}
            <hr />
            {RAID && RAID.step > 0 ? null : (
                <>
                    <GearPicker boss={site.raid} />
                    <ChoiceButton on={loadoutOpen} onClick={onLoadoutToggle}>
                        Loadout
                    </ChoiceButton>
                </>
            )}
            <SettingsButtons
                practice={
                    <>
                        <PracticeToggles />
                        <ShareLink region={region} seeded={!RAID} />
                    </>
                }
            />
            <ReplaysButton />
            <GuideButton
                card={card}
                part={card.rooms?.find(({ query }) => query === `room=${room}`)?.name}
                render={(open) => (
                    <RuneScapeButton type="button" onClick={open}>
                        Guide
                    </RuneScapeButton>
                )}
            />
            <hr />
            <p style={{ color: "#ff981f", margin: "4px 0" }}>{site.raid === "cox" ? "Chambers of Xeric" : "Tombs of Amascut"}</p>
            {site.raid === "toa" ? <InvocationsButton invocations={TOA} locked={!!RAID && RAID.step > 0} onApply={applyInvocations} /> : null}
            <RuneScapeButton type="button" onClick={() => newRaid(site.raid)}>Solo raid</RuneScapeButton>
            <div className="room-grid">
                {(Object.keys(ROOMS) as RoomKey[]).filter((key) => TOA_ROOMS.includes(key) === (site.raid === "toa")).map((key) => (
                    <ChoiceButton key={key} on={!RAID && key === room} onClick={() => openRoom(key)}>
                        {ROOMS[key].title}
                    </ChoiceButton>
                ))}
            </div>
        </div>
    );
}

/** The raid sims' page: [raid] picks the default room and which rooms the sidebar lists. */
export function raidSim(raid: RaidRun["kind"]): SimModule {
    return {
        App: ({ card }) => {
            site = { raid };
            return <CoxApp card={card} />;
        },
    };
}

function CoxApp({ card }: { card: BossCard }) {
    const [trainer] = useState(createTrainer);
    const [loading, setLoading] = useState<TrainerLoadingState>();
    const [loadoutOpen, setLoadoutOpen] = useState(false);
    return (
        <TrainerApp trainer={trainer} onLoadingStateChange={setLoading}>
            <GameOverlay>
                <Disclaimer />
                <LoadingSplash state={loading} title={card.name} />
                <AppliedToast ready={loading?.status === "ready"} />
                <Chatbox />
                <OverlayHud />
                <PracticeBanner />
                <SupplyBagPanel />
                {RAID?.kind === "toa" && RAID.toa[RAID.step]?.supplies ? (
                    <SpiritOffer bundles={rollBundles(new Rng(RAID.seed + RAID.step), (k) => toaSettings().invocations.has(k))} />
                ) : null}
                <DeathScreen
                    region={trainer.region}
                    boss={site.raid}
                    beforeRetry={() => rollSeed(trainer.region)}
                    retry={() => (attemptsLeft(RAID) === 0 ? "New raid" : RAID ? "Retry room" : "Try again")}
                    onDeath={countDeath}
                    notes={deathNotes}
                    retryAction={() => {
                        if (attemptsLeft(RAID) !== 0) return false;
                        newRaid(RAID!.kind, RAID!.large);
                        return true;
                    }}
                />
                <KillCard />
                <RunePouchPanel />
                <PanelWindows />
                <LoadoutManager loadouts={pageLoadouts} open={loadoutOpen} onClose={() => setLoadoutOpen(false)} />
            </GameOverlay>
            <DefaultSidebar advancedSettings={false}>
                <Sidebar card={card} region={trainer.region as SeededRegion} loadoutOpen={loadoutOpen} onLoadoutToggle={() => setLoadoutOpen((o) => !o)} />
            </DefaultSidebar>
        </TrainerApp>
    );
}
