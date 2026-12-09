import { CombatStyle, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile, sameTile, tile } from "../../core/tile.js";

/** Infobox (Tormented Demon): 600 hitpoints, size 3, attacks every 6 ticks, autos up to 31. */
export const HITPOINTS = 600;
export const SIZE = 3;
export const ATTACK_SPEED = 6;
export const AUTO_MAX = 31;
/** Fire bombs: "40+ damage", the infobox's special max is 45. */
export const BOMB_DAMAGE = { min: 40, max: 45 } as const;
/** "Roughly every 60 ticks (36s; 10 attacks)". */
export const ATTACKS_PER_BOMB = 10;
/** Every 150 damage since its last swap it protects from the style that last hurt it and holds its attacks 6 ticks. */
export const PRAYER_SWAP_DAMAGE = 150;
export const PRAYER_SWAP_PAUSE = 6;
/** Flames go out (100% accuracy) about 30 ticks into the fight and again 30 ticks after each fire bomb. */
export const DEFENCELESS_AFTER = 30;
/** The fire shield takes 20% off anything that isn't demonbane or abyssal. */
export const SHIELD_REDUCTION = 0.2;
/** Bound for 2 ticks, then 2 more ticks to step off before the bombs burst (wiki; the server's capture agrees). */
export const BIND_TICKS = 2;
export const BOMB_LANDS = 4;
/** A third demon throws one bomb at you instead of attacking; it bursts 3 ticks later (the wiki's triple-demon clip). */
export const SINGLE_BOMB_LANDS = 3;
/** Two demons never attack on the same tick: the second starts half a cycle behind. */
export const STAGGER = 3;
/** How far magic and ranged attacks reach. */
export const RANGED_REACH = 7;

/**
 * The east triple-demon room of the Ancient Guthixian Temple (region 16196, local tiles): three demons stand at the
 * wiki's spawn points (4088,4379), (4083,4373), (4088,4367); the player comes in from the corridor to the west.
 */
export const SPAWNS: readonly Tile[] = [tile(56, 27), tile(51, 21), tile(56, 15)];
export const PLAYER_START = tile(48, 22);

export type DemonRole = "lead" | "partner" | "bomber";

export interface Swing {
    style: CombatStyle;
    /** The weapon's attack speed in ticks (X in the wiki's X² − 16). */
    speed: number;
    /** Crush melee, a heavy ranged weapon (crossbows, ballistae) or a spell: the kinds an unshielded demon takes extra from. */
    heavy: boolean;
    /** Demonbane or abyssal: the shield doesn't take 20% off it. */
    bane: boolean;
}

export interface SwingResult {
    damage: number;
    /** The attack speed this attack sets, when the shield was down (4 ticks, one less per extra demon). */
    speed: number | null;
    /** The shield went down because of this attack, or came back up. */
    shield: "dropped" | "restored" | null;
}

export type Attack =
    | { kind: "melee" | "magic" | "ranged"; demon: Demon }
    | { kind: "bomb"; demon: Demon; tiles: Tile[] }
    | { kind: "single-bomb"; demon: Demon; tiles: Tile[] };

export class Demon {
    readonly npc: SimNpc;
    style: CombatStyle;
    prayer: CombatStyle;
    engaged = false;
    engagedAt = 0;
    /** Order it joined the fight; decides its role when several fight you at once. */
    joined = 0;
    nextAttack = 0;
    attacks = 0;
    damageSinceSwap = 0;
    lastHurtBy: CombatStyle | null = null;
    shieldUp = true;
    /** Its first attack taken drops the shield; only the first. */
    firstTaken = false;
    defenceless = false;
    flamesOutAt = 0;
    /** A fire bomb went off since its flames last went out: the next hit relights them. */
    bombedSinceFlamesOut = false;
    /** Ticks its melee attack has been due without it reaching you. */
    stuck = 0;

    constructor(
        readonly index: number,
        at: Tile,
        style: CombatStyle,
        prayer: CombatStyle,
    ) {
        this.npc = new SimNpc("npc.tormented_demon_1", at, HITPOINTS);
        this.style = style;
        this.prayer = prayer;
    }

    get alive() {
        return this.npc.alive;
    }
}

export interface DemonWorld {
    /** Whether [demon] can hit you with melee right now (beside it, or under it). */
    inMeleeReach(demon: Demon): boolean;
    /** Whether [demon] can't get to you: due to swing but blocked where it stands. */
    blocked(demon: Demon): boolean;
    walkable(t: Tile): boolean;
}

const OTHER_STYLES: Record<CombatStyle, CombatStyle[]> = {
    melee: ["magic", "ranged"],
    magic: ["melee", "ranged"],
    ranged: ["melee", "magic"],
};
const STYLES: CombatStyle[] = ["melee", "magic", "ranged"];

/**
 * One to three Tormented Demons against one player (Tormented Demon/Strategies): style held between fire bombs,
 * a protection prayer that follows the damage, the fire shield and its punish window, flames going out for
 * guaranteed hits, and the bound fire bomb every 10 attacks. Engine-neutral: the region runs the [Attack]s.
 */
export class TormentedFight {
    readonly demons: Demon[];
    ticks = 0;
    private joins = 0;
    /** Bomb tiles waiting to burst, with the tick they do. */
    readonly bombs: { tiles: Tile[]; at: number }[] = [];
    /** Ticks left of the bind and of walking only (run is off until the bombs burst). */
    boundFor = 0;
    walkOnlyFor = 0;
    /** Practice score: autos that met the right protection prayer, of all autos that reached you. */
    prayed = 0;
    autos = 0;
    damageTaken = 0;
    bombHits = 0;

    constructor(
        readonly fx: Fx,
        readonly player: SimPlayer,
        readonly world: DemonWorld,
        count: number,
    ) {
        this.demons = SPAWNS.slice(0, Math.max(1, Math.min(3, count))).map((at, i) => this.spawn(i, at));
    }

    spawn(index: number, at: Tile = SPAWNS[index]): Demon {
        const rng = this.fx.random;
        return new Demon(index, at, rng.pick(STYLES), rng.pick(STYLES));
    }

    /** Puts a fresh demon in [index]'s place (respawn). */
    respawn(index: number): Demon {
        const demon = this.spawn(index);
        this.demons[index] = demon;
        return demon;
    }

    get engaged(): Demon[] {
        return this.demons.filter((d) => d.alive && d.engaged).sort((a, b) => a.joined - b.joined);
    }

    roleOf(demon: Demon): DemonRole {
        const order = this.engaged.indexOf(demon);
        return order <= 0 ? "lead" : order === 1 ? "partner" : "bomber";
    }

    /** The player's first attack on [demon] brings it into the fight. */
    engage(demon: Demon) {
        if (demon.engaged || !demon.alive) return;
        demon.engaged = true;
        demon.engagedAt = this.ticks;
        demon.joined = ++this.joins;
        demon.flamesOutAt = this.ticks + DEFENCELESS_AFTER;
        const others = this.engaged.filter((d) => d !== demon);
        demon.nextAttack = this.ticks + 1;
        if (others.length === 1) {
            let next = others[0].nextAttack + STAGGER;
            while (next - ATTACK_SPEED > this.ticks) next -= ATTACK_SPEED;
            demon.nextAttack = Math.max(this.ticks + 1, next);
        }
        if (others.length === 1) {
            const partner = others[0];
            if (partner.style === "melee") demon.style = this.fx.random.pick(OTHER_STYLES.melee);
            else demon.style = "melee";
        }
    }

    /**
     * Resolves one of the player's attacks on [demon] when it's thrown: the shield's 20% and its punish bonus
     * (X² − 16 for heavy attacks, a third of that into its prayer), prayer blocking everything else of its style.
     */
    swing(demon: Demon, rolled: number, swing: Swing): SwingResult {
        this.engage(demon);
        let shield: SwingResult["shield"] = null;
        let speed: number | null = null;
        let bonus = 0;
        if (!demon.shieldUp && swing.heavy) {
            bonus = Math.max(0, swing.speed * swing.speed - 16);
            const punish = Math.max(1, 4 - (this.engaged.length - 1));
            if (punish < swing.speed) speed = punish;
        }
        const onPrayer = demon.prayer === swing.style;
        let damage = onPrayer ? Math.floor(bonus / 3) : (demon.shieldUp && !swing.bane ? Math.floor(rolled * (1 - SHIELD_REDUCTION)) : rolled) + bonus;
        damage = Math.max(0, Math.min(damage, demon.npc.hp));
        if (demon.shieldUp && !demon.firstTaken) {
            demon.shieldUp = false;
            shield = "dropped";
        } else if (!demon.shieldUp) {
            demon.shieldUp = true;
            shield = "restored";
        }
        demon.firstTaken = true;
        if (demon.defenceless && demon.bombedSinceFlamesOut) {
            demon.defenceless = false;
            demon.bombedSinceFlamesOut = false;
        }
        return { damage, speed, shield };
    }

    /** Takes [damage] off [demon] when the hit lands; past 150 since its last swap it changes prayer and pauses. */
    land(demon: Demon, damage: number, style: CombatStyle): number {
        const dealt = Math.max(0, Math.min(damage, demon.npc.hp));
        demon.npc.hp -= dealt;
        if (dealt <= 0) return 0;
        demon.lastHurtBy = style;
        demon.damageSinceSwap += dealt;
        if (demon.damageSinceSwap >= PRAYER_SWAP_DAMAGE && demon.npc.alive) {
            demon.damageSinceSwap = 0;
            demon.prayer = style;
            demon.nextAttack = Math.max(demon.nextAttack, this.ticks + PRAYER_SWAP_PAUSE);
            this.fx.message(`The demon shifts its prayer to protect from ${style === "ranged" ? "missiles" : style}.`, "ff981f");
        }
        return dealt;
    }

    /** One tick: flames, the bombs in the air, the bind, and which demons attack now. */
    tick(): Attack[] {
        this.ticks++;
        if (this.boundFor > 0) this.boundFor--;
        if (this.walkOnlyFor > 0) this.walkOnlyFor--;
        for (let i = this.bombs.length - 1; i >= 0; i--) {
            if (this.bombs[i].at > this.ticks) continue;
            const { tiles } = this.bombs.splice(i, 1)[0];
            for (const t of tiles) {
                this.fx.spot("spotanim.luc2_undead_demon_fireball_large_impact", t);
                if (sameTile(t, this.player.tile) && this.player.alive) {
                    const damage = this.fx.roll(BOMB_DAMAGE);
                    this.bombHits++;
                    this.damageTaken += damage;
                    this.fx.hazard(this.player, damage, 0, "Bombs");
                }
            }
        }
        const attacks: Attack[] = [];
        for (const demon of this.engaged) {
            if (!demon.defenceless && this.ticks >= demon.flamesOutAt) demon.defenceless = true;
            if (this.ticks < demon.nextAttack) continue;
            const attack = this.attackOf(demon);
            if (attack) attacks.push(attack);
        }
        return attacks;
    }

    /** A melee demon still walking in waits a whole cycle when it has a partner, so the two never fall onto one tick. */
    private attackOf(demon: Demon): Attack | null {
        const role = this.roleOf(demon);
        if (role === "bomber") {
            demon.nextAttack = this.ticks + ATTACK_SPEED;
            return this.throwBombs(demon, [this.player.tile], SINGLE_BOMB_LANDS, "single-bomb");
        }
        if (demon.attacks >= ATTACKS_PER_BOMB) return this.bomb(demon);
        if (demon.style === "melee" && !this.world.inMeleeReach(demon)) {
            if (!this.world.blocked(demon)) {
                if (this.engaged.filter((d) => this.roleOf(d) !== "bomber").length === 2) demon.nextAttack += ATTACK_SPEED;
                return null;
            }
            if (++demon.stuck < 2) return null;
            demon.style = this.fx.random.pick(OTHER_STYLES.melee);
        }
        demon.stuck = 0;
        demon.attacks++;
        demon.nextAttack = this.ticks + ATTACK_SPEED;
        this.fx.anim(demon.npc, seqFor(demon.style));
        return { kind: demon.style, demon };
    }

    /** One bind per cycle however many demons fight you: the others start their 10 attacks over with it. */
    private bomb(demon: Demon): Attack {
        for (const other of this.engaged) other.attacks = 0;
        demon.nextAttack = this.ticks + ATTACK_SPEED;
        const here = this.player.tile;
        const around: Tile[] = [];
        for (let dx = -1; dx <= 1; dx++)
            for (let dz = -1; dz <= 1; dz++) {
                const t = tile(here.x + dx, here.z + dz);
                if ((dx !== 0 || dz !== 0) && this.world.walkable(t)) around.push(t);
            }
        const tiles = around.length > 0 ? [here, this.fx.random.pick(around)] : [here];
        this.boundFor = Math.max(this.boundFor, BIND_TICKS);
        this.walkOnlyFor = Math.max(this.walkOnlyFor, BOMB_LANDS);
        this.player.frozenTicks = Math.max(this.player.frozenTicks, BIND_TICKS);
        const attack = this.throwBombs(demon, tiles, BOMB_LANDS, "bomb");
        this.afterBomb(demon);
        return attack;
    }

    private throwBombs(demon: Demon, tiles: Tile[], lands: number, kind: "bomb" | "single-bomb"): Attack {
        this.fx.anim(demon.npc, "seq.luc2_undead_demon_explosion_fire");
        this.bombs.push({ tiles, at: this.ticks + lands });
        return { kind, demon, tiles };
    }

    /** It always changes style after a bomb; two demons swap so one still uses melee. */
    private afterBomb(demon: Demon) {
        demon.shieldUp = false;
        demon.bombedSinceFlamesOut = demon.defenceless;
        demon.flamesOutAt = this.ticks + DEFENCELESS_AFTER;
        const engaged = this.engaged.filter((d) => this.roleOf(d) !== "bomber");
        if (engaged.length === 2) {
            const other = engaged.find((d) => d !== demon)!;
            if (demon.style === "melee") {
                demon.style = this.fx.random.pick(OTHER_STYLES.melee);
                other.style = "melee";
            } else {
                demon.style = "melee";
                if (other.style === "melee") other.style = this.fx.random.pick(OTHER_STYLES.melee);
            }
            return;
        }
        demon.style = this.fx.random.pick(OTHER_STYLES[demon.style]);
    }

    /** Called with the outcome of an auto: whether your protection prayer met it. */
    autoLanded(prayed: boolean, damage: number) {
        this.autos++;
        if (prayed) this.prayed++;
        this.damageTaken += damage;
    }
}

export function seqFor(style: CombatStyle): string {
    return style === "melee" ? "seq.luc2_undead_demon_melee" : style === "magic" ? "seq.luc2_undead_demon_firey_balls" : "seq.luc2_undead_demon_spare_ribs";
}

export const PROTECTION_OF: Record<CombatStyle, "melee" | "missiles" | "magic"> = { melee: "melee", ranged: "missiles", magic: "magic" };
