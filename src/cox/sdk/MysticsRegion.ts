import { MagicWeapon, MeleeWeapon, Player } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { MYSTIC_SEQS } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { MYSTIC_SIZE, MysticsFight } from "../rooms/mystics";
import { CoxScaling } from "../scaling";
import { mysticsLoadout } from "./CoxLoadout";
import { toTrainer } from "./coords";
import { MonsterMob, beside, fixedMax } from "./MonsterMob";
import { MonsterRoomController, magicDelay } from "./MonsterRoom";
import { RoomRegion } from "./RoomRegion";
import { MYSTIC_SPELL } from "../projectiles";

const PUNCH_MAX = 20;
const SPELL_MAX = 25;
/** Protect from Magic roughly halves their spells (wiki); it blocks the punch outright. */
const MAGIC_FACTOR = 0.5;
const REACH = 10;

const SPELLS: Record<"fire" | "vulnerability", { travel: Gameval; impact: Gameval }> = {
    fire: { travel: "spotanim.fireblast_travel", impact: "spotanim.fireblast_impact" },
    vulnerability: { travel: "spotanim.vulnerability_travel", impact: "spotanim.vulnerability_impact" },
};

class MysticsController extends MonsterRoomController {
    readonly fight: MysticsFight;
    private readonly punch = fixedMax(new MeleeWeapon(), PUNCH_MAX);
    private readonly spell = fixedMax(new MagicWeapon(), SPELL_MAX);

    constructor(region: RoomRegion, player: Player, spots: { x: number; z: number }[], seed: number) {
        super(region, player, seed, "Skeletal Mystics");
        const s = CoxScaling.SOLO_MAXED;
        this.fight = new MysticsFight(this.fx, s, spots);
        for (const npc of this.fight.mystics) {
            this.add(
                new MonsterMob(region, toTrainer(npc.tile), npc, {
                    name: "Skeletal Mystic",
                    npc: "npc.raids_skeletonmystic_a",
                    seqs: MYSTIC_SEQS,
                    size: MYSTIC_SIZE,
                    stats: { attack: s.offence(140), strength: s.offence(140), defence: s.defence(187), range: 1, magic: s.offence(140) },
                    bonuses: {
                        attack: { stab: 85, slash: 85, crush: 85, magic: 40, range: 0 },
                        defence: { stab: 155, slash: 155, crush: 75, magic: 140, range: 115 },
                        other: { meleeStrength: 50, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                    },
                    attackSpeed: 4,
                    reach: REACH,
                    idle: "seq.skeleton_update_ready",
                    walk: "seq.skeleton_update_walk",
                    death: "seq.skeleton_update_death",
                    regenTicks: 25,
                    attack: (mob) => this.attack(mob),
                }),
            );
        }
    }

    protected get cleared() {
        return this.fight.cleared;
    }

    protected step() {}

    private attack(mob: MonsterMob): boolean {
        const attack = this.fight.chooseAttack(beside(mob, this.player), this.bridge.sim.overhead === "magic");
        if (attack === "punch") {
            if (!beside(mob, this.player)) return false;
            mob.play("seq.skeleton_update_attack_sword");
            this.bridge.npcHit(mob, this.punch, "crush", "melee", 0);
            return true;
        }
        const spell = SPELLS[attack];
        const delay = magicDelay(this.distanceTo(mob));
        mob.play("seq.skeleton_update_mage_casting");
        this.fx.projectile(mob.npc, this.bridge.sim, spell.travel, delay, MYSTIC_SPELL);
        this.fx.later(delay, () => this.fx.spot(spell.impact, this.bridge.sim));
        this.bridge.npcHit(mob, this.spell, "magic", "magic", MAGIC_FACTOR, delay);
        this.bridge.apply(this.fx.drain());
        return true;
    }
}

/** The Skeletal Mystics' cavern (layout 0): three of them spread over the cave north of the entrance. */
export class MysticsRegion extends RoomRegion {
    controller: MysticsController | null = null;

    constructor(loadouts: Loadout[] = [mysticsLoadout]) {
        super(loadouts, "mystics", "Chambers of Xeric: Skeletal Mystics");
    }

    protected get start() {
        return this.roomTile(16, 2);
    }

    protected setup(player: Player) {
        const spots = [this.roomTile(14, 14), this.roomTile(19, 17), this.roomTile(17, 21), this.roomTile(9, 21), this.roomTile(25, 19)];
        this.controller = new MysticsController(this, player, spots, this.seed);
        this.addEntity(this.controller);
    }
}
