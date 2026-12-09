import { ImageLoader, Item, Player, Potion, loadLoadoutRegistry } from "osrs-sdk";
import type { ItemName } from "osrs-sdk";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { PLAYER_POISON } from "../../cox/sdk/FxBridge";
import { playerTickers } from "../../cox/sdk/PlayerTick";
import { carryExtras } from "../../cox/sdk/RaidCarry";
import { BAG_MESSAGES, BagResult, Held, SUPPLIES, StatBlock, SupplyBag, SupplyBody, SupplyEffects, SupplyKind, maxDoses } from "../supplies";

const icon = (obj: string) => `item-icons/${gv(obj as Gameval)}.png`;

/** One player's supplies bag and the supply effects running on them. */
export interface SupplyState {
    bag: SupplyBag<Item>;
    effects: SupplyEffects;
}

const STATES = new WeakMap<Player, SupplyState>();
const listeners = new Set<() => void>();
let version = 0;

/** The bag panel redraws through this store whenever a bag or its contents change. */
export const supplyStore = {
    subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    snapshot: () => version,
    changed: () => {
        version++;
        listeners.forEach((l) => l());
    },
    /** The bag panel is open. */
    open: false,
};

const ADAPTER = {
    supply: (item: Item | null): Held | null => (item instanceof ToaSupplyItem && item.doses > 0 ? { kind: item.kind, doses: item.doses } : null),
    isBag: (item: Item | null) => item instanceof SupplyBagItem,
    make: (held: Held): Item => makeSupply(held.kind, held.doses),
    makeBag: (): Item => new SupplyBagItem(),
};

export function suppliesOf(player: Player): SupplyState {
    let state = STATES.get(player);
    if (!state) {
        state = { bag: new SupplyBag<Item>(() => player.inventory, ADAPTER), effects: new SupplyEffects() };
        STATES.set(player, state);
    }
    return state;
}

function bodyOf(player: Player): SupplyBody {
    return {
        base: player.stats as unknown as StatBlock,
        current: player.currentStats as unknown as StatBlock,
        get energy() {
            return player.currentStats.run;
        },
        set energy(value: number) {
            player.currentStats.run = value;
        },
        curePoison: (ticks: number) => PLAYER_POISON.get(player)?.cure(ticks),
    };
}

/** Reports a bag move's outcome in the chat and redraws the panel. */
export function report(result: BagResult) {
    if (result !== "ok") chat.push(BAG_MESSAGES[result]);
    if (result === "empty") supplyStore.open = false;
    supplyStore.changed();
}

/** A Tombs of Amascut supply (nectar, tears, ambrosia...): one dose per use, effects from src/toa/supplies. */
export abstract class ToaSupplyItem extends Potion {
    constructor(
        readonly kind: SupplyKind,
        doses: number,
    ) {
        super();
        this.doses = doses;
        this.defaultAction = SUPPLIES[kind].action;
        this.updateInventorySprite();
    }

    override get cacheItemId() {
        if (!this.kind) return 0;
        return gv(SUPPLIES[this.kind].objs[Math.max(1, this.doses) - 1] as Gameval);
    }

    override get itemName(): ItemName {
        return (this.kind ? SUPPLIES[this.kind].name : "") as ItemName;
    }

    override get inventoryImage() {
        if (!this.kind) return "";
        return icon(SUPPLIES[this.kind].objs[Math.max(1, this.doses ?? maxDoses(this.kind)) - 1]);
    }

    override updateInventorySprite() {
        if (!this.kind) return;
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override drink(player: Player) {
        super.drink(player);
        const state = suppliesOf(player);
        chat.push(state.effects.use(this.kind, bodyOf(player)));
        player.specialAttackCostDivisor = state.effects.specialCostDivisor;
    }

    /** "Store" stands in for using the supply on the bag (the engine has no item-on-item). */
    override contextActions(player: Player) {
        const options = super.contextActions(player);
        const state = suppliesOf(player);
        if (!state.bag.held) return options;
        options.splice(1, 0, {
            text: [
                { text: "Store ", fillStyle: "white" },
                { text: this.itemName, fillStyle: "#FF911F" },
            ],
            action: () => report(state.bag.store(this.inventoryPosition(player))),
        });
        return options;
    }
}

export class Nectar extends ToaSupplyItem {
    constructor(doses = 4) {
        super("nectar", doses);
    }
}

export class SilkDressing extends ToaSupplyItem {
    constructor(doses = 2) {
        super("silk", doses);
    }
}

export class TearsOfElidinis extends ToaSupplyItem {
    constructor(doses = 4) {
        super("tears", doses);
    }
}

export class BlessedCrystalScarab extends ToaSupplyItem {
    constructor(doses = 2) {
        super("scarab", doses);
    }
}

export class LiquidAdrenaline extends ToaSupplyItem {
    constructor(doses = 2) {
        super("adrenaline", doses);
    }
}

export class SmellingSalts extends ToaSupplyItem {
    constructor(doses = 2) {
        super("salts", doses);
    }
}

export class Ambrosia extends ToaSupplyItem {
    constructor(doses = 2) {
        super("ambrosia", doses);
    }
}

const KINDS: Record<SupplyKind, new (doses?: number) => ToaSupplyItem> = {
    nectar: Nectar,
    silk: SilkDressing,
    tears: TearsOfElidinis,
    scarab: BlessedCrystalScarab,
    adrenaline: LiquidAdrenaline,
    salts: SmellingSalts,
    ambrosia: Ambrosia,
};

export function makeSupply(kind: SupplyKind, doses: number): ToaSupplyItem {
    return new KINDS[kind](doses);
}

const BAG_ICON = icon("obj.toa_midraidloot_bag");

/** The helpful spirit's supplies bag: Open shows its contents, the other options move them out. */
export class SupplyBagItem extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(BAG_ICON);
        this.defaultAction = "Open";
    }

    override get itemName(): ItemName {
        return "Supplies" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.toa_midraidloot_bag");
    }

    override get inventoryImage() {
        return BAG_ICON;
    }

    override get hasInventoryLeftClick() {
        return true;
    }

    override inventoryLeftClick() {
        supplyStore.open = !supplyStore.open;
        supplyStore.changed();
    }

    override contextActions(player: Player) {
        const bag = suppliesOf(player).bag;
        const option = (text: string, action: () => void) => ({
            text: [
                { text: `${text} `, fillStyle: "white" },
                { text: this.itemName, fillStyle: "#FF911F" },
            ],
            action,
        });
        return [
            option("Open", () => this.inventoryLeftClick()),
            option("Withdraw-1", () => report(bag.withdrawFirst())),
            option("Withdraw-All", () => report(bag.withdrawAll())),
            option("Resupply", () => report(bag.resupply())),
        ];
    }
}

let tickedPlayer: Player | null = null;

playerTickers.add((player) => {
    if (player !== tickedPlayer) {
        tickedPlayer = player;
        supplyStore.changed();
    }
    const state = STATES.get(player);
    if (!state) return;
    for (const message of state.effects.tick(bodyOf(player))) chat.push(message);
    player.specialAttackCostDivisor = state.effects.specialCostDivisor;
});

carryExtras.set("toaSupplies", {
    save: (player) => {
        const state = STATES.get(player);
        return state ? { bag: state.bag.slots, effects: { ...state.effects } } : null;
    },
    load: (player, saved) => {
        const data = saved as { bag: (Held | null)[]; effects: Record<string, unknown> } | null;
        if (!data) return;
        const state = suppliesOf(player);
        data.bag.forEach((held, i) => (state.bag.slots[i] = held));
        Object.assign(state.effects, data.effects);
        player.specialAttackCostDivisor = state.effects.specialCostDivisor;
        supplyStore.changed();
    },
});

void loadLoadoutRegistry().then((registry) => {
    for (const [kind, Kind] of Object.entries(KINDS) as [SupplyKind, new (doses?: number) => ToaSupplyItem][]) {
        for (const obj of SUPPLIES[kind].objs) registry.set(gv(obj as Gameval), new Kind());
    }
    registry.set(gv("obj.toa_midraidloot_bag"), new SupplyBagItem());
});
