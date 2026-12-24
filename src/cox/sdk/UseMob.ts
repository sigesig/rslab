import { CacheRenderModel, CacheRenderReference, CacheRenderReferences, Location, Mob, Region } from "osrs-sdk";
import type { UILayerProjector } from "osrs-sdk";
import { gv } from "../../assets";
import { ClickBox, ClickBoxModel } from "./ClickBoxModel";
import { locFacing } from "./coords";
import type { Gameval } from "../../generated/gamevals";

export interface UseMobSpec {
    name: string;
    size: number;
    /** The one option it offers (left click), or null when it offers none right now. */
    option: () => string | null;
    use: () => void;
    /** What it looks like: an npc or loc gameval, a bare cache model ("model:<id>"), or null to draw nothing (it then needs a [clickBox] or [clickHeight] to be clicked). */
    model: () => UseModel | null;
    /** The box to click where the map draws the thing itself (no [model]). */
    clickBox?: ClickBox;
    /** The same for a box over its own tiles, this many tiles high. */
    clickHeight?: number;
    pose?: () => number;
    /** Fixed facing in radians (a loc's orientation, see locFacing); a loc model without one faces as orientation 0. */
    rotation?: number;
    /** Where its model sits off its tile, in tiles (a loc longer than it is wide). */
    shift?: { x: number; y: number };
    /** A meter shown as its health bar, or none (null hides it for now). */
    bar?: () => { now: number; max: number } | null;
    /** Height in tiles to draw the meter at, where the model's top is not its body (a pole above it). */
    barHeight?: number;
    /** No tile outline (small moving things like orbs). */
    noOutline?: boolean;
    /** Takes no space: the player walks over it (orbs). */
    passable?: boolean;
    /** Several right-click options, the first being the left click; replaces [option]. */
    options?: () => { option: string; use: () => void }[];
}

export type UseModel = Gameval | `model:${number}`;

const reference = (model: UseModel): CacheRenderReference =>
    model.startsWith("model:")
        ? CacheRenderReferences.model(Number(model.slice("model:".length)))
        : model.startsWith("loc.")
          ? CacheRenderReferences.asset(`loc-${gv(model as Gameval)}`)
          : CacheRenderReferences.npc(gv(model as Gameval));

/**
 * Something in a room that can't be attacked, only used through its one option: a lux grub to
 * feed, a root to pick, a tree to cut. Its look follows the room's state.
 */
export class UseMob extends Mob {
    private shown: UseModel | null = null;

    constructor(
        region: Region,
        location: Location,
        private readonly spec: UseMobSpec,
    ) {
        super(region, location);
        this.autoRetaliate = false;
        this.shown = spec?.model() ?? null;
    }

    override mobName() {
        return this.spec?.name ?? "";
    }

    override get combatLevel() {
        return 0;
    }

    override canBeAttacked() {
        return false;
    }

    override canMove() {
        return false;
    }

    override movementStep() {}

    override get size() {
        return this.spec?.size ?? 1;
    }

    override attackIfPossible() {}

    override attackStep() {
        super.attackStep();
        const model = this.spec.model();
        if (model !== this.shown) {
            this.shown = model;
            this.invalidateModel();
        }
    }

    override get consumesSpace() {
        return !this.spec?.passable;
    }

    override contextActions() {
        if (this.spec?.options)
            return this.spec.options().map(({ option, use }) => ({
                text: [
                    { text: `${option} `, fillStyle: "white" },
                    { text: this.spec.name, fillStyle: "yellow" },
                ],
                action: use,
            }));
        const option = this.spec?.option();
        if (!option) return [];
        return [
            {
                text: [
                    { text: `${option} `, fillStyle: "white" },
                    { text: this.spec.name, fillStyle: "yellow" },
                ],
                action: () => this.spec.use(),
            },
        ];
    }

    override drawHPBar(context: OffscreenCanvasRenderingContext2D, scale: number, verticalOffset?: number) {
        const meter = this.spec?.bar?.();
        if (!meter) return;
        const { now, max } = meter;
        const [kept, keptMax] = [this.currentStats.hitpoint, this.stats.hitpoint];
        this.stats.hitpoint = max;
        this.currentStats.hitpoint = Math.max(0, now);
        super.drawHPBar(context, scale, verticalOffset);
        this.currentStats.hitpoint = kept;
        this.stats.hitpoint = keptMax;
    }

    override drawUILayer(tickPercent: number, projector: UILayerProjector, context: OffscreenCanvasRenderingContext2D, scale: number) {
        const height = this.spec?.barHeight;
        super.drawUILayer(tickPercent, height === undefined ? projector : { ...projector, logicalHeight: height }, context, scale);
    }

    override get drawOutline() {
        return !this.spec?.noOutline && super.drawOutline;
    }

    override getPerceivedRotation(tickPercent: number) {
        return this.spec?.rotation ?? (this.shown?.startsWith("loc.") ? locFacing(0) : super.getPerceivedRotation(tickPercent));
    }

    override getPerceivedLocation(tickPercent: number) {
        const at = super.getPerceivedLocation(tickPercent);
        const shift = this.spec?.shift;
        return shift ? { ...at, x: at.x + shift.x, y: at.y + shift.y } : at;
    }

    override get idlePoseId() {
        return this.spec?.pose?.() ?? 0;
    }

    override get walkingPoseId() {
        return this.idlePoseId;
    }

    override create3dModel() {
        const model = this.spec?.model();
        if (model) return CacheRenderModel.forRenderable(this, reference(model));
        const { clickBox, clickHeight } = this.spec ?? {};
        const box = clickBox ?? (clickHeight ? { width: this.size, depth: this.size, height: clickHeight } : null);
        return box ? new ClickBoxModel(box, this) : (null as never);
    }
}
