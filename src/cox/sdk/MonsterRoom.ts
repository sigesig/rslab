import { CollisionType, Entity, LineOfSightMask, Player } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Fx } from "../../core/fx";
import { Rng } from "../../core/rng";
import { chat } from "../../app/chat";
import { dropIncomingHits } from "../../boss-kit/win";
import { raidEvents } from "../../app/raidEvents";
import { toSim, toTrainer } from "./coords";
import { FxBridge } from "./FxBridge";
import { MonsterMob } from "./MonsterMob";
import { RoomRegion } from "./RoomRegion";

/** How far a CoX monster notices a raider (huntRange in cox_npcs.toml). */
export const HUNT_RANGE = 12;

/** OSRS magic projectile flight: 1 + (1 + distance) / 3 ticks. */
export const magicDelay = (distance: number) => 1 + Math.floor((1 + distance) / 3);
/** OSRS arrow/thrown flight: 1 + (3 + distance) / 6 ticks. */
export const thrownDelay = (distance: number) => 1 + Math.floor((3 + distance) / 6);

/**
 * Runs a room of ordinary monsters against the engine: keeps every [MonsterMob] and its [SimNpc] in
 * step, wakes monsters when the player comes within their hunt range, and drains the room's effects.
 */
export abstract class MonsterRoomController extends Entity {
    readonly fx: Fx;
    readonly bridge: FxBridge;
    readonly mobs = new Map<SimNpc, MonsterMob>();
    protected ticks = 0;
    protected done = false;
    private stoodDown = false;

    constructor(
        region: RoomRegion,
        readonly player: Player,
        seed: number,
        private readonly title: string,
    ) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        this.bridge = new FxBridge(region, player, (npc) => this.mobs.get(npc));
    }

    protected abstract get cleared(): boolean;

    /** Whether the fight is over and won; the room stands down the tick it turns true. A cleared room is won. */
    protected get won(): boolean {
        return this.cleared;
    }

    /**
     * The fight is won: nothing left in the room may hurt the player. Every mob stops attacking and
     * forgets its target, hits still on their way are dropped. Rooms whose adds die with the boss in
     * the game (Jad's healers, Zuk's minions) kill them in [onWon].
     */
    private standDown() {
        this.stoodDown = true;
        this.onWon();
        for (const mob of this.mobs.values()) {
            mob.calm = true;
            mob.aggro = undefined;
        }
        this.fx.cancelHits();
        this.fx.holdFire = true;
        this.bridge.holdFire = true;
        dropIncomingHits(this.player);
    }

    /** A room that runs again after a win (a new Barrows trip) fights again. */
    private rearm() {
        this.stoodDown = false;
        this.fx.holdFire = false;
        this.bridge.holdFire = false;
        for (const mob of this.mobs.values()) mob.calm = false;
    }

    /** Runs once when the fight is won, before everything left stands down. */
    protected onWon() {}

    /** Kills [npc] where it stands, death animation and all (an add dying with its boss). */
    protected dismiss(npc: SimNpc) {
        if (!npc.alive) return;
        npc.hp = 0;
        this.mobs.get(npc)?.syncHitpoints();
    }

    /** The room's own step between syncing positions in and pushing effects out. */
    protected abstract step(): void;

    /** Whether [mob] may notice the player at all (a frozen demon doesn't). */
    protected awake(mob: MonsterMob): boolean {
        return true;
    }

    protected add<T extends MonsterMob>(mob: T): T {
        this.mobs.set(mob.npc, mob);
        this.region.addMob(mob);
        return mob;
    }

    protected remove(npc: SimNpc) {
        const mob = this.mobs.get(npc);
        if (!mob) return;
        this.mobs.delete(npc);
        this.region.removeMob(mob);
    }

    distanceTo(mob: MonsterMob): number {
        const p = this.player.location;
        const { x, y } = mob.location;
        const dx = Math.max(0, x - p.x, p.x - (x + mob.size - 1));
        const dy = Math.max(0, p.y - y, y - mob.size + 1 - p.y);
        return Math.max(dx, dy);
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
        for (const [npc, mob] of this.mobs) npc.tile = toSim(mob.location);
        this.bridge.pull();
        if (!this.stoodDown && this.won) this.standDown();
        this.fx.tick();
        this.step();
        for (const [npc, mob] of this.mobs) {
            const at = toTrainer(npc.tile);
            if (at.x !== mob.location.x || at.y !== mob.location.y) {
                this.region.clearTileCollisionFlags(mob.location.x, mob.location.y, mob.size);
                if (Math.max(Math.abs(at.x - mob.location.x), Math.abs(at.y - mob.location.y)) === 1) {
                    mob.stepTo(at);
                } else mob.setLocation(at);
                this.region.setTileCollisionFlags(at.x, at.y, mob.size);
            }
            mob.syncHitpoints();
            if (!npc.alive || this.stoodDown) continue;
            if (!this.awake(mob)) {
                mob.aggro = undefined;
                continue;
            }
            if (!mob.aggro && (this.distanceTo(mob) <= HUNT_RANGE || this.player.aggro === mob)) mob.aggro = this.player;
        }
        if (!this.stoodDown && this.won) this.standDown();
        else if (this.stoodDown && !this.won) this.rearm();
        this.bridge.apply(this.fx.drain());
        if (this.cleared) {
            this.done = true;
            chat.push(`${this.title} cleared in ${(this.ticks * 0.6).toFixed(1)}s.`, "00ff00");
            raidEvents.cleared();
        }
    }
}
