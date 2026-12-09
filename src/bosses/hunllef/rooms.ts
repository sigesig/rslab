/** The Gauntlet's boss rooms (plane 1): normal in region 7512, Corrupted in 7768, the arena in the middle of each. */
export const ROOMS = {
    hunllef: { id: 7512, plane: 1, x: 48, y: 48, width: 16, height: 16 },
    hunllefCorrupted: { id: 7768, plane: 1, x: 48, y: 48, width: 16, height: 16 },
    ...templates(),
} as const;

/** Room kinds of the maze, as the server's RoomTemplates lays them out across the region. */
export const TEMPLATE_KINDS = ["middle", "edge", "corner", "start", "boss"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];

/** Scene name of one 16x16 room template (the floor mural on plane 0 shows under the plane 1 glass). */
export function templateRoom(kind: TemplateKind, variant: number, corrupted: boolean): string {
    const single = kind === "start" || kind === "boss";
    return `gauntlet_${kind}${single ? "" : variant}${corrupted ? "_hm" : ""}`;
}

/**
 * The maze's room templates, 2x2 zones each: middle, edge and corner rooms in columns of four variants
 * (zone z 704, 706, 708, 710), the start and boss rooms in the last column (server RoomTemplates).
 */
function templates() {
    const rooms: Record<string, { id: number; plane: number; planes: readonly number[]; x: number; y: number; width: number; height: number }> = {};
    for (const corrupted of [false, true]) {
        const id = corrupted ? 7768 : 7512;
        const add = (kind: TemplateKind, variant: number, x: number, y: number) =>
            (rooms[templateRoom(kind, variant, corrupted)] = { id, plane: 1, planes: [0, 1], x, y, width: 16, height: 16 });
        for (let variant = 0; variant < 4; variant++) {
            add("middle", variant, 0, variant * 16);
            add("edge", variant, 16, variant * 16);
            add("corner", variant, 32, variant * 16);
        }
        add("start", 0, 48, 32);
        add("boss", 0, 48, 48);
    }
    return rooms;
}
