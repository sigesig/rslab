import { Location, MagicWeapon, Player, RangedWeapon } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { Tile } from "../../core/tile";
import { SimNpc } from "../../core/actors";
import { DEATHLY_MAGE_SEQS, DEATHLY_RANGER_SEQS, gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { TightropeFight, landingDelay } from "../rooms/tightrope";
import { CoxScaling } from "../scaling";
import { tightropeLoadout } from "./CoxLoadout";
import { locFacing, toTrainer } from "./coords";
import { Errands } from "./Errand";
import { MonsterMob, MonsterSpec, fixedMax } from "./MonsterMob";
import { MonsterRoomController, magicDelay, thrownDelay } from "./MonsterRoom";
import { addKeystone, takeKeystone } from "./RaidItems";
import { RoomRegion } from "./RoomRegion";
import { UseMob } from "./UseMob";
import { DEATHLY_ARROW, DEATHLY_SPELL } from "../projectiles";

/** The keystone's map orientation. */
const KEYSTONE_ORI = 2;

/** Wiki max hits, scaled for a maxed solo raider. */
const RANGER_MAX = 70;
const MAGE_MAX = 22;
/** Guess (no published number): protection prayers halve the damage that gets through. */
const PRAYED_FACTOR = 0.5;
const REACH = 10;
const ATTACK_SPEED = 4;

interface Rope {
    /** The two rope-end tiles, west then east (trainer coordinates). */
    ends: [Location, Location];
}

class TightropeController extends MonsterRoomController {
    readonly fight: TightropeFight;
    private readonly errands: Errands;
    private readonly arrow = fixedMax(new RangedWeapon(), RANGER_MAX);
    private readonly blast = fixedMax(new MagicWeapon(), MAGE_MAX);
    /** Tiles still to walk on the rope, the landing last; empty when not crossing. */
    private crossing: Location[] = [];
    private running = false;

    constructor(
        region: RoomRegion,
        player: Player,
        spots: { rangers: Tile[]; mages: Tile[]; rope: Rope; keystone: Tile; barrier: Tile },
        seed: number,
    ) {
        super(region, player, seed, "Tightrope");
        const s = CoxScaling.SOLO_MAXED;
        this.errands = new Errands(region, player);
        const fight = (this.fight = new TightropeFight(this.fx, s, { rangers: spots.rangers, mages: spots.mages }));
        const common = {
            size: 1,
            attackSpeed: ATTACK_SPEED,
            reach: REACH,
            death: "seq.human_death" as Gameval,
            regenTicks: 25,
            stationary: true,
            attack: (mob: MonsterMob) => this.attack(mob),
        };
        const guardian = (npc: SimNpc, spec: Omit<MonsterSpec, keyof typeof common | "hit">) =>
            this.add(
                new MonsterMob(region, toTrainer(npc.tile), npc, {
                    ...common,
                    ...spec,
                    hit: (rolled) => {
                        fight.provoke(npc);
                        const dealt = Math.min(npc.hp, rolled);
                        npc.hp -= dealt;
                        return dealt;
                    },
                }),
            );
        const defence = { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 };
        for (const npc of fight.rangers)
            guardian(npc, {
                name: "Deathly ranger",
                npc: "npc.raids_tightrope_ranger",
                seqs: DEATHLY_RANGER_SEQS,
                stats: { attack: 1, strength: 1, defence: s.defence(155), range: s.offence(210), magic: s.offence(155) },
                bonuses: {
                    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 120 },
                    defence,
                    other: { meleeStrength: 0, rangedStrength: 70, magicDamage: 1, prayer: 0 },
                },
                idle: "seq.human_ready",
                walk: "seq.human_walk_f",
            });
        for (const npc of fight.mages)
            guardian(npc, {
                name: "Deathly mage",
                npc: "npc.raids_tightrope_mage",
                seqs: DEATHLY_MAGE_SEQS,
                stats: { attack: 1, strength: 1, defence: s.defence(155), range: 1, magic: s.offence(210) },
                bonuses: {
                    attack: { stab: 0, slash: 0, crush: 0, magic: 120, range: 0 },
                    defence,
                    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                },
                idle: "seq.human_staffready",
                walk: "seq.human_halberdwalk_f",
            });

        const [west, east] = spots.rope.ends;
        for (const [from, to] of [[west, east], [east, west]] as const)
            region.addMob(
                new UseMob(region, from, {
                    name: "Tightrope",
                    size: 1,
                    option: () => (this.crossing.length ? null : "Cross"),
                    use: () => this.goCross(from, to),
                    model: () => null,
                    clickHeight: 0.5,
                }),
            );
        region.addMob(
            new UseMob(region, toTrainer(spots.keystone), {
                name: "Keystone crystal",
                size: 1,
                option: () => (fight.keystone === "ledge" ? "Take" : null),
                use: () => this.goTakeKeystone(toTrainer(spots.keystone)),
                model: () => (fight.keystone === "ledge" ? "loc.raids_tightrope_keystone_loc" : null),
                rotation: locFacing(KEYSTONE_ORI),
            }),
        );
        /** The barrier is one tile wide and two long, across the way out. */
        const barrier = toTrainer(spots.barrier);
        region.addMob(
            new UseMob(region, barrier, {
                name: "Shimmering barrier",
                size: 1,
                option: () => (fight.opened ? null : "Dispel"),
                use: () => this.goDispel(barrier),
                model: () => (fight.opened ? null : "loc.raids_tightrope_barrier"),
                pose: () => 1,
                rotation: -Math.PI / 2,
                shift: { x: 0, y: -0.5 },
            }),
        );
    }

    protected get cleared() {
        return this.fight.cleared;
    }

    protected override awake(mob: MonsterMob) {
        return this.fight.isAwake(mob.npc);
    }

    protected step() {
        this.errands.tick();
        this.walkRope();
        for (const [npc, mob] of this.mobs) {
            if (this.player.aggro === mob) this.fight.provoke(npc);
            this.fight.track(npc, this.distanceTo(mob));
        }
    }

    private goCross(from: Location, to: Location) {
        this.errands.start({
            at: from,
            size: 1,
            act: () => {
                this.startCrossing(from, to);
                return 0;
            },
        });
    }

    /** Lays out the walk: every rope tile from this end to the far one, then the ledge past it. */
    private startCrossing(from: Location, to: Location) {
        const dx = Math.sign(to.x - from.x);
        const path: Location[] = [];
        for (let x = from.x; x !== to.x + dx; x += dx) path.push({ x, y: from.y });
        path.push({ x: to.x + dx, y: to.y });
        this.crossing = path;
        this.running = this.player.running;
        this.player.running = false;
        if (!this.fight.cleared) this.fight.alarm();
    }

    /** One step along the rope a tick; the player can't walk off it or fight until across. */
    private walkRope() {
        const next = this.crossing.shift();
        if (!next) return;
        const p = this.player;
        p.interruptCombat();
        p.location = { ...next };
        p.visualPath.push({ ...next, run: false });
        p.destinationLocation = { ...next };
        p.pathTargetLocation = undefined;
        if (this.crossing.length) p.playAnimation(gv("seq.human_walk_logbalance"));
        else p.running = this.running;
    }

    private goTakeKeystone(at: Location) {
        this.errands.start({
            at,
            size: 1,
            act: () => {
                if (this.fight.keystone !== "ledge") return 0;
                if (!addKeystone(this.player)) {
                    chat.push("You don't have enough inventory space.");
                    return 0;
                }
                this.player.playAnimation(gv("seq.human_pickuptable"));
                this.fight.takeKeystone();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    private goDispel(at: Location) {
        this.errands.start({
            at,
            size: 1,
            act: () => {
                if (this.fight.opened) return 0;
                if (this.fight.keystone === "carried" && !takeKeystone(this.player)) {
                    chat.push("You need the keystone crystal to dispel the barrier.");
                    return 0;
                }
                this.fight.dispel();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    /**
     * Arrows for rangers, water blasts for mages (a guess: the wiki names no spell). Prayer makes
     * some shots miss and halves the rest; shots at a raider on the rope wait until they step off.
     */
    private attack(mob: MonsterMob): boolean {
        if (this.fight.cleared) return false;
        const ranger = mob.npc.type === "npc.raids_tightrope_ranger";
        const distance = this.distanceTo(mob);
        const delay = landingDelay(ranger ? thrownDelay(distance) : magicDelay(distance), this.crossing.length);
        mob.play(ranger ? "seq.human_bow" : "seq.human_caststrike_staff");
        this.fx.projectile(mob.npc, this.bridge.sim, ranger ? "spotanim.rune_arrow_travel" : "spotanim.waterblast_travel", delay, ranger ? DEATHLY_ARROW : DEATHLY_SPELL);
        if (!ranger) this.fx.later(delay, () => this.fx.spot("spotanim.waterblast_impact", this.bridge.sim));
        const protection = ranger ? "missiles" : "magic";
        const factor = this.fight.prayedMiss(this.bridge.sim.protects(protection)) ? 0 : PRAYED_FACTOR;
        this.bridge.npcHit(mob, ranger ? this.arrow : this.blast, ranger ? "range" : "magic", protection, factor, delay);
        this.bridge.apply(this.fx.drain());
        return true;
    }
}

/**
 * The tightrope room (layout 0): rangers on the north ledge, mages on the ledge south of the rope,
 * the keystone east past the rope and the barrier at the west way out.
 */
export class TightropeRegion extends RoomRegion {
    controller: TightropeController | null = null;

    constructor(loadouts: Loadout[] = [tightropeLoadout]) {
        super(loadouts, "tightrope", "Chambers of Xeric: Tightrope");
    }

    protected get start() {
        return this.roomTile(16, 2);
    }

    protected setup(player: Player) {
        const t = (x: number, z: number) => this.roomTile(x, z);
        this.controller = new TightropeController(
            this,
            player,
            {
                rangers: [t(20, 26), t(20, 25), t(21, 26)],
                mages: [t(21, 20), t(22, 20), t(21, 19)],
                rope: { ends: [toTrainer(t(18, 23)), toTrainer(t(26, 23))] },
                keystone: t(28, 26),
                barrier: t(6, 16),
            },
            this.seed,
        );
        this.addEntity(this.controller);
    }
}
