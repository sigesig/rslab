import { Viewport } from "osrs-sdk";
import type { Mob, Player, Region, Unit } from "osrs-sdk";

/**
 * Each fight starts with the player and the camera turned towards the boss (the biggest mob there), as a
 * player walking in would be, not with the engine's fixed facing. Tried on every tick of the countdown
 * until the boss exists; once the player has moved or attacked it leaves the camera alone.
 */

/** Ticks after a reset that a fight may still spawn its boss in. */
const SPAWN_TICKS = 8;

type Turnable = { restingAngle: number; nextAngle: number; _angle: number; rotationFromAngle: number };
type Yawed = { delegate: { yaw?: { rotation: { y: number } } } };

const centre = (unit: Unit) => ({ x: unit.location.x + unit.size / 2, y: unit.location.y - unit.size / 2 });

function bossOf(region: Region): Mob | undefined {
    const mobs = [...region.mobs, ...region.newMobs].filter((mob) => !mob.isDying() && mob.currentStats.hitpoint > 0);
    return mobs.sort((a, b) => b.size - a.size)[0];
}

/** Turns [player] and the camera behind them to look at [boss]. */
export function faceUnit(player: Player, boss: Unit) {
    const from = centre(player);
    const to = centre(boss);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 0 && dy === 0) return;
    const angle = -Math.atan2(dy, dx);
    const turn = player as unknown as Turnable;
    turn.restingAngle = turn.nextAngle = turn._angle = turn.rotationFromAngle = angle;
    const yaw = (Viewport.viewport as unknown as Yawed | undefined)?.delegate?.yaw;
    if (yaw) yaw.rotation.y = Math.atan2(dx, -dy);
}

export function installFaceBoss(region: Region) {
    let ticks = 0;
    let start: { x: number; y: number } | null = null;
    const initialise = region.initialiseRegion.bind(region);
    region.initialiseRegion = () => {
        ticks = 0;
        start = null;
        return initialise();
    };
    const postTick = region.postTick.bind(region);
    region.postTick = () => {
        postTick();
        if (ticks > SPAWN_TICKS) return;
        ticks++;
        const player = region.players[0];
        if (!player) return;
        start ??= { ...player.location };
        const boss = bossOf(region);
        if (player.aggro || player.location.x !== start.x || player.location.y !== start.y) ticks = SPAWN_TICKS + 1;
        else if (boss) {
            faceUnit(player, boss);
            ticks = SPAWN_TICKS + 1;
        }
    };
}
