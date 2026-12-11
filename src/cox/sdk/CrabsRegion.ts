import { MeleeWeapon, Player } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { Tile } from "../../core/tile";
import { CRAB_SEQS, ENERGY_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { Colour, Crab, CrabsFight, CrystalKind, Heading } from "../rooms/crabs";
import { CoxScaling } from "../scaling";
import { crabsLoadout } from "./CoxLoadout";
import { toSim, toTrainer, locFacing } from "./coords";
import { Errands } from "./Errand";
import { MonsterMob, fixedMax } from "./MonsterMob";
import { MonsterRoomController } from "./MonsterRoom";
import { addHammer, canSmash } from "./RaidItems";
import { RoomRegion } from "./RoomRegion";
import { UseMob } from "./UseMob";

/** Guess (docs/quirks.md): a crab bites for up to 5. */
const BITE_MAX = 5;

const CRAB_MODEL: Record<Colour, Gameval> = {
    white: "npc.raids_lasercrabs_crab_grey",
    red: "npc.raids_lasercrabs_crab_red",
    green: "npc.raids_lasercrabs_crab_green",
    blue: "npc.raids_lasercrabs_crab_blue",
};
const ORB_MODEL: Record<Colour, Gameval> = {
    white: "npc.raids_lasercrabs_energy_white",
    red: "npc.raids_lasercrabs_energy_red",
    green: "npc.raids_lasercrabs_energy_green",
    blue: "npc.raids_lasercrabs_energy_blue",
};
const CRYSTAL_MODEL: Record<CrystalKind, Gameval> = {
    black: "loc.raids_lasercrabs_smallcrystal_black",
    cyan: "loc.raids_lasercrabs_smallcrystal_cyan",
    magenta: "loc.raids_lasercrabs_smallcrystal_magenta",
    yellow: "loc.raids_lasercrabs_smallcrystal_yellow",
};

const NO_BONUSES = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};

class CrabsController extends MonsterRoomController {
    readonly fight: CrabsFight;
    private readonly errands: Errands;
    private readonly bite = fixedMax(new MeleeWeapon(), BITE_MAX);
    private readonly crabMobs = new Map<Crab, MonsterMob>();
    private stopAttacking = false;

    constructor(
        region: RoomRegion,
        player: Player,
        spots: { orb: Tile; heading: Heading; crabs: Tile[]; crystals: { tile: Tile; kind: CrystalKind; ori: number }[]; hammer: Tile },
        seed: number,
    ) {
        super(region, player, seed, "Jewelled crabs");
        this.errands = new Errands(region, player);
        const walkable = (t: Tile) => {
            const at = toTrainer(t);
            return !region.isMapBlocked(at.x, at.y, 1);
        };
        const fight = (this.fight = new CrabsFight(this.fx, CoxScaling.SOLO_MAXED, spots, walkable));
        for (const crab of fight.crabs) {
            const mob = new MonsterMob(region, toTrainer(crab.npc.tile), crab.npc, {
                name: "Jewelled Crab",
                npc: "npc.raids_lasercrabs_crab_grey",
                model: () => CRAB_MODEL[crab.colour],
                seqs: CRAB_SEQS,
                size: 1,
                stats: { attack: 150, strength: 1, defence: 1, range: 1, magic: 1 },
                bonuses: NO_BONUSES,
                attackSpeed: 4,
                reach: 1,
                idle: "seq.horror_crab_ready",
                walk: "seq.horror_crab_walk",
                death: "seq.horror_crab_hide",
                regenTicks: 1,
                stationary: true,
                noHealthBar: true,
                faces: () => (fight.facesRaider(crab, toSim(this.player.location)) ? this.player : null),
                attack: () => false,
                hit: (_rolled, style) => {
                    fight.paint(crab, style);
                    this.stopAttacking = true;
                    return 0;
                },
                options: () => [{ option: "Smash", use: () => this.goSmash(crab) }],
            });
            this.crabMobs.set(crab, mob);
            this.add(mob);
        }
        this.add(
            new MonsterMob(region, toTrainer(fight.orb.tile), fight.orb, {
                name: "Energy focus",
                npc: "npc.raids_lasercrabs_energy_white",
                model: () => ORB_MODEL[fight.colour],
                seqs: ENERGY_SEQS,
                size: 1,
                stats: { attack: 1, strength: 1, defence: 1, range: 1, magic: 1 },
                bonuses: NO_BONUSES,
                attackSpeed: 1,
                reach: 1,
                idle: "seq.stoneglow",
                walk: "seq.stoneglow",
                death: "seq.stoneglow",
                regenTicks: 100,
                stationary: true,
                targetable: false,
                attack: () => false,
            }),
        );
        spots.crystals.forEach((spot, i) => {
            const crystal = fight.crystals[i];
            region.addMob(
                new UseMob(region, toTrainer(spot.tile), {
                    name: "Crystal",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => (crystal.lit ? "loc.raids_lasercrabs_smallcrystal_white" : CRYSTAL_MODEL[crystal.kind]),
                    rotation: locFacing(spot.ori),
                }),
            );
        });
        let hammerTaken = false;
        const hammerAt = toTrainer(spots.hammer);
        region.addMob(
            new UseMob(region, hammerAt, {
                name: "Hammer",
                size: 1,
                option: () => (hammerTaken ? null : "Take"),
                use: () =>
                    this.errands.start({
                        at: hammerAt,
                        size: 1,
                        act: () => {
                            if (hammerTaken) return 0;
                            if (!addHammer(this.player)) {
                                chat.push("You don't have enough inventory space.");
                                return 0;
                            }
                            hammerTaken = true;
                            this.player.playAnimation(gv("seq.human_pickuptable"));
                            return 0;
                        },
                    }),
                model: () => (hammerTaken ? null : "loc.raids_lasercrabs_hammer"),
            }),
        );
    }

    protected get cleared() {
        return this.fight.cleared;
    }

    /** Crabs and the orb move by the room's rules, never the engine's. */
    protected override awake() {
        return false;
    }

    protected step() {
        this.errands.tick();
        if (this.stopAttacking) {
            this.stopAttacking = false;
            this.player.interruptCombat();
            this.player.attackDelay = 0;
        }
        const sim = this.bridge.sim;
        sim.tile = toSim(this.player.location);
        const biters = this.region.world.getReadyTimer > 0 ? [] : this.fight.tick(sim);
        for (const biter of biters) {
            const mob = this.crabMobs.get(biter)!;
            mob.play("seq.horror_crab_attack");
            this.bridge.npcHit(mob, this.bite, "crush", "melee", 0);
        }
        if (this.fight.cleared) {
            for (const mob of this.crabMobs.values()) mob.npc.hp = 0;
            this.fight.orb.hp = 0;
        }
        this.bridge.apply(this.fx.drain());
    }

    private goSmash(crab: Crab) {
        const mob = this.crabMobs.get(crab)!;
        this.errands.start({
            at: { ...mob.location },
            size: 1,
            act: () => {
                if (!canSmash(this.player)) {
                    chat.push("You need a hammer or a blunt weapon to smash the crab's shell.");
                    return 0;
                }
                this.player.playAnimation(gv("seq.human_rockhammer_hit"));
                this.fight.smash(crab);
                chat.push("You smash the crab's shell, stunning it.");
                return 0;
            },
        });
    }
}

/**
 * The jewelled crab room (layout 0): the carving sends its orb east from the west wall; four dark
 * crystals stand in the cave for the orb to light, and the room's hammer lies by the entrance.
 */
export class CrabsRegion extends RoomRegion {
    controller: CrabsController | null = null;

    constructor(loadouts: Loadout[] = [crabsLoadout]) {
        super(loadouts, "crabs", "Chambers of Xeric: Jewelled crabs");
    }

    protected get start() {
        return this.roomTile(16, 2);
    }

    protected setup(player: Player) {
        const t = (x: number, z: number) => this.roomTile(x, z);
        this.controller = new CrabsController(
            this,
            player,
            {
                orb: t(13, 9),
                heading: "east",
                crabs: [t(16, 13), t(19, 16), t(20, 11), t(22, 12), t(21, 14), t(18, 10), t(17, 19), t(17, 14)],
                crystals: [
                    { tile: t(19, 12), kind: "black", ori: 2 },
                    { tile: t(23, 15), kind: "cyan", ori: 3 },
                    { tile: t(18, 18), kind: "magenta", ori: 1 },
                    { tile: t(15, 22), kind: "yellow", ori: 0 },
                ],
                hammer: t(15, 1),
            },
            this.seed,
        );
        this.addEntity(this.controller);
    }
}
