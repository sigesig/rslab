import type { Location, Region } from "osrs-sdk";
import type { Gameval } from "../generated/gamevals";
import { UseMob } from "../cox/sdk/UseMob";

export interface PropSpec {
    name: string;
    /** The npc whose model it shows. */
    npc: Gameval;
    /** The npc asset's extra sequences, in manifest order (pose index = 2 + position). */
    seqs: readonly Gameval[];
    size: number;
    /** The sequence it stands in, when not the npc's own stand. */
    idle?: Gameval;
    /** Takes space (blocks the player) instead of being walked through. */
    solid?: boolean;
}

/**
 * Scenery that moves and animates but can't be clicked: an axe on its tendril, a head in the
 * ground. Plays its npc's sequences by gameval name and glides a whole run in one tick.
 */
export class PropMob extends UseMob {
    /** Out of sight for now, without leaving the room. */
    hidden = false;

    constructor(
        region: Region,
        location: Location,
        private readonly prop: PropSpec,
    ) {
        super(region, location, {
            name: prop.name,
            size: prop.size,
            option: () => null,
            use: () => {},
            model: () => prop.npc,
            pose: () => (prop.idle ? 2 + prop.seqs.indexOf(prop.idle) : 0),
            noOutline: true,
            passable: !prop.solid,
        });
    }

    override visible() {
        return !this.hidden && super.visible();
    }

    play(seq: string) {
        const index = this.prop.seqs.indexOf(seq as Gameval);
        if (index >= 0) void this.playAnimation(2 + index);
    }

    /** Moves to [at] this tick, drawn as one smooth slide however far it is. */
    glide(at: Location) {
        const tiles = Math.max(Math.abs(at.x - this.location.x), Math.abs(at.y - this.location.y));
        this.location = { ...at };
        this.visualPath.push({ ...at, run: tiles > 1 });
        (this as unknown as { visualMovementActive: boolean }).visualMovementActive = true;
    }
}
