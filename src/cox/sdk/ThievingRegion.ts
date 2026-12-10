import { Player } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { Tile } from "../../core/tile";
import { gv } from "../../assets";
import { chat } from "../../app/chat";
import { Chest, GRUB_STACK, ThievingFight } from "../rooms/thieving";
import { CoxScaling } from "../scaling";
import { thievingLoadout } from "./CoxLoadout";
import { toSim, toTrainer, locFacing, locFront } from "./coords";
import { Errands } from "./Errand";
import { MonsterRoomController } from "./MonsterRoom";
import { addBats, addGrubs, grubCount, takeGrubs } from "./RaidItems";
import { RoomRegion } from "./RoomRegion";
import { UseMob } from "./UseMob";

/** The trough's map orientation (2x1, facing west). */
const TROUGH_ORI = 2;

/** The creature keeper's body (2x2, diagonal shape): drawn by the room so it plays its dead pose. */
const KEEPER = { x: 11, z: 14, ori: 3 };

/** A solo maxed raider; the trainer player has no Thieving stat. */
const THIEVING = 99;
/** Pose indices of the scavenger's npc asset: 2 + position in SCAVENGER_SEQS. */
const POSE_READY = 2;
const POSE_EAT = 3;
const POSE_SLEEP = 4;

/** Chests of layout 0 as the cache places them: room x, z and orientation. */
const CHESTS: [number, number, number][] = [[8, 21, 3], [10, 20, 3], [11, 11, 3], [11, 18, 1], [12, 17, 0], [12, 19, 2], [12, 23, 1], [13, 9, 2], [13, 18, 3], [13, 22, 0], [13, 24, 2], [14, 23, 3], [15, 5, 3], [15, 16, 0], [15, 17, 2], [15, 26, 0], [16, 9, 2], [16, 13, 1], [16, 21, 1], [16, 27, 0], [17, 6, 3], [17, 12, 0], [17, 19, 0], [17, 22, 2], [17, 25, 0], [18, 15, 2], [19, 3, 2], [19, 8, 1], [19, 14, 3], [19, 20, 3], [19, 23, 1], [19, 27, 0], [20, 7, 0], [20, 17, 1], [20, 22, 0], [20, 24, 2], [21, 4, 2], [21, 10, 2], [21, 13, 0], [21, 14, 2], [21, 17, 3], [21, 19, 0], [21, 20, 2], [21, 23, 3], [21, 26, 0], [22, 8, 3], [22, 25, 0], [23, 6, 1], [23, 11, 1], [23, 19, 1], [24, 8, 2], [24, 11, 3], [24, 14, 1], [24, 18, 0], [24, 20, 2], [24, 24, 1], [25, 13, 0], [25, 15, 2], [25, 19, 3], [26, 10, 1], [26, 14, 3], [27, 12, 1], [27, 17, 0], [28, 15, 1]];

class ThievingController extends MonsterRoomController {
    readonly fight: ThievingFight;
    private readonly errands: Errands;
    private lastBite = -10;
    private readonly scavenger: UseMob;
    private readonly hay: Tile;

    constructor(
        region: RoomRegion,
        player: Player,
        spots: { chests: { tile: Tile; ori: number }[]; scavenger: Tile; hay: Tile; trough: Tile; keeper: Tile },
        seed: number,
    ) {
        super(region, player, seed, "Thieving");
        this.errands = new Errands(region, player);
        const fight = (this.fight = new ThievingFight(this.fx, CoxScaling.SOLO_MAXED, spots.chests.map((c) => c.tile)));
        spots.chests.forEach((spot, i) => {
            const chest = fight.chests.find((c) => c.tile === spot.tile)!;
            region.addMob(
                new UseMob(region, toTrainer(spot.tile), {
                    name: "Chest",
                    size: 1,
                    option: () => (fight.isOpen(chest) ? null : "Open"),
                    use: () => this.goOpen(chest, spot.ori),
                    model: () => (fight.isOpen(chest) ? "loc.raids_thievingchest_open" : "loc.raids_thievingchest_closed"),
                    rotation: locFacing(spot.ori),
                }),
            );
        });
        const trough = toTrainer(spots.trough);
        region.addMob(
            new UseMob(region, trough, {
                name: "Trough",
                size: 1,
                option: () => (fight.asleep ? null : "Deposit"),
                use: () => this.goDeposit(trough),
                model: () => (fight.trough > 0 ? "loc.raids_thievingchest_foodtrough_full" : "loc.raids_thievingchest_foodtrough_empty"),
                rotation: locFacing(TROUGH_ORI),
                shift: { x: 0.5, y: 0 },
            }),
        );
        region.addMob(
            new UseMob(region, toTrainer(spots.keeper), {
                name: "Creature keeper",
                size: 2,
                option: () => null,
                use: () => {},
                model: () => "loc.raids_thievingchest_creaturekeeper",
                rotation: locFacing(KEEPER.ori, true),
                noOutline: true,
            }),
        );
        this.hay = spots.hay;
        this.scavenger = new UseMob(region, toTrainer(spots.scavenger), {
                name: "Corrupted scavenger",
                size: 2,
                option: () => null,
                use: () => {},
                model: () => (fight.asleep ? "npc.raids_thievingchest_beast_sleeping" : "npc.raids_thievingchest_beast_active"),
                pose: () => (fight.asleep ? POSE_SLEEP : this.ticks - this.lastBite <= 1 ? POSE_EAT : POSE_READY),
                bar: () => ({ now: Math.min(fight.fed, fight.needed), max: fight.needed }),
        });
        region.addMob(this.scavenger);
    }

    protected get cleared() {
        return this.fight.cleared;
    }

    protected step() {
        this.errands.tick();
        this.bridge.sim.tile = toSim(this.player.location);
        if (this.fight.tick()) this.lastBite = this.ticks;
        const bed = toTrainer(this.hay);
        if (this.fight.asleep && this.scavenger.location.y !== bed.y) this.scavenger.setLocation(bed);
        this.bridge.apply(this.fx.drain());
    }

    /** Picks at the lock every tick until it gives, as the game does; only from the chest's front (cache access flags). */
    private goOpen(chest: Chest, ori: number) {
        this.errands.start({
            at: toTrainer(chest.tile),
            size: 1,
            from: locFront(ori),
            act: () => {
                const fight = this.fight;
                if (fight.isOpen(chest)) return 0;
                this.player.playAnimation(gv("seq.human_pickpocket"));
                if (!fight.pick(THIEVING, false)) return 1;
                this.bridge.sim.tile = toSim(this.player.location);
                const found = fight.open(chest, this.bridge.sim, THIEVING);
                this.bridge.apply(this.fx.drain());
                if (!found) return 0;
                if (found.bats > 0) {
                    const kept = addBats(this.player, found.bats);
                    chat.push(kept < found.bats ? "You find some psykk bats, but can't carry them all." : "You find some psykk bats.");
                }
                if (found.grubs > 0) {
                    const kept = addGrubs(this.player, Math.min(found.grubs, GRUB_STACK - grubCount(this.player)), GRUB_STACK);
                    chat.push(kept > 0 ? "You find some cavern grubs." : "You can't carry any more grubs.");
                }
                return 0;
            },
        });
    }

    private goDeposit(at: { x: number; y: number }) {
        this.errands.start({
            at,
            size: 1,
            act: () => {
                const carried = grubCount(this.player);
                if (carried === 0) {
                    chat.push("You have no grubs to put in the trough.");
                    return 0;
                }
                const taken = this.fight.deposit(carried);
                takeGrubs(this.player, taken);
                this.player.playAnimation(gv("seq.human_pickuptable"));
                chat.push(`You tip ${taken} grubs into the trough.`);
                return 0;
            },
        });
    }
}

/**
 * The creature keeper's room (layout 0): chests through the cave, the scavenger by its trough in
 * the west passage out; once full it lies down on the straw beside it.
 */
export class ThievingRegion extends RoomRegion {
    controller: ThievingController | null = null;

    constructor(loadouts: Loadout[] = [thievingLoadout]) {
        super(loadouts, "thieving", "Chambers of Xeric: Thieving");
    }

    protected get start() {
        return this.roomTile(16, 2);
    }

    protected setup(player: Player) {
        const t = (x: number, z: number) => this.roomTile(x, z);
        this.controller = new ThievingController(
            this,
            player,
            { chests: CHESTS.map(([x, z, ori]) => ({ tile: t(x, z), ori })), scavenger: t(7, 14), hay: t(7, 17), trough: t(7, 13), keeper: t(KEEPER.x, KEEPER.z) },
            this.seed,
        );
        this.addEntity(this.controller);
    }
}
