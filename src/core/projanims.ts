/**
 * Projectile flight types (projanims) the server sends with a player's attacks, copied from the OpenRune
 * server's projanim table (cache units: 128 a tile, 30 client cycles a tick). start/end are heights above the
 * floor, delay the client cycles before it shows, angle the launch slope in 1/256ths of a turn, progress how
 * far along its path it starts; it lands delay + length + step * distance cycles after the attack.
 */
export interface Projanim {
    readonly start: number;
    readonly end: number;
    readonly delay: number;
    readonly angle: number;
    readonly progress: number;
    readonly length: number;
    readonly step: number;
}

const projanim = (start: number, end: number, delay: number, angle: number, length: number, progress: number, step: number): Projanim => ({
    start,
    end,
    delay,
    angle,
    progress,
    length,
    step,
});

export const PROJANIMS = {
    arrow: projanim(163, 146, 41, 15, 5, 11, 5),
    bolt: projanim(155, 146, 41, 5, 5, 11, 5),
    chinchompa: projanim(163, 146, 21, 15, 11, 11, 5),
    thrown: projanim(163, 146, 32, 15, 0, 11, 5),
    doublearrow_one: projanim(163, 146, 41, 5, 5, 11, 5),
    doublearrow_two: projanim(163, 146, 41, 25, 14, 11, 10),
    magic_spell: projanim(172, 124, 51, 16, -5, 64, 10),
    iban_blast: projanim(144, 124, 60, 16, -14, 64, 10),
    crumble_undead: projanim(124, 124, 46, 16, 0, 64, 5),
    tumekens_shadow: projanim(250, 124, 56, 32, 16, 40, 10),
    powered_staff: projanim(92, 60, 51, 16, -5, 64, 10),
    warped_sceptre: projanim(172, 124, 0, 16, 20, 64, 0),
    eye_of_ayak: projanim(172, 124, 51, 16, -5, 64, 5),
} as const satisfies Record<string, Projanim>;

/** The client cycle [type] lands on, [distance] tiles away. */
export function projanimEnd(type: Projanim, distance: number): number {
    return type.delay + type.length + type.step * distance;
}
