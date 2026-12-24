import { CombatStyle, Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, chebyshev } from "../../core/tile.js";
import { olmShot } from "../projectiles.js";
import { CoxScaling } from "../scaling.js";
import { HeadAim, OlmArena, OlmHazards, autoTicks } from "./hazards.js";
import { HeadAttacks, Power, PowerAttack } from "./headAttacks.js";
import { OLM_ARENA, Side, Zone, fireWallFits, inView, isOlmFloor, mouthTile, towardsLeftClaw } from "./view.js";

export { OLM_ARENA, isOlmFloor } from "./view.js";
export type { Side } from "./view.js";
export type { Power } from "./headAttacks.js";
export type OlmPart = "head" | "left" | "right";
type Step = "attack" | "empty" | "special";
type Special = "crystal-burst" | "lightning" | "portals" | "heal";

/** South west tiles of the five by five parts: the left claw sits flush with the wall, the others a tile deeper. */
const PART_TILES: Record<Side, Record<OlmPart, Tile>> = {
    east: { head: { x: 39, z: 42 }, left: { x: 38, z: 37 }, right: { x: 39, z: 47 } },
    west: { head: { x: 22, z: 42 }, left: { x: 23, z: 47 }, right: { x: 22, z: 37 } },
};

const PART_LOCS: Record<OlmPart, { spawning: string; live: string; cave: string }> = {
    head: { spawning: "loc.olm_head_spawning", live: "loc.olm_head", cave: "loc.olm_head_cave" },
    left: { spawning: "loc.olm_hand_left_spawning", live: "loc.olm_hand_left", cave: "loc.olm_hand_left_cave" },
    right: { spawning: "loc.olm_hand_right_spawning", live: "loc.olm_hand_right", cave: "loc.olm_hand_right_cave" },
};

/** Whether an attack of the head's gets through a player's defence; the sim's page rolls it from their gear. */
export type OlmAccuracy = (style: "magic" | "ranged", target: SimPlayer) => boolean;

/**
 * The Great Olm: a head and two claws that rise from the east or west wall. Every phase but the last ends when both
 * claws are down; Olm sinks under a rain of crystals and rises on the other wall with a new power. The head heals any
 * damage until the final stand, where it falls once the claws are dead. It acts every four ticks: attack, empty step,
 * attack, claw special (the wiki's rotation). Timings follow recorded solo raids (Scim.GG's Great Olm facts, MIT).
 */
export class OlmFight {
    readonly arena: OlmArena;
    private readonly hazards: OlmHazards;
    private readonly usedPowers = new Set<Power>();
    private readonly shown = new Map<OlmPart, string>();

    head: SimNpc | null = null;
    left: SimNpc | null = null;
    right: SimNpc | null = null;
    phase = 0;
    side: Side = "east";
    power: Power | null = null;
    risen = false;
    dead = false;
    readonly lastPhase: number;

    private now = 0;
    private risenAt = 0;
    /** Ticks until the next action; Olm's other timers run on the even ticks of this clock. */
    private actionIn = 0;
    private step = 0;
    private special = 0;
    private fallAt = -1;
    private riseAt = -1;
    private standAt = -1;
    private magic = true;
    private headAttacks = new HeadAttacks();
    private sphereReadyAt = 0;
    private zone: Zone = "front";
    private catchUp = false;
    private leftClawHit = false;
    private rightClawHit = false;
    private clawDamage = 0;
    private clenchedUntil = -1;
    private gripping = false;
    private readonly clawUpAt = { left: 0, right: 0 };
    private readonly clawDownAt = { left: -1, right: -1 };
    private healFrom = -1;

    constructor(
        private readonly fx: Fx,
        private readonly scaling: CoxScaling,
        private readonly players: () => SimPlayer[],
        private readonly hits: OlmAccuracy = () => true,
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
        return this.now < this.clenchedUntil;
    }

    get castsMagic(): boolean {
        return this.magic;
    }

    /** From the last claw's death to the next rise nothing can be hurt. */
    get sinking(): boolean {
        return this.riseAt >= 0;
    }

    /** A risen part, or a claw that grew back, can't be hurt for its first ticks. */
    private rising(npc: SimNpc): boolean {
        const since = npc === this.left ? this.clawUpAt.left : npc === this.right ? this.clawUpAt.right : this.risenAt;
        return this.now < since + UNATTACKABLE_TICKS;
    }

    get acidPools(): Tile[] {
        return this.hazards.poolTiles;
    }

    get fireWalls(): SimNpc[] {
        return this.hazards.fireWallNpcs();
    }

    get closedTiles(): Tile[] {
        return this.hazards.closedTiles();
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
        return PART_TILES[this.side][part];
    }

    partState(part: OlmPart): string | undefined {
        return this.shown.get(part);
    }

    isOlm(npc: SimNpc): boolean {
        return npc === this.head || npc === this.left || npc === this.right;
    }

    private get aim(): HeadAim {
        return { side: this.side, zone: this.zone, enraged: this.enraged };
    }

    rise(): void {
        if (this.risen || this.dead) return;
        this.risen = true;
        this.risenAt = this.now;
        this.riseAt = -1;
        this.fallAt = -1;
        this.power = this.pickPower();
        this.magic = this.fx.random.bool();
        this.headAttacks = new HeadAttacks();
        this.sphereReadyAt = 0;
        this.zone = "front";
        this.step = 0;
        this.special = 0;
        this.catchUp = false;
        this.leftClawHit = false;
        this.rightClawHit = false;
        this.actionIn = this.phase === 0 ? FIRST_ACTION_TICKS : LATER_ACTION_TICKS;
        this.resetClaws();
        this.clawUpAt.left = this.now;
        this.clawUpAt.right = this.now;
        for (const part of PARTS) {
            this.setPart(part, new SimNpc(PART_NPCS[part], this.partTile(part), this.scaling.hitpoints(BASE_HP[part])));
            this.show(part, PART_LOCS[part].spawning, UNDERGROUND[part]);
        }
        this.hazards.after(RISE_ANIM_DELAY, () => {
            for (const part of PARTS) this.play(part, part === "head" && this.enraged ? HEAD_SPAWN_ENRAGED : SPAWN[part]);
            this.fx.sound(RUMBLE_SOUND, HEAD_SOUND_TILE[this.side], 15, 15);
        });
        this.hazards.after(RISE_ANIM_DELAY + SPAWN_ANIM_TICKS, () => {
            for (const part of PARTS) if (alive(this.npcOf(part))) this.show(part, PART_LOCS[part].live);
        });
        if (this.power) this.fx.message(`The Great Olm rises with the power of ${this.power}.`, POWER_COLOURS[this.power]);
    }

    private resetClaws(): void {
        this.clawDamage = 0;
        this.clenchedUntil = -1;
        this.gripping = false;
        this.healFrom = -1;
        this.clawDownAt.left = -1;
        this.clawDownAt.right = -1;
    }

    private pickPower(): Power | null {
        if (this.enraged) return null;
        let fresh = POWERS.filter((p) => !this.usedPowers.has(p));
        if (fresh.length === 0) fresh = POWERS.filter((p) => p !== this.power);
        const chosen = this.fx.random.pick(fresh);
        this.usedPowers.add(chosen);
        return chosen;
    }

    /** Runs once per tick. [targets] are the raiders in the arena. True once Olm dies. */
    tick(targets: SimPlayer[]): boolean {
        this.now++;
        this.hazards.tick(targets);
        this.tickVisuals();
        if (this.dead || (!this.risen && !this.sinking)) return false;
        const head = this.head;
        if (this.fallAt >= 0 && this.now >= this.fallAt) {
            this.tickSunk();
            return false;
        }
        if (!head) return false;
        const healed = this.hazards.takeSiphonHeal();
        if (healed > 0) head.heal(healed);
        if (!head.alive) {
            this.die();
            return true;
        }
        this.regenerate(head);
        this.tickClaws();
        if (this.standAt >= 0 && this.now >= this.standAt) this.finalStand();
        this.act(head, targets);
        return false;
    }

    /** One tick of the clock every action runs on. It keeps running after the last claw's death until the head falls. */
    private act(head: SimNpc, targets: SimPlayer[]): void {
        this.actionIn--;
        const gripped = this.actionIn % 2 === 0 && this.grip();
        if (this.actionIn > 0) return;
        this.actionIn = ATTACK_TICKS;
        const step = STEPS[this.step];
        const clawStep = step !== "attack";
        if (clawStep) this.clenchIfHurt();
        // While the claw clenches, or as it starts to grip, its step waits: the head goes on with the attack before it.
        const held = clawStep && (gripped || this.clenched);
        this.step = held ? this.step - 1 : (this.step + 1) % STEPS.length;
        if (targets.length > 0) this.perform(head, targets, step, gripped);
    }

    /**
     * Someone the head can't see makes it turn instead (it catches that attack up on the next step); on a step with no
     * attack it turns to the side of the claw that was hit last, or back to the middle.
     */
    private perform(head: SimNpc, targets: SimPlayer[], step: Step, gripped: boolean): void {
        const cast = step === "special" && !gripped ? this.nextSpecial() : null;
        const seen = targets.filter((t) => inView(this.zone, this.side, t.tile));
        const leftHit = this.leftClawHit;
        const rightHit = this.rightClawHit;
        if (seen.length === 0) {
            this.turn(this.zoneFor(targets[0].tile, leftHit, rightHit));
            this.catchUp = step === "attack";
            this.leftClawHit = false;
            this.rightClawHit = false;
            return;
        }
        const attacks = step === "attack" || this.catchUp;
        this.catchUp = false;
        if (attacks) this.headAttack(head, seen);
        if (cast && this.canCast()) this.castSpecial(cast, targets);
        if (step === "attack") return;
        this.leftClawHit = false;
        this.rightClawHit = false;
        if (!attacks) this.turn(this.freeTurn(seen[0].tile, leftHit, rightHit));
    }

    /** Where the head turns to find someone out of its view: a side is reached through the middle unless its claw was hit. */
    private zoneFor(t: Tile, leftHit: boolean, rightHit: boolean): Zone {
        if (this.zone === "front" || !inView("front", this.side, t)) return towardsLeftClaw(this.side, t) < 0 ? "right" : "left";
        if (this.zone === "left" && rightHit) return "right";
        if (this.zone === "right" && leftHit) return "left";
        return "front";
    }

    private freeTurn(t: Tile, leftHit: boolean, rightHit: boolean): Zone {
        const s = towardsLeftClaw(this.side, t);
        if (this.zone === "front") {
            if (rightHit && s <= 0) return "right";
            return leftHit && s >= 0 ? "left" : "front";
        }
        const other = this.zone === "left" ? "right" : "left";
        const [ownHit, otherHit] = this.zone === "left" ? [leftHit, rightHit] : [rightHit, leftHit];
        if (otherHit && s === 0) return other;
        return !ownHit && Math.abs(s) <= CENTRE_ROWS ? "front" : this.zone;
    }

    /** Skipped specials are used up, except while the claw is clenched: then the same one comes next. */
    private nextSpecial(): Special | null {
        if (this.finalPhase || this.now < this.clawUpAt.left + REGROW_TICKS) return null;
        const specials = this.penultimate ? ENRAGED_SPECIALS : SPECIALS;
        const next = specials[this.special % specials.length];
        if (!this.clenched) this.special = (this.special + 1) % specials.length;
        return next;
    }

    private canCast(): boolean {
        return alive(this.left) && !this.clenched && !this.sinking;
    }

    private headAttack(head: SimNpc, seen: SimPlayer[]): void {
        this.play("head", (this.enraged ? HEAD_ATTACK_ENRAGED : HEAD_ATTACK)[this.zone]);
        if (this.fx.random.nextInt(STYLE_SWAP_ODDS) === 0) this.magic = !this.magic;
        const target = this.fx.random.pick(seen);
        const state = { power: this.power, finalStand: this.finalPhase, sphereReady: this.now >= this.sphereReadyAt };
        const attack = this.headAttacks.next(state, this.fx.random, (a) => a !== "fire-wall" || fireWallFits(this.zone, this.side, target.tile));
        if (attack?.kind === "power") this.powerAttack(attack.attack, target);
        else if (attack?.kind === "siphon") this.hazards.siphon(this.aim);
        else if (attack?.kind === "sphere") this.spheres(seen);
        else if (attack?.kind === "auto") this.auto(head, seen);
    }

    /** Protection prayers are read as the shot leaves; the nearer the target the sooner it lands. */
    private auto(head: SimNpc, seen: SimPlayer[]): void {
        const mouth = mouthTile(this.side, this.zone);
        const protection: Protection = this.magic ? "magic" : "missiles";
        const max = this.scaling.offence(this.finalPhase ? FINAL_MAX_HIT : this.penultimate ? PENULTIMATE_MAX_HIT : MAX_HIT);
        this.fx.sound(this.magic ? MAGIC_SOUND : SHOT_SOUND, mouth, 15, 12);
        for (const target of seen) {
            const ticks = autoTicks(chebyshev(mouth, target.tile));
            this.fx.projectile(mouth, target, this.magic ? MAGIC_PROJ : RANGED_PROJ, ticks, olmShot(this.zone, "player"));
            const landed = this.hits(this.magic ? "magic" : "ranged", target);
            const prayed = target.protects(protection);
            if (!landed && this.magic) {
                this.hazards.after(ticks, () => {
                    this.fx.spot(SPLASH, target);
                    this.fx.sound(SPLASH_SOUND, target.tile, 2);
                });
                continue;
            }
            const rolled = landed ? this.fx.roll(range(0, max)) : 0;
            this.fx.hazard(target, prayed ? Math.floor(rolled / PRAYED_DIVISOR) : rolled, ticks, this.magic ? "Olm's magic" : "Olm's ranged", protection);
        }
    }

    /** A sphere takes down a protection prayer and half the prayer points as it leaves; the wrong prayer on landing costs half the hitpoints. */
    private spheres(seen: SimPlayer[]): void {
        this.sphereReadyAt = this.now + SPHERE_COOLDOWN;
        const mouth = mouthTile(this.side, this.zone);
        this.fx.sound(SHOT_SOUND, mouth, 15, 10);
        for (const target of seen) {
            const sphere = this.fx.random.pick(SPHERES);
            const sapped = target.overhead !== null;
            if (sapped) {
                target.overhead = null;
                target.drain("prayer", Math.floor(target.stats.prayer / 2));
            }
            this.fx.message(sapped ? `${sphere.message} Your prayers have been sapped.` : sphere.message, sphere.colour);
            this.fx.projectile(mouth, target, sphere.spot, SPHERE_TICKS, olmShot(this.zone, "player"));
            this.hazards.after(SPHERE_TICKS, () => {
                this.fx.spot(sphere.impact, target);
                if (!target.protects(sphere.prayer)) this.fx.hazard(target, Math.floor(target.hp / 2), 1, SPHERE_NAMES[sphere.prayer], sphere.prayer);
            });
        }
    }

    private powerAttack(attack: PowerAttack, target: SimPlayer): void {
        switch (attack) {
            case "acid-drip":
                return this.hazards.acidDrip(this.aim, target);
            case "acid-spray":
                return this.hazards.acidSpray(this.aim);
            case "fire-wall":
                return this.hazards.fireWall(this.aim, target);
            case "deep-burn":
                return this.hazards.deepBurn(this.aim, target);
            case "target-crystals":
                return this.hazards.targetCrystals(this.aim, target);
            case "crystal-bombs":
                return this.hazards.crystalBombs(this.aim);
        }
    }

    private castSpecial(special: Special, targets: SimPlayer[]): void {
        this.play("left", (this.gripping ? GRIPPING_CAST : LEFT_CAST)[special]);
        this.fx.sound(CLAW_SOUND, special === "heal" ? HEAL_SOUND_TILE[this.side] : CLAW_SOUND_TILE[this.side]);
        switch (special) {
            case "crystal-burst":
                return this.hazards.crystalBurst();
            case "lightning":
                return this.hazards.lightning(this.enraged);
            case "portals":
                return this.portals(targets);
            case "heal":
                this.healFrom = this.now + 1;
                this.hazards.after(HEAL_TICKS, () => this.fx.sound(CLAW_SOUND, HEAL_SOUND_TILE[this.side]));
        }
    }

    private portals(targets: SimPlayer[]): void {
        const shuffled = this.fx.random.shuffle(targets).slice(0, MAX_PORTAL_TARGETS);
        const pairs: Array<[SimPlayer, SimPlayer | null]> = [];
        if (shuffled.length === 1) pairs.push([shuffled[0], null]);
        else for (let i = 0; i + 1 < shuffled.length; i += 2) pairs.push([shuffled[i], shuffled[i + 1]]);
        for (const [a, b] of pairs) {
            if (!b) {
                this.fx.message("The Great Olm had no one to pair you with! The magical power will enact soon...");
                continue;
            }
            this.fx.message(`The Great Olm has paired you with ${b.name}! The magical power will enact soon...`);
            this.fx.message(`The Great Olm has paired you with ${a.name}! The magical power will enact soon...`);
        }
        this.hazards.portals(pairs, this.enraged);
    }

    /** The penultimate left claw turns hits into healing from the tick after it casts, for sixteen ticks. */
    private get healing(): boolean {
        return this.healFrom >= 0 && this.now >= this.healFrom && this.now < this.healFrom + HEAL_TICKS;
    }

    /** Damage the player's hit actually deals to an Olm part, after the part's hit rules. */
    modifyHit(npc: SimNpc, damage: number, style: CombatStyle): number {
        if (npc === this.left && (this.clenched || this.healing)) return 0;
        const part = PARTS.find((p) => this.npcOf(p) === npc);
        return part === undefined || style === OWN_STYLE[part] ? damage : Math.floor(damage / OFF_STYLE_DIVISOR);
    }

    /** A player's attack on a claw leaves: one that will hurt it draws the head to that side. */
    launched(npc: SimNpc, rolled: number, style: CombatStyle): void {
        if (!this.isOlm(npc) || npc === this.head || !npc.alive || this.sinking || this.modifyHit(npc, rolled, style) <= 0) return;
        if (npc === this.left) this.leftClawHit = true;
        else this.rightClawHit = true;
    }

    /** Applies a player's hit to an Olm part, with the part's hit rules and reactions. */
    hit(npc: SimNpc, rolled: number, style: CombatStyle): number {
        if (!this.isOlm(npc) || !npc.alive || this.sinking || this.rising(npc)) return 0;
        if (npc === this.left && this.healing) {
            npc.heal(rolled);
            return 0;
        }
        const damage = Math.min(npc.hp, this.modifyHit(npc, rolled, style));
        npc.hp -= damage;
        if (npc === this.left && style === "melee" && !this.enraged && alive(this.right)) this.clawDamage += damage;
        return damage;
    }

    /** Melee damage since the claw's last step decides whether it clenches (Mod Ash: a twentieth of its base health). */
    private clenchIfHurt(): void {
        const hurt = this.clawDamage;
        this.clawDamage = 0;
        if (hurt * CLENCH_FRACTION < BASE_HP.left || this.enraged || this.clenched || !alive(this.left) || !alive(this.right)) return;
        this.clenchedUntil = this.now + CLENCH_TICKS;
        this.play("left", LEFT_CLENCH);
        this.fx.message("The Great Olm's left claw clenches to protect itself temporarily.");
        this.hazards.after(CLENCH_TICKS, () => {
            if (this.gripping || !alive(this.left)) return;
            this.clawDamage = 0;
            this.play("left", LEFT_UNCLENCH);
        });
    }

    /** With the right claw down the left one digs in: it opens if it was clenched, and never clenches again this phase. */
    private grip(): boolean {
        const { left, right } = this.clawDownAt;
        if (this.gripping || right < 0 || left >= 0 || this.now < right + CLAW_FALL_TICKS || !alive(this.left)) return false;
        if (this.now < this.clawUpAt.left + REGROW_TICKS) return false;
        this.play("left", this.clenched ? LEFT_GRIP_CLENCHED : LEFT_GRIP, LEFT_GRIP_IDLE);
        this.clenchedUntil = -1;
        this.clawDamage = 0;
        this.gripping = true;
        return true;
    }

    /** Until the final stand the head is topped up to full every ten ticks; like any npc each part regains one per minute. */
    private regenerate(head: SimNpc): void {
        const since = this.now - this.risenAt;
        if (!this.finalPhase && this.standAt < 0 && since >= HEAD_HEAL_FIRST && (since - HEAD_HEAL_FIRST) % HEAD_HEAL_TICKS === 0) head.heal(head.maxHp);
        if (since > 0 && since % REGEN_TICKS === 0) for (const part of PARTS) if (alive(this.npcOf(part))) this.npcOf(part)?.heal(1);
    }

    private tickClaws(): void {
        if (this.finalPhase || this.sinking || this.standAt >= 0) return;
        for (const claw of CLAWS) {
            if (!alive(this.npcOf(claw)) && this.clawDownAt[claw] < 0) this.clawDownAt[claw] = this.now;
        }
        const { left, right } = this.clawDownAt;
        if (left >= 0 && right >= 0) {
            const wait = (this.actionIn - 1 + CLAW_FALL_TICKS) % 2 === 0 ? CLAW_FALL_TICKS : CLAW_FALL_TICKS + 1;
            if (this.penultimate) this.standAt = this.now + wait;
            else this.sink(wait);
            return;
        }
        if (!this.penultimate) return;
        for (const claw of CLAWS) if (this.clawDownAt[claw] >= 0 && this.now >= this.clawDownAt[claw] + REVIVE_TICKS) this.revive(claw);
    }

    /** A penultimate claw left alone for too long comes back at full health. */
    private revive(claw: "left" | "right"): void {
        this.clawDownAt[claw] = -1;
        this.clawUpAt[claw] = this.now;
        if (claw === "left") {
            this.special = 0;
            this.healFrom = -1;
        } else if (this.gripping) {
            this.gripping = false;
            if (alive(this.left)) this.fx.animLoc("left", LEFT_IDLE);
        }
        const npc = new SimNpc(PART_NPCS[claw], this.partTile(claw), this.scaling.hitpoints(BASE_HP[claw]));
        this.setPart(claw, npc);
        this.show(claw, PART_LOCS[claw].spawning, UNDERGROUND[claw]);
        this.hazards.after(RISE_ANIM_DELAY, () => this.npcOf(claw) === npc && this.play(claw, SPAWN[claw]));
        this.hazards.after(RISE_ANIM_DELAY + SPAWN_ANIM_TICKS, () => this.npcOf(claw) === npc && alive(npc) && this.show(claw, PART_LOCS[claw].live));
        this.fx.message(`The Great Olm regains control of its ${claw} claw!`);
    }

    /** The penultimate phase's claws are down: Olm stays on this wall and fights on with its head alone. */
    private finalStand(): void {
        this.phase++;
        this.standAt = -1;
        this.resetClaws();
        this.hazards.startWaves(0, Infinity, this.actionIn === 1);
        this.fx.message("The Great Olm is giving its all. This is its final stand.");
    }

    private sink(wait: number): void {
        this.fallAt = this.now + wait;
        this.riseAt = this.fallAt + FALL_TO_RISE_TICKS;
    }

    private tickSunk(): void {
        if (this.now === this.fallAt) {
            this.risen = false;
            this.play("head", HEAD_SINK, UNDERGROUND.head);
            this.fx.sound(RUMBLE_SOUND, HEAD_SOUND_TILE[this.side]);
            this.hazards.startWaves(WAVES_AFTER_FALL, FALL_TO_RISE_TICKS, this.actionIn % ATTACK_TICKS === 3);
            return;
        }
        if (this.now === this.fallAt + HEAD_FALL_TICKS) {
            this.show("head", PART_LOCS.head.cave);
            this.despawnAll();
        }
        if (this.now < this.riseAt) return;
        this.phase++;
        this.side = this.side === "east" ? "west" : "east";
        this.rise();
    }

    private die(): void {
        this.dead = true;
        this.show("head", PART_LOCS.head.cave);
        this.play("head", HEAD_SINK, UNDERGROUND.head);
        this.fx.sound(RUMBLE_SOUND, HEAD_SOUND_TILE[this.side]);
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

    private turn(to: Zone): void {
        if (to === this.zone) return;
        const from = this.zone;
        this.zone = to;
        this.play("head", turnSeq(from, to, this.enraged));
    }

    /** Plays [seq] once; the part rests in [idle] (or its own resting pose) after it. */
    private play(part: OlmPart, seq: string, idle = this.idleSeq(part)): void {
        this.fx.animLoc(part, seq);
        this.fx.animLoc(part, idle);
    }

    private idleSeq(part: OlmPart): string {
        if (part === "left") return this.gripping ? LEFT_GRIP_IDLE : this.clenched ? LEFT_CLENCHED_IDLE : LEFT_IDLE;
        if (part === "right") return RIGHT_IDLE;
        return (this.enraged ? HEAD_IDLE_ENRAGED : HEAD_IDLE)[this.zone];
    }

    private npcOf(part: OlmPart): SimNpc | null {
        return part === "head" ? this.head : part === "left" ? this.left : this.right;
    }

    private setPart(part: OlmPart, npc: SimNpc): void {
        if (part === "head") this.head = npc;
        else if (part === "left") this.left = npc;
        else this.right = npc;
    }

    private tickVisuals(): void {
        if (!this.risen) return;
        for (const part of CLAWS) {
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
        return {
            columns: Array.from({ length: OLM_ARENA.maxX - OLM_ARENA.minX + 1 }, (_, i) => OLM_ARENA.minX + i),
            contains: isOlmFloor,
            players: () => this.players().filter((p) => isOlmFloor(p.tile) && p.alive),
            spawn: (type, t) => new SimNpc(type, t, 1),
            despawn: () => undefined,
        };
    }
}

const alive = (npc: SimNpc | null): boolean => npc !== null && npc.alive;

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

const PART_NPCS: Record<OlmPart, string> = { head: HEAD, left: LEFT, right: RIGHT };
const BASE_HP: Record<OlmPart, number> = { head: 800, left: 600, right: 600 };
const OWN_STYLE: Record<OlmPart, CombatStyle> = { head: "ranged", left: "melee", right: "magic" };
const POWER_COLOURS: Record<Power, string> = { acid: "00ff00", flame: "ff0000", crystal: "ff00ff" };
const POWERS: Power[] = ["acid", "flame", "crystal"];
const PARTS: OlmPart[] = ["head", "left", "right"];
const CLAWS = ["left", "right"] as const;
const STEPS: Step[] = ["attack", "empty", "attack", "special"];
const SPECIALS: Special[] = ["crystal-burst", "lightning", "portals"];
const ENRAGED_SPECIALS: Special[] = [...SPECIALS, "heal"];

const BASE_PHASES = 4;
const PLAYERS_PER_EXTRA_PHASE = 8;
/** From the parts appearing: their rise animation, the first hit that hurts them and the first action (sooner in the first phase). */
const RISE_ANIM_DELAY = 2;
const SPAWN_ANIM_TICKS = 5;
const REGROW_TICKS = RISE_ANIM_DELAY + SPAWN_ANIM_TICKS;
const UNATTACKABLE_TICKS = 6;
const FIRST_ACTION_TICKS = 7;
const LATER_ACTION_TICKS = 10;
/** The head falls (or makes its final stand) on the first even tick of its clock this long after the last claw. */
const CLAW_FALL_TICKS = 3;
const FALL_TO_RISE_TICKS = 34;
const WAVES_AFTER_FALL = 6;
const ATTACK_TICKS = 4;
const HEAD_FALL_TICKS = 3;
const CENTRE_ROWS = 2;

const MAX_HIT = 27;
const PENULTIMATE_MAX_HIT = 28;
const FINAL_MAX_HIT = 29;
const PRAYED_DIVISOR = 4;
const STYLE_SWAP_ODDS = 5;
const SPHERE_TICKS = 6;
const SPHERE_COOLDOWN = 20;
const HEAL_TICKS = 16;
const MAX_PORTAL_TARGETS = 8;

const OFF_STYLE_DIVISOR = 3;
const HEAD_HEAL_FIRST = 6;
const HEAD_HEAL_TICKS = 10;
const REGEN_TICKS = 100;
const CLENCH_FRACTION = 20;
const CLENCH_TICKS = 44;
const REVIVE_TICKS = 33;

const SPHERES: Array<{ spot: string; impact: string; prayer: Protection; message: string; colour: string }> = [
    { spot: "spotanim.olm_weak_melee_proj", impact: "spotanim.olm_weak_melee_impact", prayer: "melee", message: "The Great Olm fires a sphere of aggression your way.", colour: "ff3045" },
    { spot: "spotanim.olm_weak_range_proj", impact: "spotanim.olm_weak_range_impact", prayer: "missiles", message: "The Great Olm fires a sphere of accuracy and dexterity your way.", colour: "229628" },
    { spot: "spotanim.olm_weak_mage_proj", impact: "spotanim.olm_weak_mage_impact", prayer: "magic", message: "The Great Olm fires a sphere of magical power your way.", colour: "3366ff" },
];

/** What each sphere is called in the post-fight numbers, by the prayer that stops it. */
const SPHERE_NAMES: Record<Protection, string> = { melee: "Red sphere", missiles: "Green sphere", magic: "Purple sphere" };

const MAGIC_SOUND = "synth.dragonslayer_dragonball";
const SHOT_SOUND = "synth.bane_tolna_spit";
const SPLASH_SOUND = "synth.spellfail";
const CLAW_SOUND = "synth.enak_barrier";
const RUMBLE_SOUND = "synth.fi_trollking_roar";
/** Where the game plays Olm's own sounds from on each wall. */
const HEAD_SOUND_TILE: Record<Side, Tile> = { east: { x: 38, z: 44 }, west: { x: 25, z: 44 } };
const CLAW_SOUND_TILE: Record<Side, Tile> = { east: { x: 38, z: 38 }, west: { x: 25, z: 48 } };
const HEAL_SOUND_TILE: Record<Side, Tile> = { east: { x: 38, z: 38 }, west: { x: 20, z: 48 } };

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
const HEAD_SPAWN_ENRAGED = "seq.olm_head_spawn_enraged";
const HEAD_SINK = "seq.olm_head_death_front";
const LEFT_DEATH = "seq.olm_hand_left_death";
const RIGHT_DEATH = "seq.olm_hand_right_death";
const LEFT_CLENCH = "seq.olm_hand_left_stunned";
const LEFT_UNCLENCH = "seq.olm_hand_left_unstunned";

const LEFT_GRIP = "seq.olm_hand_left_gripping_spawn1";
const LEFT_GRIP_CLENCHED = "seq.olm_hand_left_gripping_spawn2";
const LEFT_GRIP_IDLE = "seq.olm_hand_left_gripping_idle";
const UNDERGROUND: Record<OlmPart, string> = { head: "seq.olm_head_initial", left: "seq.olm_hand_left_initial", right: "seq.olm_hand_right_initial" };
const SPAWN: Record<OlmPart, string> = { head: "seq.olm_head_spawn", left: "seq.olm_hand_left_spawn", right: "seq.olm_hand_right_spawn" };
const LEFT_CAST: Record<Special, string> = {
    "crystal-burst": "seq.olm_hand_left_cast_stun",
    lightning: "seq.olm_hand_left_cast_earthshock",
    portals: "seq.olm_hand_left_cast_earthquake",
    heal: "seq.olm_hand_left_cast_heal",
};
const GRIPPING_CAST: Record<Special, string> = {
    "crystal-burst": "seq.olm_hand_left_gripping_attack_stun",
    lightning: "seq.olm_hand_left_gripping_attack_earthshock",
    portals: "seq.olm_hand_left_gripping_attack_earthquake",
    heal: "seq.olm_hand_left_gripping_attack_heal",
};
const MAGIC_PROJ = "spotanim.olm_firebreath_travel";
const RANGED_PROJ = "spotanim.olm_generic_range_proj";
const SPLASH = "spotanim.failedspell_impact";
