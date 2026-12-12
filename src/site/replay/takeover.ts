import { DelayedAction, InputController, Mob, Renderable, Settings, Trainer, Viewport, World } from "osrs-sdk";
import type { Player, Region } from "osrs-sdk";
import { StateHistory } from "../../core/stateHistory";
import type { RootSlot } from "../../core/stateHistory";

/** Values held by all kept fight histories together; the oldest histories go first past it. */
export const HISTORY_BUDGET = 20_000_000;

/**
 * Render-side properties of a unit (its cached model is millions of arrays; the listener is its live actor):
 * never recorded, and left holding the live objects on a take-over.
 */
const RENDER_KEYS = new Set(["cachedModel", "animationChangeListener"]);

const extraRoots = new Set<() => object | null>();

/**
 * Game state a sim keeps outside its region (a module-level controller, say) that a take-over has to wind
 * back too. Returns a function that removes it again.
 */
export function addTakeoverRoot(root: () => object | null): () => void {
    extraRoots.add(root);
    return () => extraRoots.delete(root);
}

const extraSlots = new Set<RootSlot>();

/**
 * Values a page keeps outside any object (module counters, say) that a take-over puts back with the fight. The
 * value is kept as it is, not walked: hand out a fresh frozen copy each time.
 */
export function addTakeoverSlot(slot: RootSlot): () => void {
    extraSlots.add(slot);
    return () => extraSlots.delete(slot);
}

/** Render-side and engine-wide objects: kept by reference, never wound back. */
function rendering(value: object): boolean {
    const v = value as Record<string, unknown>;
    if (v.isObject3D || v.isMaterial || v.isBufferGeometry || v.isTexture || v.isAnimationClip || v.isAnimationMixer) return true;
    if (value instanceof World || value === Viewport.viewport || value === InputController.controller) return true;
    if (typeof CanvasRenderingContext2D !== "undefined" && value instanceof CanvasRenderingContext2D) return true;
    if (typeof OffscreenCanvasRenderingContext2D !== "undefined" && value instanceof OffscreenCanvasRenderingContext2D) return true;
    if (typeof ImageBitmap !== "undefined" && value instanceof ImageBitmap) return true;
    if (typeof ImageData !== "undefined" && value instanceof ImageData) return true;
    if (typeof AudioBuffer !== "undefined" && value instanceof AudioBuffer) return true;
    return false;
}

/** The last animation a unit or entity started, kept on it (so the history has it) to start it again on a take-over. */
interface StartedAnimation {
    readonly id: number;
    readonly blend: boolean;
    readonly tick: number;
}

type Animated = Renderable & { takeoverAnimation?: StartedAnimation };

/** The client's animation clock: cache sequence frame lengths count 20 ms client cycles. */
const CLIENT_CYCLES_PER_SECOND = 50;

/** Longest an animation can still be running after it started; older ones are over (death animations ~3 s). */
const ANIMATION_LIMIT_S = 20;
/** How long a take-over waits for rebuilt models to load before it starts their animations anyway. */
const MODEL_WAIT_MS = 1500;

let stampedWorld: World | null = null;

/** Notes on each renderable when it started its latest animation (world ticks). */
function stampAnimations(world: World) {
    if (stampedWorld) {
        stampedWorld = world;
        return;
    }
    stampedWorld = world;
    const play = Renderable.prototype.playAnimation;
    Renderable.prototype.playAnimation = function (this: Animated, index: number, blend = false) {
        if (stampedWorld) this.takeoverAnimation = { id: index, blend, tick: stampedWorld.globalTickCounter };
        return play.call(this, index, blend);
    };
}

/** The fight's whole game state from [region], recorded tick by tick so a replay can be taken over. */
export function fightHistory(region: Region): StateHistory {
    const world = region.world;
    stampAnimations(world);
    return new StateHistory(
        () => {
            const roots: object[] = [region];
            extraRoots.forEach((root) => {
                const value = root();
                if (value) roots.push(value);
            });
            return roots;
        },
        [
            { get: () => DelayedAction.delayedActions, set: (v) => (DelayedAction.delayedActions = v as DelayedAction[]) },
            { get: () => DelayedAction.delayedNpcActions, set: (v) => (DelayedAction.delayedNpcActions = v as DelayedAction[]) },
            { get: () => world.getReadyTimer, set: (v) => (world.getReadyTimer = v as number) },
            { get: () => world.globalTickCounter, set: (v) => (world.globalTickCounter = v as number) },
            { get: () => Mob.mobIdTracker, set: (v) => (Mob.mobIdTracker = v as number) },
            {
                // Frozen, so the history keeps it as one value rather than walking a new list every tick.
                get: () => Object.freeze([...extraSlots].map((slot) => Object.freeze([slot, slot.get()]))),
                set: (v) => (v as [RootSlot, unknown][]).forEach(([slot, value]) => slot.set(value)),
            },
            {
                get: () => Trainer.player,
                set: (v) => {
                    if (v && v !== Trainer.player) Viewport.viewport.setPlayer(v as Player);
                },
            },
        ],
        rendering,
        HISTORY_BUDGET,
        RENDER_KEYS,
    );
}

/**
 * Winds [region] back to [tick] of [history] and leaves the world paused there, with nothing queued from
 * before; the caller starts it again. False when that tick isn't kept or the fight is on another region now.
 */
export function windBack(region: Region, history: StateHistory, tick: number): boolean {
    if (!history.has(tick)) return false;
    const world = region.world;
    world.stopTicking();
    if (!history.restore(tick)) return false;
    clearInput();
    // Models are render state the history leaves alone, so they still show the latest tick (a later form, gear, a
    // finished animation): rebuild every one from the restored game state, then start the animations that were
    // running at the tick from where they had got to.
    const renderables = region.getRenderables() as Animated[];
    renderables.forEach((renderable) => renderable.invalidateModel());
    Viewport.viewport.reset(region);
    repaint(world);
    void resumeAnimations(world, renderables);
    return true;
}

/**
 * Draws the stopped game view as it stands now. The engine only copies its 3D picture over while the world runs,
 * and a WebGL picture can only be copied in the task that rendered it, so this renders it here first.
 */
export function repaint(world: World) {
    const viewport = Viewport.viewport;
    viewport.draw(world);
    (viewport.getDelegate() as { render?: () => void }).render?.();
    viewport.draw(world);
}

/** Drops clicks made before the take-over (while the world was stopped they'd all land on its first tick). */
export function clearInput() {
    const input = InputController.controller;
    input.queuedActions = [];
    input.clientActions = [];
    if (input.inputDelay) clearTimeout(input.inputDelay);
}

/**
 * Counts the paused game view down a tick at a time with [title] over it, then calls [resume]. Nothing moves
 * in the meantime: the fight stands exactly as the replay showed it.
 */
export function countDownThenResume(title: string, resume: () => void, ticks = 3) {
    const canvas = document.getElementById("world");
    const host = canvas?.parentElement ?? document.body;
    const banner = document.createElement("div");
    banner.className = "takeover-countdown";
    const heading = document.createElement("p");
    heading.textContent = title;
    const count = document.createElement("b");
    banner.append(heading, count);
    host.appendChild(banner);
    let left = ticks;
    let painting = true;
    const world = Trainer.player?.region?.world;
    const paint = () => {
        if (!painting) return;
        if (world?.isPaused) repaint(world);
        requestAnimationFrame(paint);
    };
    requestAnimationFrame(paint);
    const step = () => {
        if (left === 0) {
            painting = false;
            banner.remove();
            resume();
            return;
        }
        count.textContent = String(left);
        left--;
        setTimeout(step, Settings.tickMs);
    };
    step();
}

interface AnimationClock {
    preload?(): Promise<void>;
    animations?: Record<string, { lengths?: number[] }>;
    poseMap?: Record<string, number>;
    animationChanged(id: number, blend: boolean): Promise<void>;
    animationTime?: number;
    animationStartsOnNextCycle?: boolean;
}

async function resumeAnimations(world: World, renderables: Animated[]) {
    const tickSeconds = Settings.tickMs / 1000;
    const running = renderables.filter((renderable) => {
        const started = renderable.takeoverAnimation;
        return started && (world.globalTickCounter - started.tick) * tickSeconds < ANIMATION_LIMIT_S;
    });
    const clockOf = (renderable: Animated) => (renderable as unknown as { animationChangeListener?: AnimationClock | null }).animationChangeListener ?? null;
    const loads = running.map((renderable) => clockOf(renderable)?.preload?.().catch(() => {}));
    await Promise.race([Promise.all(loads), new Promise((done) => setTimeout(done, MODEL_WAIT_MS))]);
    for (const renderable of running) {
        const clock = clockOf(renderable);
        const started = renderable.takeoverAnimation!;
        if (!clock) continue;
        const elapsed = Math.max(0, world.globalTickCounter - started.tick) * tickSeconds;
        const lengths = clock.animations?.[String(clock.poseMap?.[String(started.id)] ?? started.id)]?.lengths;
        if (!lengths || elapsed >= lengths.reduce((sum, length) => sum + length, 0) / CLIENT_CYCLES_PER_SECOND) continue;
        void clock.animationChanged(started.id, started.blend);
        if (typeof clock.animationTime === "number") {
            clock.animationTime = elapsed;
            clock.animationStartsOnNextCycle = false;
        }
    }
    if (world.isPaused) repaint(world);
}
