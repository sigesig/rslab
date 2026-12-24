import { MeleeWeapon, Player, RangedWeapon } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Tile } from "../../core/tile";
import { SHAMAN_SEQS, SPAWN_SEQS } from "../../assets";
import { JUMP_FLIGHT, SHAMAN_SEQ, SHAMAN_SIZE, ShamanFight } from "../rooms/shamans";
import { CoxScaling } from "../scaling";
import { shamansLoadout } from "./CoxLoadout";
import { REGION_SIZE, toSim, toTrainer } from "./coords";
import { MonsterMob, beside, fixedMax } from "./MonsterMob";
import { MonsterRoomController, thrownDelay } from "./MonsterRoom";
import { RoomRegion } from "./RoomRegion";
import { SHAMAN_SPIT } from "../projectiles";

const SPIT_MAX = 21;
const TAIL_MAX = 31;
const SPIT_POISON = 12;
const REACH = 10;

class ShamansController extends MonsterRoomController {
    readonly fight: ShamanFight;
    private readonly spitWeapon = fixedMax(new RangedWeapon(), SPIT_MAX);
    private readonly tailWeapon = fixedMax(new MeleeWeapon(), TAIL_MAX);

    constructor(region: RoomRegion, player: Player, spots: Tile[], seed: number) {
        super(region, player, seed, "Lizardman Shamans");
        const s = CoxScaling.SOLO_MAXED;
        const free = (corner: Tile, size: number) => {
            const t = toTrainer(corner);
            const inside = corner.x >= 0 && corner.z >= 0 && corner.x + size <= REGION_SIZE && corner.z + size <= REGION_SIZE;
            return inside && !region.isMapBlocked(t.x, t.y, size);
        };
        this.fight = new ShamanFight(this.fx, s, spots, {
            free,
            freeNear: (near, radius, taken) => {
                for (let d = 0; d <= radius + 2; d++)
                    for (let dx = -d; dx <= d; dx++)
                        for (let dz = -d; dz <= d; dz++) {
                            const t = { x: near.x + dx, z: near.z + dz };
                            if ((dx || dz) && free(t, 1) && !taken.some((o) => o.x === t.x && o.z === t.z)) return t;
                        }
                return near;
            },
        });
        for (const npc of this.fight.shamans) {
            this.add(
                new MonsterMob(region, toTrainer(npc.tile), npc, {
                    name: "Lizardman shaman",
                    npc: "npc.raids_lizardshaman_a",
                    seqs: SHAMAN_SEQS,
                    size: SHAMAN_SIZE,
                    stats: { attack: s.offence(130), strength: s.offence(130), defence: s.defence(210), range: s.offence(130), magic: s.offence(130) },
                    bonuses: {
                        attack: { stab: 58, slash: 58, crush: 58, magic: 0, range: 56 },
                        defence: { stab: 102, slash: 160, crush: 150, magic: 160, range: 0 },
                        other: { meleeStrength: 52, rangedStrength: 49, magicDamage: 1, prayer: 0 },
                    },
                    attackSpeed: 4,
                    reach: REACH,
                    idle: "seq.shay_lizard_warrior_ready",
                    walk: "seq.shay_lizard_warrior_walk",
                    death: "seq.shay_lizard_warrior_death",
                    regenTicks: 20,
                    attack: (mob) => this.attack(mob),
                }),
            );
        }
    }

    protected get cleared() {
        return this.fight.cleared;
    }

    /** Spawn appear and blow up in the fight's logic; the engine only walks them at the player. */
    protected step() {
        for (const spawn of this.fight.spawns) {
            if (this.mobs.has(spawn)) continue;
            const mob = new MonsterMob(this.region, toTrainer(spawn.tile), spawn, {
                name: "Spawn",
                npc: "npc.zeah_lizardshaman_spawn",
                seqs: SPAWN_SEQS,
                size: 1,
                stats: { attack: 1, strength: 1, defence: 1, range: 1, magic: 1 },
                bonuses: {
                    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                },
                attackSpeed: 1,
                reach: 1,
                idle: "seq.shay_lizard_warrior_ready",
                walk: "seq.shay_lizard_warrior_walk",
                death: "seq.shay_lizard_warrior_death",
                regenTicks: 100,
                attack: () => false,
                targetable: false,
            });
            mob.aggro = this.player;
            this.add(mob);
        }
        for (const npc of [...this.mobs.keys()]) {
            if (!this.fight.shamans.includes(npc) && !this.fight.spawns.includes(npc)) this.remove(npc);
        }
    }

    private attack(mob: MonsterMob): boolean {
        const shaman = mob.npc;
        const target = toSim(this.player.location);
        const sim = this.bridge.sim;
        switch (this.fight.chooseAttack(beside(mob, this.player))) {
            case "tail":
                mob.play(SHAMAN_SEQ.tail);
                this.bridge.npcHit(mob, this.tailWeapon, "slash", "melee", 0);
                return true;
            case "blob":
                this.fight.blob(shaman, target, sim);
                break;
            case "jump":
                if (this.fight.jump(shaman, target, sim)) mob.busy = JUMP_FLIGHT + 1;
                break;
            case "spawn":
                this.fight.summon(shaman, sim);
                break;
            default: {
                const delay = thrownDelay(this.distanceTo(mob));
                mob.play(SHAMAN_SEQ.spit);
                this.fx.projectile(shaman, sim, "spotanim.lizardman_spit", delay, SHAMAN_SPIT);
                const damage = this.bridge.npcHit(mob, this.spitWeapon, "range", "missiles", 0, delay);
                if (damage > 0) this.fx.later(delay, () => this.bridge.poison.apply(SPIT_POISON));
            }
        }
        this.bridge.apply(this.fx.drain());
        return true;
    }
}

/** The Lizardman Shamans' cave (layout 0): two shamans in the wide cave north of the entrance. */
export class ShamansRegion extends RoomRegion {
    controller: ShamansController | null = null;

    constructor(loadouts: Loadout[] = [shamansLoadout]) {
        super(loadouts, "shamans", "Chambers of Xeric: Lizardman Shamans");
    }

    protected get start() {
        return this.roomTile(15, 1);
    }

    protected setup(player: Player) {
        const spots = [this.roomTile(9, 21), this.roomTile(12, 8), this.roomTile(15, 21), this.roomTile(10, 13)];
        this.controller = new ShamansController(this, player, spots, this.seed);
        this.addEntity(this.controller);
    }
}
