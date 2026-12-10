import { Player, Region, Unit } from "osrs-sdk";
import type { IncomingAttackRoll, IncomingAttackRollModifiers, Loadout } from "osrs-sdk";
import { SimNpc } from "../../core/actors";
import { Tile } from "../../core/tile";
import { toTrainer } from "../../cox/sdk/coords";
import { MonsterMob, MonsterSpec } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { PropMob } from "../../boss-kit/PropMob";
import type { Gameval } from "../../generated/gamevals";
import { BARRIER_SEQS, CAVE_SEQS, DIAG_CAVE_SEQS, HEAD_SEQS, TAIL_SEQS } from "./assets";
import { BARRIER, Body, DEFENCE, HEAD_SIZE, HueyFight, PLAYER_START, Phase, SUMMIT_START, TAIL_SIZE, Tail, drainedDefence } from "./hueycoatl";

/** Infobox (head, body and tail alike): 150 attack, 125 defence; stab/slash 100, crush 0, magic 200, ranged 350. */
const BONUSES = {
    attack: { stab: 100, slash: 100, crush: 100, magic: 200, range: 250 },
    defence: { stab: 100, slash: 100, crush: 0, magic: 200, range: 350 },
    other: { meleeStrength: 50, rangedStrength: 50, magicDamage: 1.5, prayer: 0 },
};
const STATS = { attack: 150, strength: 50, defence: DEFENCE, range: 50, magic: 50 };

/** Unit rotations (the engine's: 0 faces east, -PI/2 south): the head looks down the summit, each tail out of its cave. */
const FACE_SOUTH = -Math.PI / 2;
/** A map loc's orientation as a unit rotation: -PI/2 draws the model as the cache has it, each step turns it a quarter clockwise. */
const facing = (ori: number) => FACE_SOUTH - (ori * Math.PI) / 2;
const tailFacing = (side: string) => (side === "west" ? 0 : Math.PI);

/** Every part of her is a dragon to dragonbane weapons (wiki: "vulnerable to the effects of dragonbane weapons"). */
class HueyMob extends MonsterMob {
    readonly isDragon = true;

    constructor(region: Region, npc: SimNpc, spec: MonsterSpec) {
        super(region, toTrainer(npc.tile), npc, spec);
    }

    /** Defence drains stop 5 levels down; checked as each of your attacks rolls. */
    override incomingAttackRollModifiers(attack: IncomingAttackRoll): IncomingAttackRollModifiers {
        this.currentStats.defence = drainedDefence(this.currentStats.defence);
        return super.incomingAttackRollModifiers(attack);
    }

    override attackStep() {
        super.attackStep();
        this.currentStats.defence = drainedDefence(this.currentStats.defence);
    }
}

/** Whether [unit]'s crush attack bonus is its highest (the tail then takes up to 9). */
function crushBest(unit: Unit): boolean {
    const attack = (unit as Unit & { bonuses?: { attack?: Record<string, number> } }).bonuses?.attack;
    if (!attack) return false;
    return attack.crush >= Math.max(attack.stab, attack.slash, attack.magic, attack.range);
}

export class HueyController extends MonsterRoomController {
    readonly fight: HueyFight;
    private readonly bodyMobs = new Map<Body, HueyMob>();
    private readonly caves: UseMob[] = [];
    private readonly caveBroken: boolean[] = [];
    private barrier: UseMob | null = null;
    private barrierModel: Gameval = "loc.huey_p2_barrier";
    private tailMob: HueyMob | null = null;
    private tailProp: PropMob | null = null;
    private defeated: PropMob | null = null;
    private readonly symbols = new Map<number, UseMob>();
    private opened = false;
    killSeconds: number | null = null;
    attacks = 0;

    constructor(
        region: HueyRegion,
        player: Player,
        seed: number,
        phase: Phase,
    ) {
        super(region, player, seed, "The Hueycoatl");
        const walkable = (t: Tile) =>
            t.x >= 0 && t.z >= 0 && t.x < 64 && t.z < 64 && !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL) && (this.fight?.barrierOpen || !HueyFight.underBarrier(t));
        this.fight = new HueyFight(this.fx, this.bridge.sim, { walkable });
        this.fight.skipTo(phase);
        if (this.fight.barrierOpen) this.barrierModel = "loc.huey_p2_barrier_retracted";
        this.drawScenery();
        this.addParts();
    }

    get fightTicks() {
        return this.ticks;
    }

    protected get cleared() {
        return this.fight.dead && this.ticks > this.fight.killedAt + 3;
    }

    protected override get won() {
        return this.fight.dead;
    }

    protected override awake() {
        return false;
    }

    private drawScenery() {
        this.fight.bodies.forEach((body) => {
            const { cave } = body;
            const seqs = cave.diag ? DIAG_CAVE_SEQS : CAVE_SEQS;
            const wide = cave.ori % 2 === 0;
            const mob = new UseMob(this.region, toTrainer(cave.at), {
                name: "Cave entrance",
                size: 3,
                option: () => null,
                use: () => {},
                model: () => (cave.diag ? "loc.df_cave_snow01_entrance03_diag_huey" : "loc.df_cave_snow01_entrance03_huey"),
                pose: () => (this.caveBroken[body.index] ? 1 + seqs.length - 1 : 0),
                rotation: facing(cave.ori),
                shift: cave.diag ? undefined : wide ? { x: 0, y: 0.5 } : { x: -0.5, y: 0 },
                noOutline: true,
                passable: true,
            });
            this.caves[body.index] = mob;
            this.caveBroken[body.index] = body.dead;
            this.region.addMob(mob);
        });
        this.barrier = new UseMob(this.region, toTrainer(BARRIER.at), {
            name: "The Hueycoatl",
            size: BARRIER.height,
            option: () => null,
            use: () => {},
            model: () => this.barrierModel,
            rotation: facing(BARRIER.ori),
            shift: { x: -(BARRIER.height - BARRIER.width) / 2, y: 0 },
            noOutline: true,
            passable: true,
        });
        this.region.addMob(this.barrier);
    }

    private addParts() {
        const fight = this.fight;
        for (const body of fight.bodies) {
            if (body.dead) {
                this.addRubble(body);
                continue;
            }
            const mob = new HueyMob(this.region, body.npc, {
                name: "Hueycoatl body",
                npc: "npc.huey_body_part",
                seqs: [],
                size: 1,
                stats: STATS,
                bonuses: BONUSES,
                attackSpeed: 6,
                reach: 1,
                idle: "seq.huey_body_death_idle",
                walk: "seq.huey_body_death_idle",
                death: "seq.huey_body_death_idle",
                regenTicks: 1_000_000,
                stationary: true,
                targetable: () => !body.dead && fight.phase === "body",
                attack: () => false,
                hit: (rolled) => fight.bodyHit(body, rolled),
            });
            this.bodyMobs.set(body, mob);
            this.add(mob);
        }
        const head = new HueyMob(this.region, fight.head, {
            name: "The Hueycoatl",
            npc: "npc.huey_head",
            seqs: HEAD_SEQS,
            size: HEAD_SIZE,
            stats: STATS,
            bonuses: BONUSES,
            attackSpeed: 5,
            reach: 1,
            idle: () => (fight.shielded ? "seq.huey_shield_idle" : "seq.huey_idle"),
            walk: "seq.huey_idle",
            death: "seq.huey_knockout",
            regenTicks: 1_000_000,
            stationary: true,
            targetable: () => fight.headTargetable,
            model: () => (fight.shielded ? "npc.huey_head_invulnerable" : "npc.huey_head"),
            noHealthBar: () => !fight.headTargetable,
            attack: () => false,
            hit: (rolled) => fight.headHit(rolled),
        });
        head.setRotationImmediate(FACE_SOUTH);
        this.add(head);
    }

    protected step() {
        const attacks = this.fight.tick();
        this.attacks += attacks.length;
        this.syncTail();
        const events = this.fx.drain().filter((e) => {
            if (e.kind !== "npc-anim" || !this.tailProp || e.npc !== this.fight.tail?.npc) return true;
            this.tailProp.play(e.seq);
            return false;
        });
        for (const e of this.bridge.apply(events)) {
            if (e.kind === "loc-add") {
                const mob = new UseMob(this.region, toTrainer(e.loc.tile), {
                    name: "Glowing symbol",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.huey_attack_tiles_loc",
                    noOutline: true,
                    passable: true,
                });
                this.symbols.set(e.loc.id, mob);
                this.region.addMob(mob);
            } else if (e.kind === "loc-del") {
                const mob = this.symbols.get(e.loc.id);
                if (mob) this.region.removeMob(mob);
                this.symbols.delete(e.loc.id);
            } else if (e.kind === "loc-anim") this.animLoc(e.part, e.seq);
            else if (e.kind === "part-model" && e.part === "barrier") this.barrierModel = e.loc as Gameval;
        }
        if (this.fight.barrierOpen && !this.opened) this.openBarrier();
        for (const body of this.fight.bodies)
            if (body.dead && this.bodyMobs.has(body)) {
                this.bodyMobs.delete(body);
                this.addRubble(body);
            }
        if (this.fight.dead) {
            if (this.killSeconds === null) {
                this.killSeconds = this.fight.killedAt * 0.6;
                this.fx.message(`The Hueycoatl is subdued. Kill time: ${formatSeconds(this.killSeconds)}.`, "00ff00");
            }
            if (!this.defeated) {
                this.remove(this.fight.head);
                this.defeated = new PropMob(this.region, toTrainer(this.fight.head.tile), {
                    name: "The Hueycoatl",
                    npc: "npc.huey_head_defeated",
                    seqs: HEAD_SEQS,
                    size: HEAD_SIZE,
                    idle: "seq.huey_knockout_idle",
                });
                this.defeated.setRotationImmediate(FACE_SOUTH);
                this.region.addMob(this.defeated);
                this.defeated.play("seq.huey_knockout");
            }
        }
    }

    private addRubble(body: Body) {
        const rubble = new PropMob(this.region, toTrainer(body.npc.tile), { name: "Rubble", npc: "npc.huey_body_part_broken", seqs: [], size: 1 });
        rubble.setRotationImmediate(FACE_SOUTH);
        this.region.addMob(rubble);
    }

    private animLoc(part: string, seq: string) {
        if (part === "barrier") {
            const index = BARRIER_SEQS.indexOf(seq as (typeof BARRIER_SEQS)[number]);
            if (index >= 0) void this.barrier?.playAnimation(1 + index);
            return;
        }
        const i = Number(part.slice("cave".length));
        const cave = this.caves[i];
        const body = this.fight.bodies[i];
        if (!cave || !body) return;
        const seqs = body.cave.diag ? DIAG_CAVE_SEQS : CAVE_SEQS;
        const index = seqs.indexOf(seq as never);
        if (index < 0) return;
        if (index === 1) this.caveBroken[i] = true;
        void cave.playAnimation(1 + index);
    }

    /** The body coil slides off the path: its tiles open for walking and for line of sight. */
    private openBarrier() {
        this.opened = true;
        const region = this.region as unknown as { mapMove: Uint8Array | null; mapLos: Uint8Array | null; tileCollisionFlagIndex(x: number, y: number): number };
        for (let x = BARRIER.at.x; x < BARRIER.at.x + BARRIER.width; x++)
            for (let z = BARRIER.at.z; z < BARRIER.at.z + BARRIER.height; z++) {
                const i = region.tileCollisionFlagIndex(x, 63 - z);
                if (region.mapMove && i >= 0) region.mapMove[i] = 0;
                if (region.mapLos && i >= 0) region.mapLos[i] = 0;
            }
    }

    /** The tail: an attackable npc while whole, then a broken prop that keeps slamming. */
    private syncTail() {
        const tail = this.fight.tail;
        if (!tail) return;
        if (tail.broken) {
            if (this.tailMob) {
                const at = toTrainer(tail.npc.tile);
                this.mobs.delete(tail.npc);
                this.region.removeMob(this.tailMob);
                this.tailMob = null;
                this.tailProp = new PropMob(this.region, at, { name: "Hueycoatl tail (broken)", npc: "npc.huey_tail_broken", seqs: TAIL_SEQS, size: TAIL_SIZE, idle: "seq.npc_huey_tail_idle_01" });
                this.tailProp.setRotationImmediate(tailFacing(tail.side));
                this.region.addMob(this.tailProp);
                this.tailProp.play("seq.npc_huey_tail_break_01");
            }
            return;
        }
        if (!this.tailMob) {
            this.tailMob = this.tailOf(tail);
            this.add(this.tailMob);
            this.tailMob.play("seq.npc_huey_tail_appear_01");
        }
        if (this.tailMob.getPerceivedRotation(0) !== tailFacing(tail.side)) this.tailMob.setRotationImmediate(tailFacing(tail.side));
    }

    private tailOf(tail: Tail): HueyMob {
        return new HueyMob(this.region, tail.npc, {
            name: "Hueycoatl tail",
            npc: "npc.huey_tail",
            seqs: TAIL_SEQS,
            size: TAIL_SIZE,
            stats: STATS,
            bonuses: BONUSES,
            attackSpeed: 6,
            reach: 1,
            idle: "seq.npc_huey_tail_idle_01",
            walk: "seq.npc_huey_tail_idle_01",
            death: "seq.npc_huey_tail_break_01",
            regenTicks: 1_000_000,
            stationary: true,
            targetable: () => tail.targetable,
            attack: () => false,
            hit: (rolled, _style, by) => this.fight.tailHit(rolled, crushBest(by)),
        });
    }
}

export function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

/** The Hueycoatl's arena: you climb in by the pocket of body caves and fight your way up to the summit. */
export class HueyRegion extends RoomRegion {
    controller: HueyController | null = null;

    constructor(
        loadouts: Loadout[],
        readonly phase: Phase = "body",
    ) {
        super(loadouts, "hueycoatl", "The Hueycoatl");
    }

    protected get start() {
        return this.phase === "body" ? PLAYER_START : SUMMIT_START;
    }

    protected setup(player: Player) {
        this.controller = new HueyController(this, player, this.seed, this.phase);
        this.addEntity(this.controller);
    }
}
