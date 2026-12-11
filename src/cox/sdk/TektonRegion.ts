import { CollisionType, Entity, LineOfSightMask, Player, Region } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { Fx } from "../../core/fx";
import { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { chat } from "../../app/chat";
import { raidEvents } from "../../app/raidEvents";
import { MeleeStyle, TEKTON_THROUGH_PRAYER, TektonFight } from "../rooms/tekton";
import { CoxScaling } from "../scaling";
import { tektonLoadout } from "./CoxLoadout";
import { toSim, toTrainer } from "./coords";
import { FxBridge } from "./FxBridge";
import { RoomRegion } from "./RoomRegion";
import { TektonMob } from "./TektonMob";

/** Runs [TektonFight] each tick against the engine: positions in, swings, sparks and anims out. */
class TektonController extends Entity {
    readonly fight: TektonFight;
    readonly mob: TektonMob;
    private readonly fx: Fx;
    private readonly bridge: FxBridge;
    private ticks = 0;
    private done = false;

    constructor(region: Region, private readonly player: Player, home: Tile, seed: number) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        const scaling = CoxScaling.SOLO_MAXED;
        this.bridge = new FxBridge(region, player, (npc) => (npc === this.fight.npc ? this.mob : undefined));
        this.fight = new TektonFight(this.fx, scaling, home, (_, style) => this.strike(style));
        this.mob = new TektonMob(region, toTrainer(home), this.fight, scaling, (unit) =>
            unit === player ? this.bridge.sim : undefined,
        );
        this.mob.setStats();
        region.addMob(this.mob);
    }

    override get collisionType() {
        return CollisionType.NONE;
    }

    override get lineOfSight() {
        return LineOfSightMask.NONE;
    }

    override get drawOutline() {
        return false;
    }

    override draw() {}

    override create3dModel() {
        return null;
    }

    override tick() {
        if (this.done) return;
        this.ticks++;
        this.fight.npc.tile = toSim(this.mob.location);
        this.bridge.pull();
        this.fx.tick();
        const dead = this.fight.tick([this.bridge.sim]);
        const awake = this.fight.mode === "approach" || this.fight.mode === "stance" || this.fight.mode === "return";
        this.mob.aggro = awake ? this.player : undefined;
        this.mob.syncHitpoints();
        this.bridge.apply(this.fx.drain());
        if (dead) {
            this.done = true;
            const seconds = (this.ticks * 0.6).toFixed(1);
            chat.push(`Tekton defeated in ${seconds}s.`, "00ff00");
            raidEvents.cleared();
        }
    }

    private strike(style: MeleeStyle) {
        this.bridge.npcHit(this.mob, this.mob.weapons[style], style, "melee", TEKTON_THROUGH_PRAYER);
    }
}

/** Tekton's chamber (layout 0): his anvil to the north, the entrance passage to the south. */
export class TektonRegion extends RoomRegion {
    controller: TektonController | null = null;

    constructor(loadouts: Loadout[] = [tektonLoadout]) {
        super(loadouts, "tekton", "Chambers of Xeric: Tekton");
    }

    protected get start() {
        return this.roomTile(16, 4);
    }

    protected setup(player: Player) {
        this.controller = new TektonController(this, player, this.roomTile(15, 18), this.seed);
        this.addEntity(this.controller);
    }
}
