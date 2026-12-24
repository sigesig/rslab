import { CACHE_ASSETS, InvisibleMovementBlocker, MeleeWeapon, Player, Region } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { FxEvent } from "../../core/fx";
import { Tile } from "../../core/tile";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, beside } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { PropMob } from "../../boss-kit/PropMob";
import { FOOD } from "../../boss-kit/food";
import "./VardorvisItems";
import { AXE_SEQS, BARRIER_LOCS, STUB_SEQS, TENDRIL_SEQS, VARDORVIS_SEQS } from "./assets";
import {
    ARENA,
    ATTACK_RATE,
    AXE_SIZE,
    Axe,
    BOSS_SIZE,
    axeTile,
    MODES,
    PLAYER_START,
    VardorvisFight,
    VardorvisMode,
    barrierPieces,
    inInterior,
} from "./vardorvis";

const items = CACHE_ASSETS.items;

/** Wiki loadout (Vardorvis/Strategies), with what the engine has: slash weapon and defender, Oathplate, claws to spec. */
export const vardorvisLoadout: Loadout = {
    name: "Vardorvis / Oathplate + blade",
    equipment: {
        weapon: items.bladeOfSaeldor.id,
        offhand: items.avernicDefender.id,
        helmet: items.oathplateHelm.id,
        necklace: items.amuletOfRancour.id,
        cape: items.infernalCape.id,
        ammo: null,
        chest: items.oathplateChest.id,
        legs: items.oathplateLegs.id,
        feet: items.avernicTreadsMax.id,
        gloves: items.ferociousGloves.id,
        ring: items.ultorRing.id,
    },
    inventory: [
        items.dragonClaws.id,
        items.superCombatPotion.id,
        items.superRestore.id,
        items.superRestore.id,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.anglerfish,
        items.saradominBrew.id,
        FOOD.anglerfish,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.karambwan,
        FOOD.karambwan,
        FOOD.karambwan,
        FOOD.karambwan,
        FOOD.karambwan,
        FOOD.karambwan,
        null,
        null,
        null,
        null,
    ],
};

export const vardorvisScytheLoadout: Loadout = {
    ...vardorvisLoadout,
    name: "Vardorvis / Torva + scythe",
    equipment: {
        ...vardorvisLoadout.equipment,
        weapon: items.scytheOfVitur.id,
        offhand: null,
        helmet: items.torvaFullHelm.id,
        chest: items.torvaPlatebody.id,
        legs: items.torvaPlatelegs.id,
        necklace: items.amuletOfTorture.id,
        feet: items.primordialBoots.id,
    },
};

/** Infobox: +190 slash, +10 strength; stab 215, slash 65, crush 85, magic and ranged 580. */
const BONUSES = {
    attack: { stab: 0, slash: 190, crush: 0, magic: 0, range: 0 },
    defence: { stab: 215, slash: 65, crush: 85, magic: 580, range: 580 },
    other: { meleeStrength: 10, rangedStrength: 0, magicDamage: 1, prayer: 0 },
};

/** His swing hurts the tick after it starts. */
const MELEE_LANDS = 1;
const DART_CYCLES = 30;
const AXE_STUB_TICKS = 2;
const UNREACHABLE_TICKS = ATTACK_RATE * 2;

/** Vardorvis runs: two tiles a tick when he has ground to cover. */
class VardorvisMob extends MonsterMob {
    private leap: { from: { x: number; y: number }; cycle: number } | null = null;

    override get canRun() {
        return true;
    }

    /** Where the engine draws a unit between client ticks. */
    private get drawn() {
        return this as unknown as { renderFromLocation: { x: number; y: number }; renderPositionTimestamp: number };
    }

    /** A dart: drawn as one straight leap over the tick. */
    override setLocation(at: { x: number; y: number }) {
        const from = { ...this.perceivedLocation };
        super.setLocation(at);
        this.perceivedLocation = { ...from };
        this.drawn.renderFromLocation = { ...from };
        this.leap = { from, cycle: 0 };
    }

    override clientTick(tickPercent: number, tickTimestamp?: number) {
        const leap = this.leap;
        if (leap) {
            const share = Math.min(1, ++leap.cycle / DART_CYCLES);
            this.drawn.renderFromLocation = { ...this.perceivedLocation };
            this.perceivedLocation = {
                ...this.perceivedLocation,
                x: leap.from.x + (this.location.x - leap.from.x) * share,
                y: leap.from.y + (this.location.y - leap.from.y) * share,
            };
            this.drawn.renderPositionTimestamp = tickTimestamp ?? window.performance.now();
            if (share >= 1 || this.visualPath.length > 0) this.leap = null;
        }
        super.clientTick(tickPercent, tickTimestamp);
    }

    override movementStep() {
        const before = this.visualPath.length;
        super.movementStep();
        if (this.visualPath.length === before || !this.aggro || beside(this, this.aggro)) return;
        const first = this.visualPath.pop()!;
        super.movementStep();
        const last = this.visualPath[this.visualPath.length - 1];
        if (this.visualPath.length === before) this.visualPath.push(first);
        else last.run = true;
    }
}

class VardorvisController extends MonsterRoomController {
    readonly fight: VardorvisFight;
    private readonly boss: VardorvisMob;
    private readonly weapon = new MeleeWeapon();
    private readonly props = new Map<SimNpc, PropMob>();
    private readonly stubs: { mob: PropMob; until: number }[] = [];
    private readonly barrier: { mob: UseMob | null; blocker: InvisibleMovementBlocker }[] = [];
    private barrierShown = false;
    private startedAt = 0;
    /** Ticks he has stood unable to reach the player. */
    private stuck = 0;

    constructor(region: RoomRegion, player: Player, seed: number, mode: VardorvisMode) {
        super(region, player, seed, "Vardorvis");
        const open = (t: Tile) => inInterior(t) && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        this.fight = new VardorvisFight(this.fx, mode, open, this.bridge.sim);
        const fight = this.fight;
        const rules = MODES[mode];
        this.boss = new VardorvisMob(region, toTrainer(fight.boss.tile), fight.boss, {
            name: mode === "awakened" ? "Vardorvis (awakened)" : "Vardorvis",
            npc: "npc.vardorvis",
            seqs: VARDORVIS_SEQS,
            size: BOSS_SIZE,
            stats: { attack: rules.attack, strength: fight.strength, defence: fight.defence, range: 1, magic: rules.magic },
            bonuses: BONUSES,
            attackSpeed: ATTACK_RATE,
            reach: 1,
            idle: "seq.npc_vardorvis_01_idle_01",
            walk: "seq.npc_vardorvis_01_walk_forward_01",
            death: "seq.npc_vardorvis_01_death_01",
            regenTicks: 1_000_000,
            stationary: () => fight.rooted,
            attack: (mob) => this.attack(mob),
            hit: (rolled) => {
                const dealt = fight.hitBoss(rolled);
                if (fight.started && this.startedAt === 0) this.startedAt = this.ticks;
                return dealt;
            },
        });
        this.add(this.boss);
        region.setBoss(this.boss);
    }

    protected override awake() {
        return this.fight.started;
    }

    protected get cleared() {
        return this.fight.dead;
    }

    protected step() {
        this.fight.tick();
        const stats = this.boss.currentStats;
        stats.strength = this.boss.stats.strength = this.fight.strength;
        stats.defence = this.boss.stats.defence = this.fight.defence;
        this.checkReach();
        this.syncBarrier();
        this.syncAxes();
        this.syncHeads();
        if (this.fight.entangled) {
            this.fight.entangled = false;
            if (this.player.aggro === this.boss) this.player.setAggro(null);
        }
        if (this.fight.freed) {
            this.fight.freed = false;
            this.player.frozen = 0;
        }
        this.bridge.apply(this.playProps(this.fx.drain()));
    }

    /** Plays sequences on the fight's props (axes, tendrils, heads); the rest goes to the shared bridge. */
    private playProps(events: FxEvent[]): FxEvent[] {
        return events.filter((e) => {
            if (e.kind !== "npc-anim") return true;
            const prop = this.props.get(e.npc);
            if (!prop) return true;
            prop.play(e.seq);
            return false;
        });
    }

    private addProp(npc: SimNpc, mob: PropMob) {
        this.props.set(npc, mob);
        this.region.addMob(mob);
    }

    private dropProp(npc: SimNpc) {
        const mob = this.props.get(npc);
        if (!mob) return;
        this.props.delete(npc);
        this.region.removeMob(mob);
    }

    private syncBarrier() {
        const up = this.fight.barrierUp;
        if (up && !this.barrierShown) {
            this.barrierShown = true;
            for (const piece of barrierPieces()) {
                const blocker = new InvisibleMovementBlocker(this.region, toTrainer(piece.tile));
                this.region.addEntity(blocker);
                const slot: { mob: UseMob | null; blocker: InvisibleMovementBlocker } = { mob: null, blocker };
                this.barrier.push(slot);
                this.fx.spot(["spotanim.vardorvis_spike_spawn_short", "spotanim.vardorvis_spike_spawn_med", "spotanim.vardorvis_spike_spawn_tall"][piece.variant], piece.tile, 0, piece.delay);
                this.fx.later(1 + Math.floor(piece.delay / 30), () => {
                    if (!this.fight.barrierUp) return;
                    slot.mob = new UseMob(this.region, toTrainer(piece.tile), {
                        name: "Tendrils",
                        size: 1,
                        option: () => null,
                        use: () => {},
                        model: () => BARRIER_LOCS[piece.variant],
                        noOutline: true,
                        passable: true,
                    });
                    this.region.addMob(slot.mob);
                });
            }
        }
        if (!up && this.barrierShown && this.fight.barrierDown) {
            this.barrierShown = false;
            const pieces = barrierPieces();
            this.barrier.forEach((slot, i) => {
                if (slot.mob) this.region.removeMob(slot.mob);
                this.region.removeEntity(slot.blocker);
                this.fx.spot(["spotanim.vardorvis_spike_despawn_short", "spotanim.vardorvis_spike_despawn_med", "spotanim.vardorvis_spike_despawn_tall"][pieces[i].variant], pieces[i].tile);
            });
            this.barrier.length = 0;
        }
    }

    private syncAxes() {
        const live = new Set<SimNpc>();
        for (const axe of this.fight.axes) {
            live.add(axe.tendril);
            live.add(axe.npc);
            this.syncAxe(axe);
        }
        for (const npc of [...this.props.keys()]) {
            if (npc.type === "npc.vardorvis_head_tentacle") continue;
            if (!live.has(npc)) this.dropProp(npc);
        }
        for (let i = this.stubs.length - 1; i >= 0; i--) {
            if (this.stubs[i].until > this.ticks) continue;
            this.region.removeMob(this.stubs[i].mob);
            this.stubs.splice(i, 1);
        }
    }

    private syncAxe(axe: Axe) {
        const flying = axe.at !== null;
        if (!flying && !this.props.has(axe.tendril)) {
            this.addProp(axe.tendril, new PropMob(this.region, toTrainer(axe.tendril.tile), { name: "Large Tendril", npc: "npc.vardorvis_big_tentacle", seqs: TENDRIL_SEQS, size: AXE_SIZE }));
            this.props.get(axe.tendril)!.play("seq.npc_vardorvis_axe_01_spawn_01");
        }
        if (!flying) return;
        if (this.props.has(axe.tendril)) {
            this.dropProp(axe.tendril);
            const stub = new PropMob(this.region, toTrainer(axe.tendril.tile), { name: "Axe", npc: "npc.vardorvis_axe_static", seqs: STUB_SEQS, size: AXE_SIZE });
            stub.play("seq.npc_vardorvis_axe_02_attack_end");
            this.region.addMob(stub);
            this.stubs.push({ mob: stub, until: this.ticks + AXE_STUB_TICKS });
        }
        const at = toTrainer(axe.at!);
        const mob = this.props.get(axe.npc);
        if (!mob) {
            const thrown = new PropMob(this.region, toTrainer(axeTile(axe.anchor, 0)), { name: "Axe", npc: "npc.vardorvis_axe", seqs: AXE_SEQS, size: AXE_SIZE });
            this.addProp(axe.npc, thrown);
            thrown.glide(at);
        } else if (mob.location.x !== at.x || mob.location.y !== at.y) mob.glide(at);
    }

    private syncHeads() {
        const live = new Set(this.fight.heads.map((h) => h.npc));
        for (const head of this.fight.heads) {
            if (this.props.has(head.npc)) continue;
            this.addProp(head.npc, new PropMob(this.region, toTrainer(head.npc.tile), { name: "Vardorvis' Head", npc: "npc.vardorvis_head_tentacle", seqs: [], size: 1 }));
        }
        for (const npc of [...this.props.keys()]) if (npc.type === "npc.vardorvis_head_tentacle" && !live.has(npc)) this.dropProp(npc);
    }

    /** He launches a crack under a player he hasn't been able to reach for two of his attack cycles (wiki). */
    private checkReach() {
        const f = this.fight;
        if (!f.started || f.dead || f.rooted || f.strangle !== null || beside(this.boss, this.player)) {
            this.stuck = 0;
            return;
        }
        if (++this.stuck < UNREACHABLE_TICKS) return;
        this.stuck = 0;
        f.throwSpike();
    }

    private attack(mob: MonsterMob): boolean {
        if (!beside(mob, this.player)) return false;
        const plan = this.fight.nextAttack();
        if (plan === null) return false;
        if (plan === "dash") {
            this.bridge.apply(this.playProps(this.fx.drain()));
            const at = toTrainer(this.fight.boss.tile);
            if (at.x !== mob.location.x || at.y !== mob.location.y) mob.setLocation(at);
            return false;
        }
        if (plan === "melee") mob.play("seq.npc_vardorvis_01_melee_01");
        const damage = this.bridge.npcHit(mob, this.weapon, "slash", "melee", this.fight.rules.meleePrayed, MELEE_LANDS);
        this.fight.meleeLanded(damage, MELEE_LANDS);
        this.bridge.apply(this.playProps(this.fx.drain()));
        // The fight counts the ticks to the hidden swing of a Strangle itself.
        return plan !== "entangle";
    }

    /** Seconds from the first hit, for the kill time. */
    get killSeconds(): number {
        return this.startedAt === 0 ? 0 : (this.ticks - this.startedAt) * 0.6;
    }
}

/** The Stranglewood Ritual Site (region 4405): Vardorvis sits in the middle, the player walks in from the south-west. */
export class VardorvisRegion extends RoomRegion {
    controller: VardorvisController | null = null;

    constructor(
        loadouts: Loadout[] = [vardorvisLoadout],
        readonly mode: VardorvisMode = "normal",
    ) {
        super(loadouts, "vardorvis", mode === "awakened" ? "Vardorvis (awakened)" : "Vardorvis");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new VardorvisController(this, player, this.seed, this.mode);
        this.addEntity(this.controller);
        const rules = MODES[this.mode];
        this.controller.fx.message(
            this.mode === "awakened"
                ? `Awakened Vardorvis: ${rules.hitpoints} hitpoints, axes hit ${rules.axe.max} and come every ${rules.axeInterval} ticks.`
                : `Vardorvis: ${rules.hitpoints} hitpoints. Attack him to start; the tendrils close the arena.`,
            "ff981f",
        );
    }
}

export { ARENA };
