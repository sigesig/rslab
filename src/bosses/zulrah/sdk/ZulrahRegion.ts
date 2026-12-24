import type { ProjectileOptions } from "osrs-sdk";
import { ItemName, LineOfSight, MagicWeapon, MeleeWeapon, Player, Projectile, RangedWeapon, Region, TileMarker } from "osrs-sdk";
import type { Loadout, Location, Unit, UnitBonuses } from "osrs-sdk";
import { gv } from "../../../assets";
import { SimNpc } from "../../../core/actors";
import { Tile } from "../../../core/tile";
import type { FxEvent } from "../../../core/fx";
import { toSim, toTrainer } from "../../../cox/sdk/coords";
import { MonsterMob, MonsterSpec, beside, fixedMax } from "../../../cox/sdk/MonsterMob";
import { MonsterRoomController, magicDelay } from "../../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../../cox/sdk/RoomRegion";
import { UseMob } from "../../../cox/sdk/UseMob";
import { SNAKELING_SEQS, ZULRAH_SEQS } from "../assets";
import { SNAKELING_NPCS, Snakeling, ZULRAH_NPCS, ZulrahFight } from "../logic/fight";
import { Form, PLAYER_START, Phase, SPOTS, STAND, WIKI_MARKERS, ZULRAH_SIZE } from "../logic/rotations";
import { maxLoadout } from "./loadouts";
import { RingOfRecoil } from "./ZulrahItems";
import { recoilOf } from "../logic/recoil";

const START_DELAY = 3;
const ZULRAH_MAX = 41;
/** Further than any spot is from any island tile, so Zulrah never walks or loses its target. */
const ZULRAH_REACH = 30;
/** A twisted bow's reach, the longest of the kits. */
const PLAYER_REACH = 10;
/** How far from a guide's tile to look for one that can see Zulrah. */
const STAND_SEARCH = 3;
const SNAKELING_MELEE_MAX = 15;
const SNAKELING_MAGIC_MAX = 13;
const SNAKELING_MAGIC_REACH = 8;
const SNAKELING_SPAWN_TICKS = 2;
const HINTS_KEY = "zulrah-hints";
const HINT_COLOUR = "#00ffff";
const WIKI_COLOUR = "#ffff00";

const zulrahBonuses = (magic: number, range: number): UnitBonuses => ({
    attack: { stab: 0, slash: 0, crush: 0, magic: 50, range: 50 },
    defence: { stab: 0, slash: 0, crush: 0, magic, range },
    other: { meleeStrength: 20, rangedStrength: 0, magicDamage: 1, prayer: 0 },
});

/** Defence bonuses per form (wiki): green is weak to magic, crimson to magic, tanzanite to ranged. */
const ZULRAH_BONUSES: Record<Form, UnitBonuses> = {
    serpentine: zulrahBonuses(-45, 50),
    magma: zulrahBonuses(0, 300),
    tanzanite: zulrahBonuses(300, 0),
};

const SNAKELING_BONUSES: Record<Snakeling["kind"], UnitBonuses> = {
    melee: {
        attack: { stab: 120, slash: 0, crush: 0, magic: 0, range: 0 },
        defence: { stab: -40, slash: -40, crush: -40, magic: -40, range: -40 },
        other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
    },
    magic: {
        attack: { stab: 0, slash: 0, crush: 0, magic: 80, range: 0 },
        defence: { stab: -40, slash: -40, crush: -40, magic: -40, range: -40 },
        other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
    },
};

/** Zulrah itself: one mob that changes model with its form and disappears while under the swamp. */
class ZulrahMob extends MonsterMob {
    fight: ZulrahFight | null = null;

    override visible() {
        return super.visible() && !this.fight?.hidden;
    }

    /** A click while it rises or sinks does nothing but stop the player: it isn't kept for later. */
    override contextActions(region: Region, x: number, y: number) {
        const actions = super.contextActions(region, x, y);
        if (actions.length || !this.fight || this.fight.dead || this.fight.hidden) return actions;
        const player = region.players[0];
        return [
            {
                text: [
                    { text: "Attack ", fillStyle: "white" },
                    { text: this.mobName(), fillStyle: "yellow" },
                ],
                action: () => {
                    player.interruptCombat();
                    player.destinationLocation = player.location;
                },
            },
        ];
    }

    override get bonuses(): UnitBonuses {
        return this.fight ? ZULRAH_BONUSES[this.fight.form] : super.bonuses;
    }
}

/** A marker that follows the fight: the tile to stand on for this phase (or the next, while Zulrah is under). */
class StandMarker extends TileMarker {
    constructor(
        region: Region,
        private readonly where: () => Location | null,
    ) {
        super(region, { x: 0, y: 0 }, HINT_COLOUR, 1, false);
    }

    override visible() {
        const at = this.where();
        if (!at) return false;
        this.location = at;
        return true;
    }
}

/** One of the wiki's fixed Zulrah tile markers, shown while hints are on. */
class HintMarker extends TileMarker {
    constructor(
        region: Region,
        location: Location,
        private readonly shown: () => boolean,
    ) {
        super(region, location, WIKI_COLOUR, 1, false);
    }

    override visible() {
        return this.shown();
    }
}

class ZulrahController extends MonsterRoomController {
    readonly fight: ZulrahFight;
    private readonly zulrahMob: ZulrahMob;
    private readonly clouds = new Map<number, UseMob>();
    private readonly stands = new Map<Phase, Location>();

    constructor(region: ZulrahRegion, player: Player, seed: number, forced?: 1 | 2 | 3 | 4) {
        super(region, player, seed, "Zulrah");
        const fight = (this.fight = new ZulrahFight(
            this.fx,
            this.bridge.sim,
            {
                attack: (style, delay) => this.spit(style, delay),
                canSee: () => LineOfSight.mobHasLineOfSightOfPlayer(region, player, this.zulrahMob.location.x, this.zulrahMob.location.y, ZULRAH_SIZE, ZULRAH_REACH, true),
                whip: (damage, stunTicks) => {
                    player.addProjectile(new Projectile(null, damage, player, player, "typeless", { setDelay: 0, source: "Tail whip" } as ProjectileOptions));
                    player.interruptCombat();
                    player.stunned = Math.max(player.stunned, stunTicks);
                    player.freeze(stunTicks);
                    player.addSpotAnim({ id: gv("spotanim.stunned_thieving"), channel: "room" });
                },
                cloud: (damage) => player.addProjectile(new Projectile(null, damage, player, player, "venom", { setDelay: 0, source: "Venom clouds" } as ProjectileOptions)),
                envenom: () => this.bridge.poison.envenom(),
                stand: (phase) => toSim(this.standFor(phase)),
            },
            forced,
        ));
        this.zulrahMob = new ZulrahMob(region, toTrainer(fight.tile), fight.zulrah, {
            name: "Zulrah",
            npc: ZULRAH_NPCS.serpentine as MonsterSpec["npc"],
            seqs: ZULRAH_SEQS,
            size: ZULRAH_SIZE,
            stats: { attack: 1, strength: 1, defence: 300, range: 300, magic: 300 },
            bonuses: ZULRAH_BONUSES.serpentine,
            attackSpeed: 3,
            reach: ZULRAH_REACH,
            idle: "seq.snakeboss_idle",
            walk: "seq.snakeboss_idle",
            death: "seq.snakeboss_death",
            regenTicks: 1000,
            stationary: true,
            targetable: () => fight.targetable,
            model: () => ZULRAH_NPCS[fight.form] as MonsterSpec["npc"],
            faces: () => (fight.looksAt && !fight.dead ? ({ location: toTrainer(fight.looksAt), size: 1 } as Unit) : null),
            attack: () => false,
            hit: (rolled) => fight.hit(rolled),
        });
        this.zulrahMob.fight = fight;
        this.zulrahMob.autoRetaliate = false;
        this.add(this.zulrahMob);
    }

    /** Zulrah's ranged or magic attack: rolled now against the prayer up now, landing after [delay] ticks. */
    private spit(style: "ranged" | "magic", delay: number) {
        const ranged = style === "ranged";
        const weapon = fixedMax(ranged ? new RangedWeapon() : new MagicWeapon(), ZULRAH_MAX);
        const damage = this.bridge.npcHit(this.zulrahMob, weapon, ranged ? "range" : "magic", ranged ? "missiles" : "magic", 0, delay, ranged && this.fight.form === "tanzanite" ? "Zulrah's blue form" : undefined);
        this.recoil(this.zulrahMob, damage, delay);
        return { hit: weapon.lastHitHit, damage };
    }

    /**
     * Recoil from the worn ring (floor(damage / 10) + 1 back at the attacker), which npcHit skips; it is what kills
     * snakelings. Suffering (i) never runs out, a ring of recoil shatters after 40.
     */
    private recoil(mob: MonsterMob, damage: number, delay: number) {
        const ring = this.player.equipment.ring;
        let recoil = 0;
        if (ring?.itemName === ItemName.RING_OF_SUFFERING_I) recoil = recoilOf(damage, Infinity);
        else if (ring instanceof RingOfRecoil) {
            recoil = recoilOf(damage, ring.charges);
            ring.charges -= recoil;
            if (recoil > 0 && ring.charges <= 0) {
                this.player.equipment.ring = undefined;
                this.fx.message("Your Ring of Recoil has shattered.", "ef1020");
            }
        }
        if (recoil > 0) mob.addProjectile(new Projectile(null, recoil, this.player, mob, "recoil", { setDelay: delay + 1, visuals: { hidden: true } }));
    }

    /** A kill ends with the fight's own summary, not a room-cleared line. */
    protected get cleared() {
        return false;
    }

    protected override get won() {
        return this.fight.dead;
    }

    /** The tile to stand on now: this phase's while Zulrah is up, the next one's while it's down. */
    standTile(): Location | null {
        const f = this.fight;
        if (f.dead || f.state === "waiting") return null;
        return this.standFor(f.state === "diving" || f.state === "under" ? f.nextPhase : f.phase);
    }

    private standFor(phase: Phase): Location {
        let at = this.stands.get(phase);
        if (!at) this.stands.set(phase, (at = this.attackFrom(phase)));
        return at;
    }

    /**
     * The guide's tile for [phase], or the nearest island tile to it where the player and Zulrah see
     * each other: some guide tiles sit in a pillar's shadow (the crimson safespots), where neither can attack.
     */
    private attackFrom(phase: Phase): Location {
        const guide = toTrainer(STAND[phase.stand]);
        const zulrah = toTrainer(SPOTS[phase.spot]);
        let best: Location | null = null;
        let bestScore = Infinity;
        for (let dx = -STAND_SEARCH; dx <= STAND_SEARCH; dx++)
            for (let dy = -STAND_SEARCH; dy <= STAND_SEARCH; dy++) {
                const at = { x: guide.x + dx, y: guide.y + dy };
                const score = dx * dx + dy * dy;
                if (score >= bestScore || !this.mutualSight(zulrah, at)) continue;
                best = at;
                bestScore = score;
            }
        return best ?? guide;
    }

    private mutualSight(zulrah: Location, at: Location): boolean {
        const region = this.region;
        if (region.mapFlags(at.x, at.y) & Region.MAP_FULL) return false;
        const x = Math.min(Math.max(at.x, zulrah.x), zulrah.x + ZULRAH_SIZE - 1);
        const y = Math.min(Math.max(at.y, zulrah.y - ZULRAH_SIZE + 1), zulrah.y);
        return (
            LineOfSight.hasLineOfSight(region, zulrah.x, zulrah.y, at.x, at.y, ZULRAH_SIZE, ZULRAH_REACH, true) &&
            LineOfSight.hasLineOfSight(region, at.x, at.y, x, y, 1, PLAYER_REACH, false)
        );
    }

    protected step() {
        const f = this.fight;
        if (this.ticks === START_DELAY) f.start();
        f.tick();
        this.zulrahMob.aggro = f.dead || f.looksAt ? undefined : this.player;
        if (!f.dead && !f.targetable && this.player.aggro === this.zulrahMob) this.player.interruptCombat();
        for (const s of f.snakelings) if (!this.mobs.has(s.npc)) this.add(this.snakelingMob(s));
        this.dropGone();
        this.flush();
    }

    /** Applies the fight's queued effects now, placing and lifting the cloud locs. */
    private flush() {
        for (const e of this.bridge.apply(this.fx.drain())) this.loc(e);
    }

    private loc(e: FxEvent) {
        if (e.kind === "loc-add") {
            const mob = new UseMob(this.region, toTrainer(e.loc.tile), {
                name: "Toxic cloud",
                size: 3,
                option: () => null,
                use: () => {},
                model: () => "loc.snakeboss_poisoncloud",
                noOutline: true,
                passable: true,
            });
            this.clouds.set(e.loc.id, mob);
            this.region.addMob(mob);
        } else if (e.kind === "loc-del") {
            const mob = this.clouds.get(e.loc.id);
            if (mob) this.region.removeMob(mob);
            this.clouds.delete(e.loc.id);
        }
    }

    private dropGone() {
        const live = new Set<SimNpc>([this.fight.zulrah, ...this.fight.snakelings.map((s) => s.npc)]);
        for (const [npc, mob] of [...this.mobs]) {
            if (live.has(npc)) continue;
            this.mobs.delete(npc);
            if (mob.dying < 0) this.region.removeMob(mob);
        }
    }

    private snakelingMob(snakeling: Snakeling): MonsterMob {
        const magic = snakeling.kind === "magic";
        const mob = new MonsterMob(this.region, toTrainer(snakeling.npc.tile), snakeling.npc, {
            name: "Snakeling",
            npc: SNAKELING_NPCS[snakeling.kind] as MonsterSpec["npc"],
            seqs: SNAKELING_SEQS,
            size: 1,
            stats: magic ? { attack: 1, strength: 1, defence: 1, range: 1, magic: 185 } : { attack: 140, strength: 138, defence: 1, range: 1, magic: 1 },
            bonuses: SNAKELING_BONUSES[snakeling.kind],
            attackSpeed: 3,
            reach: magic ? SNAKELING_MAGIC_REACH : 1,
            idle: "seq.snakeboss_pet_idle",
            walk: "seq.snakeboss_pet_walk_forward",
            death: "seq.snakeboss_pet_death",
            regenTicks: 1000,
            attack: (m) => this.snakelingAttack(m, snakeling),
        });
        mob.busy = SNAKELING_SPAWN_TICKS;
        mob.play("seq.snakeboss_pet_spawn");
        return mob;
    }

    private snakelingAttack(mob: MonsterMob, snakeling: Snakeling): boolean {
        if (snakeling.kind === "melee") {
            if (!beside(mob, this.player)) return false;
            mob.play("seq.snakeboss_pet_attack");
            const weapon = fixedMax(new MeleeWeapon(), SNAKELING_MELEE_MAX);
            this.recoil(mob, this.bridge.npcHit(mob, weapon, "stab", "melee", 0), 0);
            if (weapon.lastHitHit) this.bridge.poison.envenom();
            return true;
        }
        mob.play("seq.snakeboss_pet_attack");
        const delay = magicDelay(this.distanceTo(mob));
        const weapon = fixedMax(new MagicWeapon(), SNAKELING_MAGIC_MAX);
        this.recoil(mob, this.bridge.npcHit(mob, weapon, "magic", "magic", 0, delay), delay);
        if (weapon.lastHitHit) this.bridge.poison.envenom();
        this.fx.projectile(snakeling.npc, this.bridge.sim, "spotanim.snakeboss_minion_spell", delay);
        this.flush();
        return true;
    }
}

/** Zulrah's shrine, plane 0, stitched from the two map squares it straddles (rooms.ts). */
export class ZulrahRegion extends RoomRegion {
    controller: ZulrahController | null = null;
    hints = localStorage.getItem(HINTS_KEY) !== "off";

    constructor(
        loadouts: Loadout[] = [maxLoadout],
        /** Plays one rotation over and over; otherwise each rotation is picked at random, as in the game. */
        readonly forced?: 1 | 2 | 3 | 4,
    ) {
        super(loadouts, "zulrah", "Zulrah's shrine");
    }

    protected get start(): Tile {
        return PLAYER_START;
    }

    setHints(on: boolean) {
        this.hints = on;
        localStorage.setItem(HINTS_KEY, on ? "on" : "off");
    }

    protected setup(player: Player) {
        const controller = (this.controller = new ZulrahController(this, player, this.seed, this.forced));
        this.addEntity(controller);
        for (const at of WIKI_MARKERS) this.addEntity(new HintMarker(this, toTrainer(at), () => this.hints));
        this.addEntity(new StandMarker(this, () => (this.hints ? controller.standTile() : null)));
        controller.fx.message(this.forced ? `Practising rotation ${this.forced}.` : "Zulrah picks one of its four rotations at random.", "ff981f");
    }
}
