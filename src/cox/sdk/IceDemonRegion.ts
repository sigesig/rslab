import { MagicWeapon, Player, RangedWeapon } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { Tile } from "../../core/tile";
import { ICE_DEMON_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { Brazier, DEMON_SIZE, IceDemonFight, KINDLING_STACK, kindlingYield, saplingDepleteOdds } from "../rooms/icedemon";
import { CoxScaling } from "../scaling";
import { iceDemonLoadout } from "./CoxLoadout";
import { toSim, toTrainer } from "./coords";
import { Errands } from "./Errand";
import { MonsterMob, fixedMax } from "./MonsterMob";
import { MonsterRoomController, magicDelay, thrownDelay } from "./MonsterRoom";
import { Axe, Tinderbox, addKindling, kindlingCount, takeKindling } from "./RaidItems";
import { RoomRegion } from "./RoomRegion";
import { UseMob } from "./UseMob";

const ATTACK_MAX = 30;
const REACH = 10;
const FREEZE_TICKS = 8;
const CHOP_TICKS = 3;
const LIGHT_TICKS = 2;
const SAPLING_RESPAWN = 30;
/** A solo maxed raider; the trainer player has no woodcutting or firemaking stats. */
const SKILL = 99;

/** A loc's facing in radians: a quarter turn per orientation, an eighth more for diagonal (type 11) locs. */
const facing = (ori: number, diagonal = false) => (-ori * Math.PI) / 2 - (diagonal ? Math.PI / 4 : 0);

interface Sapling {
    at: Tile;
    ori: number;
    regrowAt: number;
}

class IceDemonController extends MonsterRoomController {
    readonly fight: IceDemonFight;
    private readonly errands: Errands;
    private readonly snowball = fixedMax(new RangedWeapon(), ATTACK_MAX);
    private readonly burst = fixedMax(new MagicWeapon(), ATTACK_MAX);

    constructor(
        region: RoomRegion,
        player: Player,
        spots: { demon: Tile; braziers: { tile: Tile; ori: number; diagonal: boolean }[]; fiends: Tile[]; saplings: Sapling[] },
        seed: number,
    ) {
        super(region, player, seed, "Ice demon");
        const s = CoxScaling.SOLO_MAXED;
        this.errands = new Errands(region, player);
        this.fight = new IceDemonFight(this.fx, s, { demon: spots.demon, braziers: spots.braziers.map((b) => b.tile), fiends: spots.fiends });
        const fight = this.fight;
        this.add(
            new MonsterMob(region, toTrainer(fight.demon.tile), fight.demon, {
                name: "Ice demon",
                npc: "npc.raids_icedemon_combat",
                model: () => (fight.thawed ? "npc.raids_icedemon_combat" : "npc.raids_icedemon_noncombat"),
                seqs: ICE_DEMON_SEQS,
                size: DEMON_SIZE,
                stats: { attack: 1, strength: 1, defence: s.defence(160), range: s.offence(390), magic: s.offence(390) },
                bonuses: {
                    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                    defence: { stab: 70, slash: 70, crush: 110, magic: 40, range: 140 },
                    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                },
                attackSpeed: 3,
                reach: REACH,
                idle: "seq.demon_ready",
                walk: "seq.demon_walk",
                death: "seq.demon_death",
                regenTicks: 100,
                targetable: () => fight.thawed,
                attack: (mob) => this.attack(mob),
                hit: (rolled) => fight.hit(rolled, "other"),
                uncappedHits: true,
            }),
        );
        spots.braziers.forEach((spot, i) => {
            const brazier = fight.braziers[i];
            region.addMob(
                new UseMob(region, toTrainer(spot.tile), {
                    name: "Brazier",
                    size: 1,
                    option: () => (fight.thawed || brazier.lit ? null : "Light"),
                    use: () => this.goLight(brazier),
                    model: () => (brazier.lit ? "loc.raids_icedemon_brazier_lit" : "loc.raids_icedemon_brazier_unlit"),
                    rotation: facing(spot.ori, spot.diagonal),
                }),
            );
        });
        for (const fiend of fight.fiends) {
            region.addMob(
                new UseMob(region, toTrainer(fiend.npc.tile), {
                    name: "Icefiend",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => (fight.thawed ? null : "npc.raids_icefiend"),
                }),
            );
        }
        for (const sapling of spots.saplings) {
            region.addMob(
                new UseMob(region, toTrainer(sapling.at), {
                    name: "Sapling",
                    size: 1,
                    option: () => (this.ticks >= sapling.regrowAt ? "Chop" : null),
                    use: () => this.goChop(sapling),
                    model: () => (this.ticks >= sapling.regrowAt ? "loc.raids_woodsource_roots" : "loc.raids_woodsource_roots_depleted"),
                    rotation: facing(sapling.ori),
                }),
            );
        }
    }

    protected get cleared() {
        return this.fight.cleared;
    }

    protected step() {
        this.errands.tick();
        this.fight.tick();
    }

    protected override awake() {
        return this.fight.thawed;
    }

    private goChop(sapling: Sapling) {
        this.errands.start({
            at: toTrainer(sapling.at),
            size: 1,
            act: () => {
                if (this.ticks < sapling.regrowAt) return 0;
                if (!this.player.inventory.some((item) => item instanceof Axe)) {
                    chat.push("You need an axe to chop the sapling.");
                    return 0;
                }
                this.player.playAnimation(gv("seq.human_woodcutting_dragon_axe"));
                const cut = addKindling(this.player, kindlingYield(this.fx, SKILL), KINDLING_STACK);
                if (cut === 0) {
                    chat.push("You don't have enough inventory space.");
                    return 0;
                }
                chat.push("You cut some kindling from the sapling.");
                if (this.fx.random.nextInt(saplingDepleteOdds(1)) === 0) {
                    sapling.regrowAt = this.ticks + SAPLING_RESPAWN;
                    return 0;
                }
                return CHOP_TICKS;
            },
        });
    }

    private goLight(brazier: Brazier) {
        this.errands.start({
            at: toTrainer(brazier.tile),
            size: 1,
            act: () => {
                const fight = this.fight;
                if (brazier.lit || fight.thawed) return 0;
                if (fight.remaining(brazier) > 0) {
                    const carried = kindlingCount(this.player);
                    if (carried === 0) {
                        chat.push(`The brazier needs ${fight.remaining(brazier)} more kindling.`);
                        return 0;
                    }
                    takeKindling(this.player, fight.feed(brazier, carried));
                    const left = fight.remaining(brazier);
                    if (left > 0) {
                        chat.push(`You add kindling to the brazier. It needs ${left} more.`);
                        return 0;
                    }
                }
                if (!this.player.inventory.some((item) => item instanceof Tinderbox)) {
                    chat.push("You need a tinderbox to light the brazier.");
                    return 0;
                }
                this.player.playAnimation(gv("seq.human_createfire"));
                if (fight.light(brazier, SKILL)) {
                    this.bridge.apply(this.fx.drain());
                    return 0;
                }
                return LIGHT_TICKS;
            },
        });
    }

    /** Both attacks land on the 3x3 round the tile the player stood on, so stepping away dodges them. */
    private attack(mob: MonsterMob): boolean {
        if (!this.fight.thawed) return false;
        const sim = this.bridge.sim;
        const at = toSim(this.player.location);
        const distance = this.distanceTo(mob);
        const snowball = this.fight.chooseAttack(sim) === "snowball";
        const delay = snowball ? thrownDelay(distance) : magicDelay(distance);
        const travel: Gameval = snowball ? "spotanim.raids_icedemon_iceball_travel" : "spotanim.ice_burst_travel";
        const impact: Gameval = snowball ? "spotanim.raids_icedemon_iceball_hit" : "spotanim.ice_burst_impact";
        mob.play(snowball ? "seq.demon_attack" : "seq.demon_casting");
        this.fx.projectile(mob.npc, at, travel, delay);
        this.fx.later(delay, () => {
            this.fx.spot(impact, at);
            const p = toSim(this.player.location);
            if (Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z)) > 1) return;
            const damage = snowball
                ? this.bridge.npcHit(mob, this.snowball, "range", "missiles", 0)
                : this.bridge.npcHit(mob, this.burst, "magic", "magic", 0);
            if (!snowball && damage > 0) this.player.freeze(FREEZE_TICKS);
        });
        this.bridge.apply(this.fx.drain());
        return true;
    }
}

/** The ice demon's cavern (layout 0): the demon frozen in the west behind four braziers, saplings east. */
export class IceDemonRegion extends RoomRegion {
    controller: IceDemonController | null = null;

    constructor(loadouts: Loadout[] = [iceDemonLoadout]) {
        super(loadouts, "iceDemon", "Chambers of Xeric: Ice demon");
    }

    protected get start() {
        return this.roomTile(16, 1);
    }

    protected setup(player: Player) {
        const t = (x: number, z: number) => this.roomTile(x, z);
        const saplings: [number, number, number][] = [
            [21, 5, 3], [22, 9, 2], [22, 18, 2], [23, 11, 3], [23, 15, 1], [23, 20, 1], [24, 6, 1],
            [24, 18, 3], [25, 7, 0], [25, 15, 0], [26, 9, 2], [26, 10, 1], [26, 11, 0],
        ];
        this.controller = new IceDemonController(
            this,
            player,
            {
                demon: t(7, 21),
                braziers: [
                    { tile: t(8, 18), ori: 2, diagonal: false },
                    { tile: t(8, 25), ori: 0, diagonal: false },
                    { tile: t(11, 20), ori: 1, diagonal: true },
                    { tile: t(11, 23), ori: 0, diagonal: true },
                ],
                fiends: [t(11, 21), t(11, 22), t(9, 25), t(9, 18)],
                saplings: saplings.map(([x, z, ori]) => ({ at: t(x, z), ori, regrowAt: 0 })),
            },
            this.seed,
        );
        this.addEntity(this.controller);
    }
}
