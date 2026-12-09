import { CACHE_ASSETS, MagicWeapon, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Loadout, Weapon } from "osrs-sdk";
import { Tile } from "../../core/tile";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { FOOD } from "../../boss-kit/food";
import type { Gameval } from "../../generated/gamevals";
import { HYDRA_NPC_SEQS, HydraNpc, VENT_LOCS } from "./assets";
import { ARENA, DEATH_TICKS, HydraFight, MAX_HP, PHASES, PLAYER_START, SIZE, Style, VENTS, Vent } from "./hydra";

const items = CACHE_ASSETS.items;

/** Wiki (Alchemical Hydra/Strategies): ranged, its weakest style, with prayer potions and cooked moonlight antelope. */
export const hydraLoadout: Loadout = {
    name: "Hydra / Tbow + Masori",
    equipment: {
        weapon: items.twistedBow.id,
        offhand: null,
        helmet: items.masoriMaskF.id,
        necklace: items.necklaceOfAnguish.id,
        cape: items.dizanasQuiver.id,
        ammo: items.dragonArrows.id,
        chest: items.masoriBodyF.id,
        legs: items.masoriChapsF.id,
        feet: items.pegasianBoots.id,
        gloves: items.zaryteVambraces.id,
        ring: items.venatorRing.id,
    },
    inventory: [
        items.toxicBlowpipe.id,
        ...Array<number>(10).fill(items.superRestore.id),
        ...Array<number>(12).fill(FOOD.antelope),
        ...Array<number>(5).fill(FOOD.shark),
    ],
};

/** Infobox: attack, strength and defence 100, ranged and magic 260; +45 to hit with both, weakest to ranged. */
const STATS = { attack: 100, strength: 100, defence: 100, range: 260, magic: 260 };
const BONUSES = {
    attack: { stab: 0, slash: 0, crush: 0, magic: 45, range: 45 },
    defence: { stab: 75, slash: 150, crush: 150, magic: 150, range: 45 },
    other: { meleeStrength: 0, rangedStrength: 20, magicDamage: 1.2, prayer: 0 },
    targetSpecific: { undead: 0, slayer: 0 },
};

/** Tiles it attacks from while it closes in (a guess: the wiki's lure tiles show it walking right up to you). */
const REACH = 10;

const VENT_COLOURS: readonly Vent[] = ["red", "green", "blue"];

/**
 * The Hydra: its model and sequences follow its phase (each phase is its own npc), it walks until it
 * stands next to you and attacks from up to [REACH] tiles on the way, and its head drops for the
 * whole death sequence. Draconic, for dragonbane weapons.
 */
class HydraMob extends MonsterMob {
    readonly isDragon = true;

    constructor(
        region: Region,
        location: { x: number; y: number },
        private readonly fight: HydraFight,
        spec: MonsterSpec,
    ) {
        super(region, location, fight.boss, spec);
    }

    override canMove() {
        return super.canMove() && !this.isFrozen() && !(this.aggro && beside(this, this.aggro as Player));
    }

    override get deathAnimationLength() {
        return DEATH_TICKS + 1;
    }
}

/** A chemical vent on the floor that sprays when the fight says so. */
class VentMob extends UseMob {
    spray() {
        void this.playAnimation(1);
    }
}

class HydraController extends MonsterRoomController {
    readonly fight: HydraFight;
    private readonly boss: HydraMob;
    private readonly weapons: Record<Style, Weapon> = { ranged: new RangedWeapon(), magic: new MagicWeapon() };
    private readonly vents = new Map<Vent, VentMob>();
    private readonly bolts = new Map<number, Tile>();
    private startedAt = 0;

    constructor(region: RoomRegion, player: Player, seed: number, startStyle?: Style) {
        super(region, player, seed, "Alchemical Hydra");
        const open = (t: Tile) =>
            t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new HydraFight(this.fx, open, this.bridge.sim, (style, max) => this.roll(style, max), startStyle);
        const fight = this.fight;
        const seqs = () => HYDRA_NPC_SEQS[fight.npc as HydraNpc];
        this.boss = new HydraMob(region, toTrainer(fight.boss.tile), fight, {
            name: "Alchemical Hydra",
            npc: "npc.hydraboss",
            get seqs() {
                return seqs();
            },
            size: SIZE,
            stats: STATS,
            bonuses: BONUSES,
            attackSpeed: 1,
            reach: REACH,
            idle: () => fight.rules.seqs.ready as Gameval,
            get walk() {
                return fight.rules.seqs.walk as Gameval;
            },
            death: "seq.hydra_death",
            regenTicks: 1_000_000,
            stationary: () => fight.busy,
            model: () => fight.npc as Gameval,
            attack: () => this.attack(),
            hit: (rolled) => {
                if (this.startedAt === 0) this.startedAt = this.ticks;
                return fight.hitBoss(rolled);
            },
        });
        this.add(this.boss);
        region.setBoss(this.boss);
        for (const vent of VENT_COLOURS) {
            const mob = new VentMob(region, toTrainer(VENTS[vent]), {
                name: `Chemical vent (${vent})`,
                size: 1,
                option: () => null,
                use: () => {},
                model: () => VENT_LOCS[vent],
                noOutline: true,
                passable: true,
            });
            this.vents.set(vent, mob);
            region.addMob(mob);
        }
    }

    protected get cleared() {
        return this.fight.dead;
    }

    /** One of its attacks through the engine's accuracy (prayer blocks it all), for 0..[max]. */
    private roll(style: Style, max: number): number {
        const weapon = this.weapons[style];
        weapon._maxHit = () => max;
        const bonuses = {
            attackStyle: style === "ranged" ? "range" : "magic",
            styleBonus: 0,
            voidMultiplier: 1,
            gearMeleeMultiplier: 1,
            gearMageMultiplier: 1,
            gearRangeMultiplier: 1,
            overallMultiplier: 1,
        };
        weapon._calculatePrayerEffects(this.boss, this.player, bonuses);
        weapon.rollDamage(this.boss, this.player, bonuses);
        this.bridge.sim.protects(style === "ranged" ? "missiles" : "magic");
        return Math.max(0, weapon.damage);
    }

    private attack(): boolean {
        if (!this.fight.attack()) return false;
        this.bridge.apply(this.fx.drain());
        return true;
    }

    protected step() {
        this.fight.tick();
        for (const vent of this.fight.sprayed) this.vents.get(vent)?.spray();
        this.showLightning();
    }

    /** Each current slides one tile a tick towards you. */
    private showLightning() {
        const live = new Set<number>();
        for (const bolt of this.fight.lightning) {
            live.add(bolt.id);
            const from = this.bolts.get(bolt.id);
            if (from) this.fx.projectile(from, bolt.tile, "spotanim.hydraboss_lightning_travel", 1);
            else this.fx.spot("spotanim.hydraboss_lightning_travel", bolt.tile);
            this.bolts.set(bolt.id, bolt.tile);
        }
        for (const id of [...this.bolts.keys()]) if (!live.has(id)) this.bolts.delete(id);
    }

    /** Seconds from the first hit, for the kill time. */
    get killSeconds(): number {
        return this.startedAt === 0 ? 0 : (this.ticks - this.startedAt) * 0.6;
    }
}

/** The Hydra's chamber (region 5536): it waits in the middle, you come in through the west doors. */
export class HydraRegion extends RoomRegion {
    controller: HydraController | null = null;

    constructor(
        loadouts: Loadout[] = [hydraLoadout],
        readonly startStyle?: Style,
    ) {
        super(loadouts, "hydra", "Alchemical Hydra");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new HydraController(this, player, this.seed, this.startStyle);
        this.addEntity(this.controller);
        const first = PHASES[1].vent;
        this.controller.fx.message(`Alchemical Hydra: ${MAX_HP} hitpoints. Lure it onto the ${first} vent to break its shield.`, "ff981f");
    }
}
