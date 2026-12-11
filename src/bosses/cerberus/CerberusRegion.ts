import { MagicWeapon, MeleeWeapon, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Loadout, Weapon } from "osrs-sdk";
import { CombatStyle, SimNpc } from "../../core/actors";
import { Tile, tile } from "../../core/tile";
import { locFacing, toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { Errands } from "../../cox/sdk/Errand";
import type { Gameval } from "../../generated/gamevals";
import { CERBERUS_SEQS, DRAWN_LOCS, SOUL_SEQS } from "./assets";
import { ANIMATED_SCENERY } from "./scenery";
import {
    Attack,
    BOSS_TILE,
    CerberusFight,
    ELYSIAN_CHANCE,
    FLAMES,
    LAVA_SHIELDED,
    LAVA_SUPER,
    LAVA_TICK,
    MAX_HIT,
    PLAYER_START,
    PROTECTION,
    SIZE,
    SOUL_DAMAGE,
    SOUL_DRAIN,
    SOUL_DRAIN_SPECTRAL,
    SOUL_ELYSIAN,
    Soul,
    inArena,
} from "./cerberus";

/** Infobox (Cerberus): +50 melee, magic and ranged attack; stab 50, slash 100, crush 25, magic 65, ranged 100 defence. */
const BONUSES = {
    attack: { stab: 50, slash: 50, crush: 50, magic: 50, range: 50 },
    defence: { stab: 50, slash: 100, crush: 25, magic: 65, range: 100 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};
const STATS = { attack: 220, strength: 220, defence: 100, range: 220, magic: 220 };

/** Where her health bar sits: the model stands about three tiles tall. */
const BOSS_HEIGHT = 3;
/** The portcullis' south-west tile and the side it is used from (the passage north of it). */
const GATE = { at: tile(23, 9), width: 3 };

const worn = (player: Player, slot: "shield" | "feet" | "neck") => String((player.equipment[slot] as { itemName?: string } | null)?.itemName ?? "");

class CerberusMob extends MonsterMob {
    /** Demonbane weapons (Arclight, Emberlight, burning claws) count her as a demon. */
    readonly isDemon = true;

    constructor(
        region: Region,
        npc: SimNpc,
        readonly fight: CerberusFight,
        spec: MonsterSpec,
    ) {
        super(region, toTrainer(npc.tile), npc, spec);
    }
}

export class CerberusController extends MonsterRoomController {
    readonly fight: CerberusFight;
    private readonly weapons: Record<CombatStyle, Weapon> = {
        melee: fixedMax(new MeleeWeapon(), MAX_HIT),
        ranged: fixedMax(new RangedWeapon(), MAX_HIT),
        magic: fixedMax(new MagicWeapon(), MAX_HIT),
    };
    private readonly boss: CerberusMob;
    private readonly soulMobs = new Map<Soul, MonsterMob>();
    private readonly errands: Errands;
    private flames: UseMob[] = [];
    private skull: UseMob | null = null;
    killSeconds: number | null = null;
    startedAt = -1;
    prayed = 0;
    attacks = 0;

    constructor(
        region: CerberusRegion,
        player: Player,
        seed: number,
    ) {
        super(region, player, seed, "Cerberus");
        this.errands = new Errands(region, player);
        const walkable = (t: Tile) => t.x >= 0 && t.z >= 0 && t.x < 64 && t.z < 64 && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new CerberusFight(this.fx, this.bridge.sim, {
            walkable,
            soulDrain: () => (/spectral spirit shield/i.test(worn(player, "shield")) ? SOUL_DRAIN_SPECTRAL : SOUL_DRAIN),
            soulDamage: () => (/elysian spirit shield/i.test(worn(player, "shield")) && this.fx.random.next() < ELYSIAN_CHANCE ? SOUL_ELYSIAN : SOUL_DAMAGE),
            lavaDamage: () => {
                if (/anti-dragon shield|dragonfire (shield|ward)|ancient wyvern shield/i.test(worn(player, "shield"))) return LAVA_SHIELDED;
                return LAVA_TICK;
            },
        });
        this.boss = this.add(
            new CerberusMob(region, this.fight.boss, this.fight, {
                name: "Cerberus",
                npc: "npc.cerberus_attacking",
                seqs: CERBERUS_SEQS,
                size: SIZE,
                stats: STATS,
                bonuses: BONUSES,
                attackSpeed: 6,
                reach: 15,
                idle: () => (this.fight.state === "sitting" ? "seq.cerberus_idle_sitting" : "seq.cerberus_idle"),
                walk: "seq.cerberus_walk",
                death: "seq.cerberus_death",
                regenTicks: 1_000_000,
                height: BOSS_HEIGHT,
                stationary: true,
                targetable: () => this.fight.attackable,
                attack: () => false,
                hit: (rolled) => this.fight.bossHit(rolled),
            }),
        );
        this.drawScenery(region);
    }

    get fightTicks() {
        return this.ticks;
    }

    protected get cleared() {
        return this.fight.dead && this.ticks > this.fight.killedAt + 2;
    }

    protected override get won() {
        return this.fight.dead;
    }

    /** She stands still and attacks through the fight's clock; the souls are props. */
    protected override awake(mob: MonsterMob) {
        return mob === this.boss && this.fight.attackable && mob.npc.alive;
    }

    /** The chamber's animated locs, the portcullis (Exit) and, once the fight starts, the flames behind you. */
    private drawScenery(region: Region) {
        for (const [name, x, z, ori, size] of ANIMATED_SCENERY) {
            const sw = toTrainer(tile(x, z));
            const mob = new UseMob(region, sw, {
                name: name === "loc.soul_skull_eater" ? "Soul Devourer" : "",
                size,
                option: () => null,
                use: () => {},
                model: () => name,
                rotation: locFacing(ori),
                noOutline: true,
                passable: true,
            });
            if (name === "loc.soul_skull_eater") this.skull = mob;
            region.addMob(mob);
        }
        region.addMob(
            new UseMob(region, toTrainer(GATE.at), {
                name: "Portcullis",
                size: 1,
                option: () => "Exit",
                use: () =>
                    this.errands.start({
                        at: toTrainer(GATE.at),
                        size: 1,
                        width: GATE.width,
                        length: 1,
                        from: "north",
                        act: () => this.leave(),
                    }),
                model: () => DRAWN_LOCS.gate,
                rotation: locFacing(0),
                shift: { x: 1, y: 0 },
                passable: true,
            }),
        );
    }

    /** Through the portcullis and back in: the fight starts over from the passage. */
    private leave(): number {
        if (this.fight.state !== "sitting" && !this.fight.dead) this.fight.reset();
        this.fx.teleport(this.bridge.sim, PLAYER_START);
        return 0;
    }

    private showFlames() {
        if (!this.fight.flamesUp) {
            for (const flame of this.flames) this.region.removeMob(flame);
            this.flames = [];
            return;
        }
        if (this.flames.length) return;
        for (const t of FLAMES) {
            const flame = new UseMob(this.region, toTrainer(t), {
                name: "Flames",
                size: 1,
                options: () => [
                    { option: "Pass", use: () => this.pass(t) },
                    { option: "Quick Pass", use: () => this.pass(t) },
                ],
                option: () => "Pass",
                use: () => this.pass(t),
                model: () => DRAWN_LOCS.flames,
                rotation: locFacing(0),
                passable: true,
                noOutline: true,
            });
            this.flames.push(flame);
            this.region.addMob(flame);
        }
    }

    /** Walks you through the flames to the other side. */
    private pass(t: Tile) {
        const north = this.bridge.sim.tile.z > t.z;
        const to = toTrainer(tile(t.x, north ? t.z - 1 : t.z + 1));
        this.player.interruptCombat();
        this.player.moveTo(to.x, to.y);
    }

    protected step() {
        this.errands.tick();
        if (this.startedAt < 0 && this.fight.state !== "sitting") this.startedAt = this.ticks;
        const attacks = this.fight.tick();
        this.showFlames();
        for (const attack of attacks) this.run(attack);
        this.syncSouls();
        for (const e of this.bridge.apply(this.fx.drain())) void e;
        if (this.fight.dead && this.killSeconds === null) {
            this.killSeconds = (this.fight.killedAt - this.startedAt) * 0.6;
            this.fx.message(`Cerberus dies. Kill time: ${formatSeconds(this.killSeconds)}.`, "00ff00");
        }
    }

    private run(attack: Attack) {
        switch (attack.kind) {
            case "standard": {
                const { style, ticks } = attack;
                const prayed = this.bridge.sim.overhead === PROTECTION[style];
                this.attacks++;
                if (prayed) this.prayed++;
                const engineStyle = style === "melee" ? "stab" : style === "ranged" ? "range" : "magic";
                this.bridge.npcHit(this.boss, this.weapons[style], engineStyle, PROTECTION[style], 0, ticks);
                break;
            }
            case "howl":
                void this.skull?.playAnimation(1);
                break;
            default:
                break;
        }
    }

    /** Souls are npcs you can't attack: they rise from the skull, throw once and sink back. */
    private syncSouls() {
        for (const soul of this.fight.souls) {
            if (this.soulMobs.has(soul)) continue;
            const mob = this.add(
                new MonsterMob(this.region, toTrainer(soul.npc.tile), soul.npc, {
                    name: "Summoned Soul",
                    npc: soul.npc.type as Gameval,
                    seqs: SOUL_SEQS,
                    size: 1,
                    stats: { attack: 1, strength: 1, defence: 90, range: 1, magic: 1 },
                    bonuses: BONUSES,
                    attackSpeed: 6,
                    reach: 1,
                    idle: "seq.spectre_ghost_ready",
                    walk: "seq.spectre_ghost_fly",
                    death: "seq.spectre_ghost_defend",
                    regenTicks: 1_000_000,
                    stationary: true,
                    targetable: false,
                    noHealthBar: true,
                    attack: () => false,
                }),
            );
            this.soulMobs.set(soul, mob);
        }
        for (const [soul] of this.soulMobs) {
            if (this.fight.souls.includes(soul)) continue;
            this.soulMobs.delete(soul);
            this.remove(soul.npc);
        }
    }
}

export function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

/** Cerberus' west chamber: you come up the passage from the portcullis; she sits until you step into her chamber. */
export class CerberusRegion extends RoomRegion {
    controller: CerberusController | null = null;

    constructor(loadouts: Loadout[]) {
        super(loadouts, "cerberus", "Cerberus");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new CerberusController(this, player, this.seed);
        this.addEntity(this.controller);
    }
}

export { BOSS_TILE, inArena };
