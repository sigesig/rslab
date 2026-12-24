interface Tile {
    x: number;
    y: number;
}

/**
 * Where a tagged healer's three sparks land: three overlapping 3x4 strips side by side, 5 to 8 tiles in front
 * of it and shifted towards the player; the first strip the player stands in drops its spark on them. Fits all
 * 270 sparks Scim.GG recorded (MIT, zuk-facts-spec.md).
 */
export function sparkTiles(healer: Tile, player: Tile, random: () => number): [Tile, Tile, Tile] {
    const dx = player.x - healer.x;
    const centre = healer.x + (dx <= -3 ? -2 : dx >= 3 ? 2 : 0);
    let aimed = false;
    const spark = (strip: number): Tile => {
        const inside = Math.abs(player.x - strip) <= 1 && player.y >= healer.y + 5 && player.y <= healer.y + 8;
        if (inside && !aimed) {
            aimed = true;
            return { x: player.x, y: player.y };
        }
        return { x: strip - 1 + Math.floor(random() * 3), y: healer.y + 5 + Math.floor(random() * 4) };
    };
    return [spark(centre + 2), spark(centre), spark(centre - 2)];
}
