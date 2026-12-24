import { CollisionType, Entity, InvisibleMovementBlocker, LineOfSightMask, Player, Region } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Fx, FxEvent, SimLoc } from "../../core/fx";
import { Rng } from "../../core/rng";
import { tileKey } from "../../core/tile";
import { gv } from "../../assets";
import { chat } from "../../app/chat";
import { raidEvents } from "../../app/raidEvents";
import type { Gameval } from "../../generated/gamevals";
import { OlmFight, OlmPart } from "../olm/olm";
import { douser } from "../olm/douse";
import { LocOps, besideFootprint } from "../../boss-kit/LocOp";
import { pouchOf } from "../../site/runePouch";
import { UseMob } from "./UseMob";
import { WATER_OBJ_BY_ID, waterItem } from "./RaidItems";
import { CoxScaling } from "../scaling";
import { toTrainer } from "./coords";
import { FxBridge } from "./FxBridge";
import { npcHitChance } from "./npcAccuracy";
import { LocEntity } from "./LocEntity";
import { OlmPartMob } from "./OlmPartMob";

/** Wiki infobox: the head's levels and attack bonuses. */
const OLM_ATTACK = { magic: { level: 250, bonus: 60 }, ranged: { level: 250, bonus: 60 } };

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
    private readonly fireWalls = new Map<SimNpc, { look: LocEntity; use: UseMob }>();
    /** What keeps the player off the fire walls' tiles, from before the flames stand on them. */
    private readonly blockers = new Map<string, InvisibleMovementBlocker>();
    private readonly ops: LocOps;
    private started = false;

    constructor(
        region: Region,
        private readonly player: Player,
        seed: number,
    ) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        this.bridge = new FxBridge(region, player, (npc) => this.unitOf(npc));
        this.fight = new OlmFight(this.fx, CoxScaling.SOLO_MAXED, () => [this.bridge.sim], (style) => {
            const attack = OLM_ATTACK[style];
            return this.fx.random.next() < npcHitChance(attack.level, attack.bonus, style, this.player);
        });
        this.ops = new LocOps(region, player);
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
        this.reconcileParts();
        this.apply(this.fx.drain());
    }

    private ticks = 0;

    override tick() {
        if (!this.started || this.fight.dead) return;
        this.ticks++;
        this.ops.tick();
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
        this.syncBlockers();
        const live = new Set(this.fight.fireWalls);
        for (const [npc, { look, use }] of this.fireWalls) {
            if (live.has(npc)) continue;
            look.remove();
            this.region.removeMob(use);
            this.fireWalls.delete(npc);
        }
        for (const npc of live) {
            if (this.fireWalls.has(npc)) continue;
            const at = toTrainer(npc.tile);
            const look = LocEntity.npc(this.region, at, gv("npc.olm_firewall_npc"));
            this.region.addEntity(look);
            const from = besideFootprint(npc.tile.x, npc.tile.z, 1, 1).map(toTrainer);
            const use = new UseMob(this.region, at, {
                name: "Fire",
                size: 1,
                option: () => "Douse",
                use: () => this.ops.start(from, () => this.douse(npc)),
                model: () => null,
                clickHeight: 1,
                noOutline: true,
                passable: true,
            });
            this.region.addMob(use);
            this.fireWalls.set(npc, { look, use });
        }
    }

    private syncBlockers() {
        const closed = new Map(this.fight.closedTiles.map((t) => [tileKey(t), t]));
        for (const [key, blocker] of this.blockers) {
            if (closed.has(key)) continue;
            blocker.dying = 0;
            this.region.removeEntity(blocker);
            this.blockers.delete(key);
        }
        for (const [key, t] of closed) {
            if (this.blockers.has(key)) continue;
            const blocker = new InvisibleMovementBlocker(this.region, toTrainer(t));
            this.region.addEntity(blocker);
            this.blockers.set(key, blocker);
        }
    }

    /** Puts out one segment with water carried, else with the cheapest water or ice spell the player can cast. */
    private douse(npc: SimNpc) {
        if (!this.fireWalls.has(npc)) return;
        const player = this.player;
        const inventory = player.inventory.map((item) => (item ? (WATER_OBJ_BY_ID.get(item.cacheItemId as number) ?? null) : null));
        const held = [player.equipment.weapon?.itemName, player.equipment.offhand?.itemName].filter((name): name is NonNullable<typeof name> => !!name);
        const pouch = pouchOf(player);
        const found = douser(inventory, player.stats.magic, held, (cost) => Object.keys(cost).length === 0 || pouch?.has(cost) === true);
        if (!found) {
            chat.push("You need some water to douse the flames.");
            return;
        }
        if (!this.fight.douse(npc)) return;
        if ("item" in found) player.inventory[found.item] = waterItem(found.emptied as Gameval);
        else {
            if (Object.keys(found.cost).length > 0) pouch?.pay(found.cost);
            player.playAnimation(gv("seq.human_caststrike_staff"));
        }
        this.fx.spot("spotanim.waterstrike_impact", npc.tile);
        this.apply(this.fx.drain());
        chat.push("You douse the flames.");
        this.syncFireWalls();
    }
}
