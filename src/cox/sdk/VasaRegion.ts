import { CollisionType, Entity, LineOfSightMask, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Fx, FxEvent } from "../../core/fx";
import { Rng } from "../../core/rng";
import { Tile } from "../../core/tile";
import { VASA_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { raidEvents } from "../../app/raidEvents";
import { VASA_CRYSTAL_SIZE, VASA_SIZE, VasaCrystal, VasaFight } from "../rooms/vasa";
import { CoxScaling } from "../scaling";
import { vasaLoadout } from "./CoxLoadout";
import { toSim, toTrainer } from "./coords";
import { FxBridge } from "./FxBridge";
import { LocEntity } from "./LocEntity";
import { RoomMob } from "./RoomMob";
import { RoomRegion } from "./RoomRegion";

/** Protect from Missiles reduces his boulders rather than blocking them (guess: half). */
const BOULDER_PROTECTED = 0.5;
const BASE = { defence: 175, magic: 230, ranged: 230 };

class VasaController extends Entity {
    readonly fight: VasaFight;
    private readonly fx: Fx;
    private readonly bridge: FxBridge;
    private readonly vasa: RoomMob;
    private readonly crystalMobs = new Map<VasaCrystal, RoomMob>();
    private readonly locs = new Map<number, LocEntity>();
    private readonly boulder = new RangedWeapon();
    private ticks = 0;
    private done = false;

    constructor(region: RoomRegion, private readonly player: Player, centre: Tile, crystals: Tile[], flame: Tile, seed: number) {
        super(region, { x: 0, y: 0 });
        this.fx = new Fx(new Rng(seed));
        const s = CoxScaling.SOLO_MAXED;
        this.bridge = new FxBridge(region, player, (npc) => this.unitOf(npc));
        this.fight = new VasaFight(this.fx, s, centre, crystals, flame, s.defence(BASE.defence), {
            boulderHit: () => this.bridge.npcHit(this.vasa, this.boulder, "range", "missiles", BOULDER_PROTECTED),
            walkable: (t) => !region.isMapBlocked(t.x, 63 - t.z, 1),
            restoreDefence: (n) => {
                this.vasa.currentStats.defence = Math.min(this.vasa.stats.defence, this.vasa.currentStats.defence + n);
            },
        });
        const fight = this.fight;
        this.vasa = new RoomMob(region, fight.vasa, {
            name: () => (fight.mode === "dormant" ? "Rocks" : "Vasa Nistirio"),
            npc: "npc.raids_vasanistirio_walking",
            seqs: VASA_SEQS,
            size: VASA_SIZE,
            stats: { attack: 1, strength: 1, defence: s.defence(BASE.defence), range: s.offence(BASE.ranged), magic: s.offence(BASE.magic) },
            bonuses: () => ({
                attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 100 },
                defence: { stab: 170, slash: 190, crush: 40, magic: 400, range: 40 },
                other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
            }),
            hit: (rolled, style) => fight.hit(fight.vasa, rolled, style),
            moveGoal: () => fight.moveGoal,
            idleSeq: () => (fight.mode === "dormant" ? "seq.vasa_dormant" : fight.mode === "siphon" ? "seq.vasa_heal_idle" : "seq.vasa_idle"),
            walkSeq: () => "seq.vasa_walk",
            deathSeq: "seq.vasa_death",
            regenTicks: 10,
        }, toTrainer(centre));
        region.addMob(this.vasa);
        this.apply(this.fx.drain());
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

    private unitOf(npc: SimNpc) {
        if (npc === this.fight.vasa) return this.vasa;
        return [...this.crystalMobs.values()].find((m) => m.npc === npc);
    }

    override tick() {
        if (this.done) return;
        this.ticks++;
        this.fight.vasa.tile = toSim(this.vasa.location);
        this.bridge.pull();
        this.fx.tick();
        const dead = this.fight.tick([this.bridge.sim]);
        this.vasa.aggro = this.fight.mode === "dormant" || dead ? undefined : this.player;
        this.vasa.syncHitpoints();
        this.reconcileCrystals();
        this.apply(this.fx.drain());
        if (dead) {
            this.done = true;
            chat.push(`Vasa Nistirio defeated in ${(this.ticks * 0.6).toFixed(1)}s.`, "00ff00");
            raidEvents.cleared();
        }
    }

    /** The glowing crystal is attackable; a broken one's unit is replaced when Vasa relights it. */
    private reconcileCrystals() {
        for (const crystal of this.fight.crystals) {
            const mob = this.crystalMobs.get(crystal);
            const usable = mob && mob.dying < 0 && this.region.hasUnit(mob);
            if (crystal.active && crystal.npc.alive && !usable) this.addCrystal(crystal);
            else if (!crystal.active && mob && usable && crystal.npc.alive) {
                this.region.removeMob(mob);
                this.crystalMobs.delete(crystal);
            }
            this.crystalMobs.get(crystal)?.syncHitpoints();
        }
    }

    private addCrystal(crystal: VasaCrystal) {
        const fight = this.fight;
        const mob = new RoomMob(this.region, crystal.npc, {
            name: "Glowing crystal",
            npc: "npc.raids_vasanistirio_crystal",
            seqs: [],
            size: VASA_CRYSTAL_SIZE,
            stats: { attack: 1, strength: 1, defence: 100, range: 1, magic: 100 },
            bonuses: () => ({
                attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                defence: { stab: -5, slash: 180, crush: 180, magic: 0, range: 0 },
                other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
            }),
            hit: (rolled, style) => fight.hit(crystal.npc, rolled, style),
            regenTicks: 9,
        }, toTrainer(crystal.npc.tile));
        this.region.addMob(mob);
        this.crystalMobs.set(crystal, mob);
    }

    private apply(events: FxEvent[]) {
        for (const e of this.bridge.apply(events)) {
            if (e.kind === "loc-add") {
                const size = e.loc.type === "loc.raids_vasanistirio_fire" ? 2 : VASA_CRYSTAL_SIZE;
                const entity = LocEntity.loc(this.region, toTrainer(e.loc.tile), gv(e.loc.type as Gameval), size);
                this.region.addEntity(entity);
                this.locs.set(e.loc.id, entity);
            } else if (e.kind === "loc-del") {
                this.locs.get(e.loc.id)?.remove();
                this.locs.delete(e.loc.id);
            }
        }
    }
}

/** Vasa Nistirio's chamber (layout 0): four crystals in the corners, the entrance to the south. */
export class VasaRegion extends RoomRegion {
    controller: VasaController | null = null;

    constructor(loadouts: Loadout[] = [vasaLoadout]) {
        super(loadouts, "vasa", "Chambers of Xeric: Vasa Nistirio");
    }

    protected get start() {
        return this.roomTile(15, 2);
    }

    protected setup(player: Player) {
        const crystals = [
            this.roomTile(6, 23),
            this.roomTile(23, 23),
            this.roomTile(6, 5),
            this.roomTile(23, 5),
        ];
        this.controller = new VasaController(this, player, this.roomTile(14, 13), crystals, this.roomTile(15, 1), this.seed);
        this.addEntity(this.controller);
    }
}
