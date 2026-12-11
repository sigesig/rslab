import { CACHE_ASSETS, MagicWeapon, MeleeWeapon, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Loadout, Weapon } from "osrs-sdk";
import { Tile, chebyshev, tileKey } from "../../core/tile";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside, stepMob } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { PropMob } from "../../boss-kit/PropMob";
import { FOOD } from "../../boss-kit/food";
import type { Gameval } from "../../generated/gamevals";
import { CLOUD_SEQS, MUSPAH_SEQS } from "./assets";
import { ARENA, AttackStyle, Form, CENTRE, Cloud, DEFENCE, DEFENCE_FLOOR, FORMS, MAX_HP, MuspahFight, PLAYER_START, SHIELD_POINTS, SIZE, SpikeStage } from "./muspah";

const items = CACHE_ASSETS.items;

/** Wiki (Phantom Muspah/Strategies): a bow for the ranged form, a powered staff for the melee form, Smite for the shield. */
export const muspahLoadout: Loadout = {
    name: "Muspah / Tbow + Shadow",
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
        items.tumekensShadow.id,
        items.occultNecklace.id,
        items.ancestralRobeTop.id,
        items.ancestralRobeBottom.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.karambwan,
        FOOD.karambwan,
        FOOD.karambwan,
        FOOD.karambwan,
    ],
};

export const muspahBowfaLoadout: Loadout = {
    ...muspahLoadout,
    name: "Muspah / Bowfa + Shadow",
    equipment: {
        ...muspahLoadout.equipment,
        weapon: items.bowOfFaerdhinen.id,
        ammo: null,
        helmet: items.crystalHelm.id,
        chest: items.crystalBody.id,
        legs: items.crystalLegs.id,
    },
};

/** Infobox: stab +393, ranged +64, magic +280; the melee form is weak to magic, every other form to ranged. */
function bonusesFor(fight: MuspahFight) {
    const melee = fight.form === "melee";
    return {
        attack: { stab: 393, slash: 0, crush: 0, magic: 280, range: 64 },
        defence: { stab: 185, slash: 134, crush: 120, magic: melee ? 34 : 437, range: melee ? 261 : 56 },
        other: { meleeStrength: 11, rangedStrength: 6, magicDamage: 1, prayer: 0 },
    };
}

/** Infobox: attack 280, strength 280, defence 200; ranged and magic rise for the shield and after it. */
function levelsFor(fight: MuspahFight) {
    const shield = fight.form === "shield";
    const final = fight.form === "final";
    return { attack: 280, strength: 280, defence: DEFENCE, range: shield ? 336 : final ? 335 : 280, magic: shield ? 180 : final ? 179 : 150 };
}

const SAPPHIRE_BOLTS = ["sapphire bolts (e)", "sapphire dragon bolts (e)"];

/** All its forms resist freezes by a third (wiki). */
const FREEZE_KEPT = 0.66;

const SOULSPLIT = typeof Image === "undefined" ? null : Object.assign(new Image(), { src: "model-sprites/muspah-soulsplit.png" });

const SPIKE_MODELS: Record<SpikeStage, Gameval | null> = {
    warning: null,
    rising: "loc.muspah_spike_pre",
    solid: "loc.muspah_spike",
    homing: "loc.muspah_spike_follow",
};

/** The shockwave's rings move 3 client cycles a tile, a lighter echo 15 cycles behind (server). */
const SHOCKWAVE_CYCLES_PER_TILE = 3;
const SHOCKWAVE_ECHO = 15;

/** The Muspah: its model follows its form, it shrugs off part of a freeze, and it can't die before its shield. */
class MuspahMob extends MonsterMob {
    constructor(
        region: Region,
        location: { x: number; y: number },
        private readonly fight: MuspahFight,
        spec: MonsterSpec,
    ) {
        super(region, location, fight.boss, spec);
    }

    /** Ranged forms stop once they can see you within reach; a freeze holds every form. */
    override canMove() {
        return super.canMove() && !this.hasLOS && !this.isFrozen();
    }

    override freeze(ticks: number) {
        super.freeze(Math.floor(ticks * FREEZE_KEPT));
    }

    override detectDeath() {
        if (this.fight && !this.fight.dead && this.dying === -1) return;
        super.detectDeath();
    }

    override drawOverheadPrayers(context: OffscreenCanvasRenderingContext2D, scale: number) {
        if (this.fight?.form !== "shield" || !SOULSPLIT?.complete) return;
        context.drawImage(SOULSPLIT, -scale / 2, -scale * 2, scale, scale);
    }
}

class MuspahController extends MonsterRoomController {
    readonly fight: MuspahFight;
    private readonly boss: MuspahMob;
    private readonly weapons: Record<AttackStyle, Weapon> = { melee: new MeleeWeapon(), ranged: new RangedWeapon(), magic: new MagicWeapon() };
    private readonly spikeMobs = new Map<number, UseMob>();
    private readonly cloudMobs = new Map<Cloud, PropMob>();
    private still = 0;
    private lastAt = "";
    private startedAt = 0;
    private shockwaveShown = -1;
    private lastForm: Form | null = null;

    constructor(region: RoomRegion, player: Player, seed: number, spawn?: "ranged" | "melee") {
        super(region, player, seed, "Phantom Muspah");
        const open = (t: Tile) =>
            t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new MuspahFight(this.fx, open, this.bridge.sim, (style, max) => this.roll(style, max), spawn);
        const fight = this.fight;
        this.boss = new MuspahMob(region, toTrainer(fight.boss.tile), fight, {
            name: "Phantom Muspah",
            npc: "npc.muspah",
            seqs: MUSPAH_SEQS,
            size: SIZE,
            stats: levelsFor(fight),
            get bonuses() {
                return bonusesFor(fight);
            },
            attackSpeed: 1,
            reach: () => fight.reach,
            idle: "seq.npc_muspah_idle_01",
            walk: "seq.npc_muspah_walk_forward_01",
            death: "seq.npc_muspah_death_01",
            regenTicks: 1_000_000,
            stationary: () => fight.busy || fight.dead,
            targetable: true,
            model: () => FORMS[fight.form].npc as Gameval,
            meter: () => (fight.form === "shield" ? { now: fight.shield, max: SHIELD_POINTS } : { now: fight.boss.hp, max: MAX_HP }),
            attack: (mob) => this.attack(mob),
            hit: (rolled, style) => {
                const smite = this.player.prayerController.findPrayerByName("Smite")?.isActive ?? false;
                const dealt = fight.hitBoss(rolled, smite, style === "ranged" && this.sapphireLoaded());
                if (this.startedAt === 0) this.startedAt = this.ticks;
                return dealt;
            },
        });
        this.add(this.boss);
        region.setBoss(this.boss);
    }

    protected get cleared() {
        return this.fight.dead;
    }

    /** Its attack against the player through the engine's accuracy, for 0..[max]. */
    private roll(style: AttackStyle, max: number): number {
        const weapon = this.weapons[style];
        weapon._maxHit = () => max;
        const bonuses = {
            attackStyle: style === "melee" ? "stab" : style === "ranged" ? "range" : "magic",
            styleBonus: 0,
            voidMultiplier: 1,
            gearMeleeMultiplier: 1,
            gearMageMultiplier: 1,
            gearRangeMultiplier: 1,
            overallMultiplier: 1,
        };
        weapon._calculatePrayerEffects(this.boss, this.player, bonuses);
        weapon.rollDamage(this.boss, this.player, bonuses);
        return Math.max(0, weapon.damage);
    }

    /** A crossbow loaded with enchanted sapphire bolts, whose Clear Mind drains the shield. */
    private sapphireLoaded(): boolean {
        const { weapon, ammo } = this.player.equipment;
        return !!weapon && /crossbow/i.test(String(weapon.itemName)) && SAPPHIRE_BOLTS.includes(String(ammo?.itemName ?? "").toLowerCase());
    }

    protected step() {
        this.fight.tick();
        const levels = levelsFor(this.fight);
        Object.assign(this.boss.stats, levels);
        this.boss.currentStats.range = levels.range;
        this.boss.currentStats.magic = levels.magic;
        if (this.fight.form === "shield" && this.lastForm !== "shield") this.boss.currentStats.defence = DEFENCE;
        else if (this.boss.currentStats.defence < DEFENCE_FLOOR) this.boss.currentStats.defence = DEFENCE_FLOOR;
        this.lastForm = this.fight.form;
        const at = `${this.boss.location.x},${this.boss.location.y}`;
        this.still = at === this.lastAt ? this.still + 1 : 0;
        this.lastAt = at;
        for (const healed of this.fight.spikeHeals) this.boss.splat(-healed);
        this.syncSpikes();
        this.syncClouds();
        this.showShockwave();
    }

    private attack(mob: MonsterMob): boolean {
        if (!this.fight.attack(beside(mob, this.player), this.still)) return false;
        this.bridge.apply(this.fx.drain());
        return true;
    }

    private syncSpikes() {
        const fight = this.fight;
        for (const spike of fight.spikes.values()) {
            const model = SPIKE_MODELS[spike.stage];
            const mob = this.spikeMobs.get(spike.id);
            if (!model) continue;
            const at = toTrainer(spike.tile);
            if (!mob) {
                const id = spike.id;
                const made = new UseMob(this.region, at, {
                    name: "Spike",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => SPIKE_MODELS[fight.spikes.get(id)?.stage ?? "solid"],
                    noOutline: true,
                    passable: true,
                });
                this.spikeMobs.set(id, made);
                this.region.addMob(made);
            } else if (mob.location.x !== at.x || mob.location.y !== at.y) stepMob(mob, at);
        }
        for (const [id, mob] of [...this.spikeMobs]) {
            if (fight.spikes.has(id)) continue;
            this.spikeMobs.delete(id);
            this.region.removeMob(mob);
        }
    }

    private syncClouds() {
        for (const cloud of this.fight.clouds) {
            const at = toTrainer(cloud.tile);
            const mob = this.cloudMobs.get(cloud);
            if (!mob) {
                const made = new PropMob(this.region, at, { name: "Lightning cloud", npc: "npc.muspah_projectile", seqs: CLOUD_SEQS, size: 1 });
                this.cloudMobs.set(cloud, made);
                this.region.addMob(made);
            } else if (mob.location.x !== at.x || mob.location.y !== at.y) mob.glide(at);
        }
        for (const [cloud, mob] of [...this.cloudMobs]) {
            if (this.fight.clouds.includes(cloud)) continue;
            this.cloudMobs.delete(cloud);
            this.region.removeMob(mob);
        }
    }

    /** The shockwave rolling out from the Muspah over every tile it reached, as the server draws it. */
    private showShockwave() {
        const fight = this.fight;
        if (fight.shockwaveAt < 0 || fight.shockwaveAt === this.shockwaveShown) return;
        this.shockwaveShown = fight.shockwaveAt;
        const seen = new Set<string>();
        for (const { tile } of fight.lastShockwave) {
            if (seen.has(tileKey(tile))) continue;
            seen.add(tileKey(tile));
            const delay = Math.max(0, chebyshev(CENTRE, tile) - 2) * SHOCKWAVE_CYCLES_PER_TILE;
            this.fx.spot("spotanim.projectile_muspah_attack_explode_03_dark", tile, 0, delay);
            this.fx.spot("spotanim.projectile_muspah_attack_explode_03", tile, 0, delay + SHOCKWAVE_ECHO);
        }
    }

    /** Seconds from the first hit, for the kill time. */
    get killSeconds(): number {
        return this.startedAt === 0 ? 0 : (this.ticks - this.startedAt) * 0.6;
    }

    get stillTicks(): number {
        return this.still;
    }
}

/** The Muspah's lair (region 11330): it waits in the middle, the player comes in from the south. */
export class MuspahRegion extends RoomRegion {
    controller: MuspahController | null = null;

    constructor(
        loadouts: Loadout[] = [muspahLoadout],
        readonly spawn?: "ranged" | "melee",
    ) {
        super(loadouts, "muspah", "Phantom Muspah");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new MuspahController(this, player, this.seed, this.spawn);
        this.addEntity(this.controller);
        this.controller.fx.message(
            `Phantom Muspah: ${MAX_HP} hitpoints, starting in its ${this.controller.fight.spawnForm} form. Smite drains its shield.`,
            "ff981f",
        );
    }
}
