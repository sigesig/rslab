/** One npc projectile as the server sends it: cycles are 20 ms (30 a tick), heights 128 a tile. */
export interface NpcShot {
    start: number;
    end: number;
    /** Ticks from the attack to the hit; 0 = the same tick. */
    hitTicks: number;
    heights: readonly [number, number];
    /** 1/256ths of a turn. */
    angle: number;
    /** How far out along its path it appears. */
    progress: number;
}
