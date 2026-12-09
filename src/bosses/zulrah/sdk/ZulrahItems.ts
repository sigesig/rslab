import { Cape, Chest, ImageLoader, Karambwan, Legs, Necklace, PoweredStaff, Ring, Shark, loadLoadoutRegistry } from "osrs-sdk";
import type { AttackBonuses, ItemName, ProjectileOptions, Unit } from "osrs-sdk";
import { gv } from "../../../assets";
import type { Gameval } from "../../../generated/gamevals";
import "../../../cox/sdk/RaidItems";
import { RECOIL_CHARGES } from "../logic/recoil";

const CYCLES_PER_TICK = 30;
const iconOf = (name: Gameval) => `item-icons/${gv(name)}.png`;

type Stats = Partial<Record<"stab" | "slash" | "crush" | "magic" | "range", number>>;
type Other = Partial<Record<"meleeStrength" | "rangedStrength" | "magicDamage" | "prayer", number>>;

/** Equipment bonuses from the wiki's infobox; slots left out are 0. */
function bonusesOf(attack: Stats, defence: Stats, other: Other = {}) {
    const five = (s: Stats) => ({ stab: 0, slash: 0, crush: 0, magic: 0, range: 0, ...s });
    return {
        attack: five(attack),
        defence: five(defence),
        other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0, ...other },
        targetSpecific: { undead: 0, slayer: 0 },
    };
}

/** The SDK's shark, under its cache id so a loadout can carry it. */
export class CachedShark extends Shark {
    override get cacheItemId() {
        return gv("obj.shark");
    }
}

/** The SDK's karambwan (combo food), under its cache id. */
export class CachedKarambwan extends Karambwan {
    override get cacheItemId() {
        return gv("obj.tbwt_cooked_karambwan");
    }
}

/**
 * Trident of the swamp (wiki): powered staff, max hit floor(magic / 3) - 2 (at least 4), 4 ticks, 7 tiles (9 on
 * Longrange). Its venom does nothing here: Zulrah is immune.
 */
export class TridentOfTheSwamp extends PoweredStaff {
    constructor() {
        super({ visuals: { spotAnim: { id: gv("spotanim.toxic_tots_projectile") }, startCycleOffset: 30, verticalOffset: 1.5 } });
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = bonusesOf({ magic: 25 }, { stab: 2, slash: 3, crush: 1, magic: 15 });
    }

    override get cacheItemId() {
        return gv("obj.toxic_tots_charged");
    }

    override get itemName(): ItemName {
        return "Trident of the swamp" as ItemName;
    }

    override get inventoryImage() {
        return iconOf("obj.toxic_tots_charged");
    }

    override get weight() {
        return 1.814;
    }

    override get isTwoHander() {
        return false;
    }

    protected override get baseAttackRange() {
        return 7;
    }

    override get attackSpeed() {
        return 4;
    }

    override get attackAnimationId() {
        return gv("seq.human_castwave_staff");
    }

    override get attackSpotAnim() {
        return { id: gv("spotanim.toxic_tots_casting") };
    }

    protected override poweredSpellMaxHit(magicLevel: number) {
        return Math.max(4, Math.floor(magicLevel / 3) - 2);
    }

    override registerProjectile(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
        super.registerProjectile(from, to, bonuses, options);
        const distance = Math.max(0, Math.abs(from.location.x - to.location.x), Math.abs(from.location.y - to.location.y) - 1);
        to.addSpotAnim({ id: gv("spotanim.toxic_tots_impact"), channel: "spell", delay: this.calculateHitDelay(distance) * CYCLES_PER_TICK });
    }
}

/** Ring of recoil (wiki): no bonuses; returns floor(damage / 10) + 1 to the attacker, 40 damage in all, then shatters. */
export class RingOfRecoil extends Ring {
    charges = RECOIL_CHARGES;

    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = bonusesOf({}, {});
    }

    override get cacheItemId() {
        return gv("obj.ring_of_recoil");
    }

    override get itemName(): ItemName {
        return "Ring of recoil" as ItemName;
    }

    override get inventoryImage() {
        return iconOf("obj.ring_of_recoil");
    }

    override get weight() {
        return 0.004;
    }
}

export class AmuletOfGlory extends Necklace {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = bonusesOf(
            { stab: 10, slash: 10, crush: 10, magic: 10, range: 10 },
            { stab: 3, slash: 3, crush: 3, magic: 3, range: 3 },
            { meleeStrength: 6, prayer: 3 },
        );
    }

    override get cacheItemId() {
        return gv("obj.amulet_of_glory_4");
    }

    override get itemName(): ItemName {
        return "Amulet of glory(4)" as ItemName;
    }

    override get inventoryImage() {
        return iconOf("obj.amulet_of_glory_4");
    }

    override get weight() {
        return 0.01;
    }
}

export class ImbuedSaradominCape extends Cape {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = bonusesOf({ magic: 15 }, { stab: 3, slash: 3, crush: 3, magic: 15 }, { magicDamage: 0.02 });
    }

    override get cacheItemId() {
        return gv("obj.ma2_saradomin_cape");
    }

    override get itemName(): ItemName {
        return "Imbued saradomin cape" as ItemName;
    }

    override get inventoryImage() {
        return iconOf("obj.ma2_saradomin_cape");
    }

    override get weight() {
        return 0.453;
    }
}

export class MysticRobeTop extends Chest {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = bonusesOf({ magic: 20 }, { magic: 20 });
    }

    override get cacheItemId() {
        return gv("obj.mystic_robe_top");
    }

    override get itemName(): ItemName {
        return "Mystic robe top" as ItemName;
    }

    override get inventoryImage() {
        return iconOf("obj.mystic_robe_top");
    }

    override get weight() {
        return 2.721;
    }
}

export class MysticRobeBottom extends Legs {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = bonusesOf({ magic: 15 }, { magic: 15 });
    }

    override get cacheItemId() {
        return gv("obj.mystic_robe_bottom");
    }

    override get itemName(): ItemName {
        return "Mystic robe bottom" as ItemName;
    }

    override get inventoryImage() {
        return iconOf("obj.mystic_robe_bottom");
    }

    override get weight() {
        return 1.814;
    }
}

/** Every Zulrah loadout builds fresh items from the registry, so a ring's charges never carry between fights. */
void loadLoadoutRegistry().then((registry) => {
    const items = [
        new CachedShark(),
        new CachedKarambwan(),
        new TridentOfTheSwamp(),
        new RingOfRecoil(),
        new AmuletOfGlory(),
        new ImbuedSaradominCape(),
        new MysticRobeTop(),
        new MysticRobeBottom(),
    ];
    for (const item of items) registry.set(item.cacheItemId, item);
});
