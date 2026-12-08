import { CollisionType, Entity, LineOfSightMask, Player, Region } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Fx, FxEvent, SimLoc } from "../../core/fx";
import { Rng } from "../../core/rng";
import { gv } from "../../assets";
import { chat } from "../../app/chat";
import { raidEvents } from "../../app/raidEvents";
import type { Gameval } from "../../generated/gamevals";
import { OlmFight, OlmPart } from "../olm/olm";
import { CoxScaling } from "../scaling";
import { toTrainer } from "./coords";
import { FxBridge } from "./FxBridge";
import { LocEntity } from "./LocEntity";
import { OlmPartMob } from "./OlmPartMob";

const PARTS: OlmPart[] = ["head", "left", "right"];

/**
 * Runs the engine-neutral [OlmFight] inside the engine: mirrors the player into the fight each
 * tick, ticks the fight, then turns its effects into engine units, projectiles, graphics and hits.
 */
export class OlmController extends Entity {
    readonly fx: Fx;
    readonly fight: OlmFight;
    private readonly bridge: FxBridge;
    private readonly partMobs = new Map<OlmPart, OlmPartMob>();
    private readonly locs = new Map<number, LocEntity>();
    private readonly fireWalls = new Map<SimNpc, LocEntity>();
    private started = false;

    constructor(
        region: Region,
        private readonly player: Player,
        seed: number,
    ) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        this.bridge = new FxBridge(region, player, (npc) => this.unitOf(npc));
        this.fight = new OlmFight(this.fx, CoxScaling.SOLO_MAXED, () => [this.bridge.sim]);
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

    start() {
        if (this.started) return;
        this.started = true;
        this.fight.rise();
        this.apply(this.fx.drain());
    }

    private ticks = 0;

    override tick() {
        if (!this.started || this.fight.dead) return;
        this.ticks++;
        this.bridge.pull();
        this.fx.tick();
        const sim = this.bridge.sim;
        const targets = sim.alive && this.fight.arena.contains(sim.tile) ? [sim] : [];
        this.fight.tick(targets);
        this.reconcileParts();
        this.apply(this.fx.drain());
        this.syncFireWalls();
        if (this.fight.dead) {
            chat.push(`The Great Olm is defeated in ${(this.ticks * 0.6).toFixed(1)}s.`, "00ff00");
            raidEvents.cleared();
        }
    }

    private unitOf(npc: SimNpc) {
        return [...this.partMobs.values()].find((m) => m.npc === npc) ?? this.partMobs.get("head");
    }

    private apply(events: FxEvent[]) {
        for (const e of this.bridge.apply(events)) {
            switch (e.kind) {
                case "loc-add":
                    this.addLoc(e.loc);
                    break;
                case "loc-del":
                    this.locs.get(e.loc.id)?.remove();
                    this.locs.delete(e.loc.id);
                    break;
                case "loc-anim":
                    this.partMobs.get(e.part as OlmPart)?.play(e.seq);
                    break;
            }
        }
    }

    private reconcileParts() {
        for (const part of PARTS) {
            const npc = part === "head" ? this.fight.head : part === "left" ? this.fight.left : this.fight.right;
            const mob = this.partMobs.get(part);
            if (mob && mob.npc !== npc) {
                if (mob.npc.alive) this.region.removeMob(mob);
                this.partMobs.delete(part);
            }
            if (npc && !this.partMobs.has(part)) {
                const created = new OlmPartMob(this.region, this.partLocation(part), part, npc, this.fight, this.fight.side);
                created.setStats();
                this.region.addMob(created);
                this.partMobs.set(part, created);
            }
            this.partMobs.get(part)?.syncHitpoints();
        }
    }

    /** A part's tiles: five along the wall from its tile, five deep from the arena's edge. */
    private partLocation(part: OlmPart) {
        const t = this.fight.partTile(part);
        return toTrainer({ x: t.x, z: t.z });
    }

    private addLoc(loc: SimLoc) {
        const entity = LocEntity.loc(this.region, toTrainer(loc.tile), gv(loc.type as Gameval));
        this.region.addEntity(entity);
        this.locs.set(loc.id, entity);
    }

    private syncFireWalls() {
        const live = new Set(this.fight.fireWalls);
        for (const [npc, entity] of this.fireWalls) {
            if (live.has(npc)) continue;
            entity.remove();
            this.fireWalls.delete(npc);
        }
        for (const npc of live) {
            if (this.fireWalls.has(npc)) continue;
            const entity = LocEntity.npc(this.region, toTrainer(npc.tile), gv("npc.olm_firewall_npc"));
            this.region.addEntity(entity);
            this.fireWalls.set(npc, entity);
        }
    }
}
