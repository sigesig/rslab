import { CombatStyle, Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, sameTile, translate } from "../../core/tile.js";
import { OlmArena, OlmHazards, Telegraph } from "./hazards.js";
import { CoxScaling } from "../scaling.js";
import { OLM_ACID_DRIP, OLM_MOUTH, OLM_SPHERE, OLM_TO_FLOOR } from "../projectiles.js";

export type Side = "east" | "west";
export type Power = "acid" | "flame" | "crystal";
export type OlmPart = "head" | "left" | "right";
type Zone = "left" | "front" | "right";
type Step = "standard" | "empty" | "crystal-burst" | "lightning" | "teleport";

const SIDES: Record<Side, { headX: number; leftZ: number; rightZ: number }> = {
    east: { headX: 38, leftZ: 37, rightZ: 47 },
    west: { headX: 23, leftZ: 47, rightZ: 37 },
};

/** The Olm room in the room's own local coordinates (the same 64x64 grid the server uses). */
export const OLM_ARENA = { minX: 28, maxX: 37, minZ: 35, maxZ: 51, headZ: 42 } as const;

const PART_LOCS: Record<OlmPart, { spawning: string; live: string; cave: string }> = {
    head: { spawning: "loc.olm_head_spawning", live: "loc.olm_head", cave: "loc.olm_head_cave" },
    left: { spawning: "loc.olm_hand_left_spawning", live: "loc.olm_hand_left", cave: "loc.olm_hand_left_cave" },
    right: { spawning: "loc.olm_hand_right_spawning", live: "loc.olm_hand_right", cave: "loc.olm_hand_right_cave" },
};

/**
 * The Great Olm: a head and two claws that rise from the east or west wall. Every phase but the
 * last ends when both claws are down; Olm sinks under a rain of crystals and rises on the other
 * wall with a new power. The head heals any damage until the final phase, where it falls once the
 * claws are dead. Actions follow the wiki's twelve-step rotation, one step every four ticks.
 * A port of OlmFight.kt from content/raids/cox.
 */
export class OlmFight {
    readonly arena: OlmArena;
    private readonly hazards: OlmHazards;
    private readonly usedPowers = new Set<Power>();
    private readonly settleIn = new Map<OlmPart, number>();
    private readonly shown = new Map<OlmPart, string>();
    private readonly extraNpcs = new Set<SimNpc>();

    head: SimNpc | null = null;
    left: SimNpc | null = null;
    right: SimNpc | null = null;
    phase = 0;
    side: Side = "east";
    power: Power | null = null;
    risen = false;
    dead = false;
    readonly lastPhase: number;

    private spawnTicks = -1;
    private cooldown = 0;
    private step = 0;
    private sinkTimer = -1;
    private magic = true;
    private zone: Zone = "front";
    private catchUp = false;
    private clenchTicks = 0;
    private reviveTimer = -1;
    private headHealTimer = -1;
    private leftHealIn = -1;
    private leftHealing = 0;

    constructor(
        private readonly fx: Fx,
        private readonly scaling: CoxScaling,
        private readonly players: () => SimPlayer[],
    ) {
        this.lastPhase = BASE_PHASES - 1 + Math.floor(scaling.partySize / PLAYERS_PER_EXTRA_PHASE);
        this.arena = this.makeArena();
        this.hazards = new OlmHazards(fx, this.arena);
    }

    get finalPhase(): boolean {
        return this.phase === this.lastPhase;
    }

    get penultimate(): boolean {
        return this.phase === this.lastPhase - 1;
    }

    /** The head phase follows the penultimate one in place: no claws, and the head can be killed. */
    get headVulnerable(): boolean {
        return this.finalPhase;
    }

    /** From the penultimate phase on the head glows: every power is open to it. */
    private get enraged(): boolean {
        return this.phase >= this.lastPhase - 1;
    }

    get clenched(): boolean {
        return this.clenchTicks > 0;
    }

    get castsMagic(): boolean {
        return this.magic;
    }

    get sinking(): boolean {
        return this.sinkTimer >= 0;
    }

    get telegraphs(): readonly Telegraph[] {
        return this.hazards.telegraphs;
    }

    get acidPools(): Tile[] {
        return this.hazards.poolTiles;
    }

    get fireWalls(): SimNpc[] {
        return this.hazards.fireWallNpcs();
    }

    burning(p: SimPlayer): boolean {
        return this.hazards.burning(p);
    }

    dripping(p: SimPlayer): boolean {
        return this.hazards.dripping(p);
    }

    douse(npc: SimNpc): boolean {
        return this.hazards.douse(npc);
    }

    partTile(part: OlmPart): Tile {
        const s = SIDES[this.side];
        const z = part === "head" ? OLM_ARENA.headZ : part === "left" ? s.leftZ : s.rightZ;
        return { x: s.headX, z };
    }

    partState(part: OlmPart): string | undefined {
        return this.shown.get(part);
    }

    isOlm(npc: SimNpc): boolean {
        return npc === this.head || npc === this.left || npc === this.right;
    }

    private get canClench(): boolean {
        return !this.clenched && !this.finalPhase && !this.penultimate && alive(this.right);
    }

    rise(): void {
        if (this.risen || this.dead) return;
        this.risen = true;
        this.power = this.pickPower();
        this.head = this.spawnPart(HEAD, "head");
        this.left = this.spawnPart(LEFT, "left");
        this.right = this.spawnPart(RIGHT, "right");
        this.show("head", PART_LOCS.head.spawning, this.enraged ? HEAD_SPAWN_ENRAGED : HEAD_SPAWN);
        this.show("left", PART_LOCS.left.spawning, LEFT_SPAWN);
        this.show("right", PART_LOCS.right.spawning, RIGHT_SPAWN);
        this.spawnTicks = RISE_TICKS - 1;
        this.cooldown = RISE_TICKS;
        this.step = 0;
        this.zone = "front";
        this.clenchTicks = 0;
        this.reviveTimer = -1;
        this.leftHealIn = -1;
        this.leftHealing = 0;
        const message = this.penultimate
            ? "The Great Olm's head glows: every power is with it now."
            : `The Great Olm rises with the power of ${this.power?.charAt(0).toUpperCase()}${this.power?.slice(1)}!`;
        this.fx.message(message, RED);
    }

    private pickPower(): Power | null {
        if (this.finalPhase || this.penultimate) return null;
        let fresh = POWERS.filter((p) => !this.usedPowers.has(p));
        if (fresh.length === 0) fresh = POWERS.filter((p) => p !== this.power);
        const chosen = this.fx.random.pick(fresh);
        this.usedPowers.add(chosen);
        return chosen;
    }

    private spawnPart(type: string, part: OlmPart): SimNpc {
        return new SimNpc(type, this.partTile(part), this.scaling.hitpoints(BASE_HP[part]));
    }

    /** Runs once per tick. [targets] are the raiders in the arena. True once Olm dies. */
    tick(targets: SimPlayer[]): boolean {
        this.hazards.tick(targets);
        this.tickVisuals();
        if (!this.risen || this.dead) return false;
        if (this.sinkTimer >= 0) {
            this.tickSinking(targets);
            return false;
        }
        const head = this.head;
        if (!head) return false;
        const healed = this.hazards.takeSiphonHeal();
        if (healed > 0) head.heal(healed);
        if (!head.alive) {
            this.die();
            return true;
        }
        this.tickHeadHeal(head);
        this.tickClaws();
        if (!alive(this.left) && !alive(this.right) && !this.finalPhase) {
            if (this.penultimate) this.finalStand();
            else this.sink();
            return false;
        }
        if (this.finalPhase && targets.length > 0 && this.fx.random.nextInt(FINAL_CRYSTAL_ODDS) === 0) {
            this.hazards.fallingCrystal(this.fx.random.pick(targets).tile, FALLING_DIRECT, FALLING_ADJACENT);
        }
        if (targets.length === 0 || --this.cooldown > 0) return false;
        this.cooldown = ATTACK_TICKS;
        this.act(head, targets);
        return false;
    }

    private act(head: SimNpc, targets: SimPlayer[]): void {
        const current = ROTATION[this.step % ROTATION.length];
        this.step++;
        this.tickLeftClawHeal();
        const catching = this.catchUp;
        this.catchUp = false;
        if (current === "standard") {
            this.standard(head, targets, false);
            return;
        }
        if (catching) this.standard(head, targets, true);
        switch (current) {
            case "crystal-burst":
                if (!this.finalPhase) this.special(targets, () => this.crystalBurst(targets));
                break;
            case "lightning":
                if (!this.finalPhase) this.special(targets, () => this.lightning());
                break;
            case "teleport":
                if (this.finalPhase) this.siphon(head);
                else this.special(targets, () => this.teleport(targets));
                break;
        }
    }

    /** A special needs the left claw up and someone where the head is looking: a well-timed skip stops it. */
    private special(targets: SimPlayer[], action: () => void): void {
        if (!alive(this.left) || this.clenched) return;
        if (!targets.some((t) => this.zoneOf(t.tile) === this.zone)) {
            this.turn(this.busiestZone(targets));
            return;
        }
        action();
    }

    private busiestZone(targets: SimPlayer[]): Zone {
        const counts = ZONES.map((z) => targets.filter((t) => this.zoneOf(t.tile) === z).length);
        return ZONES[counts.indexOf(Math.max(...counts))];
    }

    /** A skipped standard attack is caught up on the next step, but a skipped catch-up is just lost. */
    private standard(head: SimNpc, targets: SimPlayer[], catchingUp: boolean): void {
        const inZone = targets.filter((t) => this.zoneOf(t.tile) === this.zone);
        if (inZone.length === 0) {
            this.turn(this.busiestZone(targets));
            if (!catchingUp) this.catchUp = true;
            return;
        }
        const phaseOdds = this.finalPhase ? FINAL_PHASE_ATTACK_ODDS : PHASE_ATTACK_ODDS;
        if (this.fx.random.nextInt(phaseOdds) === 0) this.phaseAttack(head, targets);
        else if (this.fx.random.nextInt(SPHERE_ODDS) === 0) this.spheres(head, inZone);
        else this.basic(head, inZone);
    }

    private basic(head: SimNpc, inZone: SimPlayer[]): void {
        this.animate("head", this.attackSeq());
        const spot = this.magic ? MAGIC_PROJ : RANGED_PROJ;
        const protection: Protection = this.magic ? "magic" : "missiles";
        const max = this.scaling.offence(this.finalPhase ? FINAL_MAX_HIT : this.penultimate ? PENULTIMATE_MAX_HIT : MAX_HIT);
        for (const target of inZone) {
            this.fx.projectile(head, target, spot, HIT_DELAY, OLM_MOUTH);
            let damage = this.fx.roll(range(0, max));
            if (target.protects(protection)) damage = Math.floor((damage * PRAYED_PERCENT) / 100);
            this.fx.hazard(target, damage, HIT_DELAY);
        }
        if (this.fx.random.nextInt(STYLE_SWAP_ODDS) === 0) this.magic = !this.magic;
    }

    private spheres(head: SimNpc, inZone: SimPlayer[]): void {
        this.animate("head", this.attackSeq());
        for (const target of inZone) {
            const sphere = this.fx.random.pick(SPHERES);
            if (target.overhead) {
                target.overhead = null;
                target.drain("prayer", Math.floor(target.stats.prayer / 2));
                this.fx.message("The Great Olm's sphere strips your prayers away!", RED);
            }
            this.fx.projectile(head, target, sphere.spot, SPHERE_TICKS, OLM_SPHERE);
            this.fx.message(sphere.message, sphere.colour);
            this.hazards.after(SPHERE_TICKS, () => {
                this.fx.spot(sphere.impact, target);
                if (target.protects(sphere.prayer)) return;
                this.fx.hazard(target, Math.floor(target.hp / 2));
            });
        }
    }

    private phaseAttack(head: SimNpc, targets: SimPlayer[]): void {
        const chosen = this.power ?? this.fx.random.pick(POWERS);
        this.animate("head", this.attackSeq());
        const target = this.fx.random.pick(targets);
        const coin = this.fx.random.bool();
        switch (chosen) {
            case "acid":
                if (coin) {
                    for (let i = 0; i < ACID_SPRAY_POOLS + targets.length; i++) {
                        const t = this.arena.randomTile();
                        this.fx.projectile(head, t, ACID_SPIT, ACID_TRAVEL, OLM_TO_FLOOR);
                        this.hazards.after(ACID_TRAVEL, () => this.hazards.acidPool(t));
                    }
                } else {
                    this.fx.projectile(head, target, ACID_SPIT, ACID_TRAVEL, OLM_ACID_DRIP);
                    this.fx.message("The Great Olm has smothered you in acid. It starts to drip off slowly.", RED);
                    this.hazards.acidDrip(target);
                }
                break;
            case "flame":
                if (coin) {
                    this.hazards.fireWall(head, target);
                } else {
                    this.fx.projectile(head, target, BURN_TRAVEL, HIT_DELAY, OLM_MOUTH);
                    this.hazards.after(HIT_DELAY, () => this.hazards.deepBurn(target));
                }
                break;
            case "crystal":
                if (coin) {
                    this.fx.message("The Great Olm has chosen you as its target - watch out!", RED);
                    for (let i = 0; i < TARGET_CRYSTALS; i++) {
                        this.hazards.after(i * TARGET_CRYSTAL_GAP + 1, () => {
                            if (this.arena.contains(target.tile)) {
                                this.hazards.fallingCrystal(target.tile, TARGET_CRYSTAL_DAMAGE, null);
                            }
                        });
                    }
                } else {
                    const bombs = this.scaling.partySize <= SMALL_PARTY ? SMALL_PARTY_BOMBS : MAX_BOMBS;
                    for (let i = 0; i < bombs; i++) this.hazards.crystalBomb(head, this.arena.randomTile());
                }
                break;
        }
    }

    private crystalBurst(targets: SimPlayer[]): void {
        this.playOnce("left", LEFT_CRYSTAL_BURST);
        for (const player of targets) {
            const t = player.tile;
            const seed = this.fx.addLoc(CRYSTAL_SMALL, t);
            this.hazards.after(CRYSTAL_TICKS, () => {
                this.fx.delLoc(seed);
                const burst = this.fx.addLoc(CRYSTAL_LARGE, t);
                this.fx.spot(SHATTER, t);
                for (const other of this.arena.players()) {
                    if (!sameTile(other.tile, t)) continue;
                    this.fx.teleport(other, this.arena.freeNear(t));
                    this.fx.hazard(other, this.fx.roll(CRYSTAL_DAMAGE));
                }
                this.hazards.after(CRYSTAL_LINGER, () => this.fx.delLoc(burst));
            });
        }
    }

    private lightning(): void {
        this.playOnce("left", LEFT_EARTHSHOCK);
        const columns = this.fx.random.shuffle(this.arena.columns).slice(0, LIGHTNING_BOLTS);
        for (const column of columns) this.hazards.lightning(column, this.fx.random.bool());
    }

    private teleport(targets: SimPlayer[]): void {
        this.playOnce("left", LEFT_EARTHQUAKE);
        const shuffled = this.fx.random.shuffle(targets).slice(0, MAX_PORTAL_TARGETS);
        const pairs: Array<[SimPlayer, SimPlayer | null]> = [];
        if (shuffled.length === 1) pairs.push([shuffled[0], null]);
        else for (let i = 0; i + 1 < shuffled.length; i += 2) pairs.push([shuffled[i], shuffled[i + 1]]);
        for (const [a, b] of pairs) {
            this.fx.message(`The Great Olm has paired you with ${b?.name ?? "nobody"}! Stand together.`, RED);
            if (b) this.fx.message(`The Great Olm has paired you with ${a.name}! Stand together.`, RED);
        }
        this.hazards.portals(pairs);
        if (this.penultimate) this.leftHealIn = LEFT_HEAL_DELAY;
    }

    private siphon(head: SimNpc): void {
        this.animate("head", this.attackSeq());
        const shields = Array.from({ length: SIPHON_SHIELDS }, () => this.arena.randomTile());
        this.fx.message("The Great Olm is siphoning life. Stand in a shield!", RED);
        this.hazards.siphon(head, shields);
    }

    /** Damage the player's hit actually deals to an Olm part, after the part's hit rules. */
    modifyHit(npc: SimNpc, damage: number, style: CombatStyle): number {
        if (npc === this.head) {
            if (this.finalPhase && !this.headVulnerable) return 0;
            return style === "ranged" ? damage : Math.floor((damage * OFF_STYLE_PERCENT) / 100);
        }
        if (npc === this.left) {
            if (this.clenched) return 0;
            if (this.leftHealing > 0) return 0;
            return style === "melee" ? damage : Math.floor((damage * OFF_STYLE_PERCENT) / 100);
        }
        if (npc === this.right) {
            return style === "magic" ? damage : Math.floor((damage * OFF_STYLE_PERCENT) / 100);
        }
        return damage;
    }

    /** Applies a player's hit to an Olm part, with the part's hit rules and reactions. */
    hit(npc: SimNpc, rolled: number, style: CombatStyle): number {
        if (!this.isOlm(npc) || !npc.alive || this.sinking || this.spawnTicks >= 0) return 0;
        if (npc === this.left && this.leftHealing > 0) {
            npc.heal(Math.floor((rolled * (style === "melee" ? 100 : OFF_STYLE_PERCENT)) / 100));
            return 0;
        }
        const damage = Math.min(npc.hp, this.modifyHit(npc, rolled, style));
        npc.hp -= damage;
        if (npc === this.head && !this.finalPhase) this.headHealTimer = HEAD_HEAL_TICKS;
        if (npc === this.left && this.canClench && damage * CLENCH_FRACTION >= npc.maxHp) this.clench();
        return damage;
    }

    /** Penultimate phase: two attacks after the swap the left claw turns damage into healing for two attacks. */
    private tickLeftClawHeal(): void {
        if (this.leftHealing > 0 && --this.leftHealing === 0) this.fx.message("The Great Olm's left claw stops healing.");
        if (this.leftHealIn < 0 || --this.leftHealIn > 0) return;
        this.leftHealIn = -1;
        if (!alive(this.left)) return;
        this.leftHealing = LEFT_HEAL_ATTACKS + 1;
        this.playOnce("left", LEFT_HEAL);
        this.fx.message("The Great Olm's left claw glows: hitting it now heals it!", RED);
    }

    /** The penultimate phase's claws are down: Olm stays on this wall and fights on with its head alone. */
    private finalStand(): void {
        this.phase++;
        this.settleIn.clear();
        this.clenchTicks = 0;
        this.reviveTimer = -1;
        this.leftHealIn = -1;
        this.leftHealing = 0;
        this.headHealTimer = -1;
        this.cooldown = ATTACK_TICKS;
        this.step = 0;
        this.fx.message("The Great Olm is giving its all. This is its final stand.", RED);
    }

    private clench(): void {
        this.clenchTicks = CLENCH_TICKS;
        this.playOnce("left", LEFT_CLENCH);
        this.fx.message("The Great Olm's left claw clenches to protect itself temporarily.");
    }

    private tickHeadHeal(head: SimNpc): void {
        if (this.headHealTimer < 0 || --this.headHealTimer >= 0) return;
        head.heal(head.maxHp);
    }

    private tickClaws(): void {
        if (this.clenchTicks > 0 && --this.clenchTicks === 0) {
            this.playOnce("left", LEFT_UNCLENCH);
            this.fx.message("The Great Olm's left claw reveals itself once more.");
        }
        if (!this.penultimate) return;
        const leftUp = alive(this.left);
        const rightUp = alive(this.right);
        if (leftUp === rightUp) {
            this.reviveTimer = -1;
            return;
        }
        if (this.reviveTimer < 0) {
            this.reviveTimer = REVIVE_TICKS;
            return;
        }
        if (--this.reviveTimer > 0) return;
        this.reviveTimer = -1;
        if (!leftUp) this.left = this.revive(LEFT, "left");
        if (!rightUp) this.right = this.revive(RIGHT, "right");
        this.fx.message("The Great Olm's claw regenerates!", RED);
    }

    private revive(type: string, part: OlmPart): SimNpc {
        const npc = this.spawnPart(type, part);
        this.show(part, PART_LOCS[part].live, part === "left" ? LEFT_SPAWN : RIGHT_SPAWN);
        this.settleIn.set(part, SPAWN_ANIM_TICKS);
        return npc;
    }

    private sink(): void {
        this.settleIn.clear();
        this.animate("head", HEAD_SINK);
        this.sinkTimer = SINK_TICKS;
        this.cooldown = 0;
        this.despawnAll();
    }

    private tickSinking(targets: SimPlayer[]): void {
        if (this.sinkTimer % TRANSITION_CRYSTAL_GAP === 0) {
            for (const target of targets) {
                this.hazards.fallingCrystal(target.tile, FALLING_DIRECT, FALLING_ADJACENT);
                this.hazards.fallingCrystal(this.arena.randomTile(), FALLING_DIRECT, FALLING_ADJACENT);
            }
        }
        if (--this.sinkTimer >= 0) return;
        this.show("head", PART_LOCS.head.cave);
        this.risen = false;
        this.phase++;
        this.side = this.side === "east" ? "west" : "east";
        this.rise();
    }

    private die(): void {
        this.dead = true;
        this.show("head", PART_LOCS.head.cave, HEAD_SINK);
        this.hazards.clear();
        this.despawnAll();
    }

    private despawnAll(): void {
        this.head = null;
        this.left = null;
        this.right = null;
    }

    end(): void {
        this.hazards.clear();
        this.despawnAll();
    }

    private zoneOf(t: Tile): Zone {
        const dz = t.z - (OLM_ARENA.headZ + HEAD_CENTRE);
        const south = dz < -ZONE_HALF_WIDTH;
        const north = dz > ZONE_HALF_WIDTH;
        if (!south && !north) return "front";
        return (this.side === "east") === south ? "left" : "right";
    }

    private turn(to: Zone): void {
        if (to === this.zone) return;
        const from = this.zone;
        this.zone = to;
        this.animate("head", turnSeq(from, to, this.enraged));
    }

    private playOnce(part: OlmPart, seq: string, ticks = ACTION_TICKS): void {
        this.animate(part, seq);
        this.settleIn.set(part, ticks);
    }

    private animate(part: OlmPart, seq: string): void {
        if (part === "head") this.settleIn.set("head", ACTION_TICKS);
        this.fx.animLoc(part, seq);
    }

    private idleSeq(part: OlmPart): string {
        if (part === "left") return this.clenchTicks > 0 ? LEFT_CLENCHED_IDLE : LEFT_IDLE;
        if (part === "right") return RIGHT_IDLE;
        return (this.enraged ? HEAD_IDLE_ENRAGED : HEAD_IDLE)[this.zone];
    }

    private attackSeq(): string {
        return (this.enraged ? HEAD_ATTACK_ENRAGED : HEAD_ATTACK)[this.zone];
    }

    private npcOf(part: OlmPart): SimNpc | null {
        return part === "head" ? this.head : part === "left" ? this.left : this.right;
    }

    private tickVisuals(): void {
        if (!this.risen) return;
        if (this.spawnTicks >= 0 && --this.spawnTicks < 0) {
            for (const part of PARTS) if (alive(this.npcOf(part))) this.show(part, PART_LOCS[part].live);
            this.settleIn.set("head", 1);
        }
        if (this.spawnTicks >= 0) return;
        for (const part of PARTS) {
            const wait = this.settleIn.get(part);
            if (wait === undefined) continue;
            if (wait > 1) {
                this.settleIn.set(part, wait - 1);
                continue;
            }
            this.settleIn.delete(part);
            if (alive(this.npcOf(part))) this.fx.animLoc(part, this.idleSeq(part));
        }
        for (const part of ["left", "right"] as const) {
            if (!alive(this.npcOf(part)) && this.shown.get(part) !== PART_LOCS[part].cave) {
                this.show(part, PART_LOCS[part].cave, part === "left" ? LEFT_DEATH : RIGHT_DEATH);
            }
        }
    }

    private show(part: OlmPart, loc: string, seq?: string): void {
        this.shown.set(part, loc);
        this.fx.partModel(part, loc);
        if (seq) this.fx.animLoc(part, seq);
    }

    private makeArena(): OlmArena {
        const columns = rangeList(OLM_ARENA.minX, OLM_ARENA.maxX);
        const rows = rangeList(OLM_ARENA.minZ, OLM_ARENA.maxZ);
        const contains = (t: Tile) =>
            t.x >= OLM_ARENA.minX && t.x <= OLM_ARENA.maxX && t.z >= OLM_ARENA.minZ && t.z <= OLM_ARENA.maxZ;
        const fx = this.fx;
        const extra = this.extraNpcs;
        return {
            columns,
            rows,
            contains,
            players: () => this.players().filter((p) => contains(p.tile) && p.alive),
            randomTile: () => ({ x: fx.random.pick(columns), z: fx.random.pick(rows) }),
            freeNear: (t) => {
                const options: Tile[] = [];
                for (let dx = -1; dx <= 1; dx++) {
                    for (let dz = -1; dz <= 1; dz++) {
                        const o = translate(t, dx, dz);
                        if ((dx !== 0 || dz !== 0) && contains(o)) options.push(o);
                    }
                }
                return options.length > 0 ? fx.random.pick(options) : t;
            },
            spawn: (type, t) => {
                const npc = new SimNpc(type, t, 1);
                extra.add(npc);
                return npc;
            },
            despawn: (npc) => {
                extra.delete(npc);
            },
        };
    }
}

const alive = (npc: SimNpc | null): boolean => npc !== null && npc.alive;

const rangeList = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

function turnSeq(from: Zone, to: Zone, enraged: boolean): string {
    const key = `${from}>${to}`;
    const plain: Record<string, string> = {
        "front>left": "seq.olm_head_turn_left",
        "left>front": "seq.olm_head_turn_left_reverse",
        "front>right": "seq.olm_head_turn_right",
        "right>front": "seq.olm_head_turn_right_reverse",
        "left>right": "seq.olm_head_turn_left_right",
        "right>left": "seq.olm_head_turn_right_left",
    };
    const angry: Record<string, string> = {
        "front>left": "seq.olm_head_rotate_left_enraged",
        "left>front": "seq.olm_head_rotate_left_reversed_enraged",
        "front>right": "seq.olm_head_rotate_right_enraged",
        "right>front": "seq.olm_head_rotate_right_reversed_enraged",
        "left>right": "seq.olm_head_rotate_left_right_enraged",
        "right>left": "seq.olm_head_rotate_right_left_enraged",
    };
    return (enraged ? angry : plain)[key];
}

export const HEAD = "npc.olm_head";
export const LEFT = "npc.olm_hand_left";
export const RIGHT = "npc.olm_hand_right";

const BASE_HP: Record<OlmPart, number> = { head: 800, left: 600, right: 600 };
const RED = "ff0000";
const POWERS: Power[] = ["acid", "flame", "crystal"];
const ZONES: Zone[] = ["left", "front", "right"];
const PARTS: OlmPart[] = ["head", "left", "right"];

const ZONE_HALF_WIDTH = 2;
/** Part tiles run five north from their anchor, so the head faces the middle of z 42..46. */
const HEAD_CENTRE = 2;
const BASE_PHASES = 4;
const PLAYERS_PER_EXTRA_PHASE = 8;
const RISE_TICKS = 6;
const SINK_TICKS = 16;
const TRANSITION_CRYSTAL_GAP = 2;
const ATTACK_TICKS = 4;
const HIT_DELAY = 3;
const MAX_HIT = 27;
const PENULTIMATE_MAX_HIT = 28;
const FINAL_MAX_HIT = 29;
const LEFT_HEAL_DELAY = 2;
const LEFT_HEAL_ATTACKS = 2;
const PRAYED_PERCENT = 22;
const STYLE_SWAP_ODDS = 5;
const PHASE_ATTACK_ODDS = 3;
const FINAL_PHASE_ATTACK_ODDS = 2;
const SPHERE_ODDS = 6;
const SPHERE_TICKS = 5;
const FINAL_CRYSTAL_ODDS = 3;

const OFF_STYLE_PERCENT = 34;
const HEAD_HEAL_TICKS = 8;
const CLENCH_FRACTION = 20;
const CLENCH_TICKS = 50;
const REVIVE_TICKS = 50;

const CRYSTAL_TICKS = 4;
const CRYSTAL_LINGER = 6;
const CRYSTAL_DAMAGE = range(25, 40);
const FALLING_DIRECT = range(16, 25);
const FALLING_ADJACENT = range(10, 16);
const TARGET_CRYSTALS = 11;
const TARGET_CRYSTAL_GAP = 2;
const TARGET_CRYSTAL_DAMAGE = range(15, 20);
const SMALL_PARTY = 2;
const SMALL_PARTY_BOMBS = 2;
const MAX_BOMBS = 3;
const ACID_SPRAY_POOLS = 5;
const ACID_TRAVEL = 3;
const LIGHTNING_BOLTS = 4;
const MAX_PORTAL_TARGETS = 8;
const SIPHON_SHIELDS = 2;

const ROTATION: Step[] = [
    "standard", "empty", "standard", "crystal-burst",
    "standard", "empty", "standard", "lightning",
    "standard", "empty", "standard", "teleport",
];

const SPHERES: Array<{ spot: string; impact: string; prayer: Protection; message: string; colour: string }> = [
    { spot: "spotanim.olm_weak_melee_proj", impact: "spotanim.olm_weak_melee_impact", prayer: "melee", message: "The Great Olm fires a sphere of aggression your way.", colour: "ff0000" },
    { spot: "spotanim.olm_weak_range_proj", impact: "spotanim.olm_weak_range_impact", prayer: "missiles", message: "The Great Olm fires a sphere of accuracy and dexterity your way.", colour: "00ff00" },
    { spot: "spotanim.olm_weak_mage_proj", impact: "spotanim.olm_weak_mage_impact", prayer: "magic", message: "The Great Olm fires a sphere of magical power your way.", colour: "a020f0" },
];

const ACTION_TICKS = 2;
const SPAWN_ANIM_TICKS = 5;
const HEAD_IDLE: Record<Zone, string> = {
    left: "seq.olm_head_idle_left",
    front: "seq.olm_head_idle_front",
    right: "seq.olm_head_idle_right",
};
const HEAD_IDLE_ENRAGED: Record<Zone, string> = {
    left: "seq.olm_head_idle_left_enraged",
    front: "seq.olm_head_idle_front_enraged",
    right: "seq.olm_head_idle_right_enraged",
};
const HEAD_ATTACK: Record<Zone, string> = {
    left: "seq.olm_head_attack_acid_left",
    front: "seq.olm_head_attack_acid_front",
    right: "seq.olm_head_attack_acid_right",
};
const HEAD_ATTACK_ENRAGED: Record<Zone, string> = {
    left: "seq.olm_head_attack_left_enraged",
    front: "seq.olm_head_attack_front_enraged",
    right: "seq.olm_head_attack_right_enraged",
};
const LEFT_IDLE = "seq.olm_hand_left_idle";
const LEFT_CLENCHED_IDLE = "seq.olm_hand_left_stunned_idle";
const RIGHT_IDLE = "seq.olm_hand_right_idle";
const HEAD_SPAWN = "seq.olm_head_spawn";
const HEAD_SPAWN_ENRAGED = "seq.olm_head_spawn_enraged";
const HEAD_SINK = "seq.olm_head_death_front";
const LEFT_SPAWN = "seq.olm_hand_left_spawn";
const RIGHT_SPAWN = "seq.olm_hand_right_spawn";
const LEFT_DEATH = "seq.olm_hand_left_death";
const RIGHT_DEATH = "seq.olm_hand_right_death";
const LEFT_CRYSTAL_BURST = "seq.olm_hand_left_cast_stun";
const LEFT_EARTHSHOCK = "seq.olm_hand_left_cast_earthshock";
const LEFT_EARTHQUAKE = "seq.olm_hand_left_cast_earthquake";
const LEFT_HEAL = "seq.olm_hand_left_cast_heal";
const LEFT_CLENCH = "seq.olm_hand_left_stunned";
const LEFT_UNCLENCH = "seq.olm_hand_left_unstunned";
const MAGIC_PROJ = "spotanim.olm_firebreath_travel";
const RANGED_PROJ = "spotanim.olm_generic_range_proj";
const ACID_SPIT = "spotanim.olm_acid_spit";
const BURN_TRAVEL = "spotanim.olm_burnwithme_travel";
const SHATTER = "spotanim.raids_olm_shattercrystal";
const CRYSTAL_SMALL = "loc.olm_crystal_attack_small";
const CRYSTAL_LARGE = "loc.olm_crystal_attack_large";
