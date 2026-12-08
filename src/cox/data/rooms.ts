/**
 * Where each room's floor sits in the cache: region id, plane, and the tile rectangle in
 * region-local cache coordinates (y north). Rooms come from layout 0 of the raid's static
 * template area (CoxRoomsTable in content/raids/cox). [swim] names the water locs swimming npcs
 * cross.
 */
export const ROOMS = {
    olm: { id: 12889, plane: 0, x: 0, y: 0, width: 64, height: 64 },
    tekton: { id: 13138, plane: 1, x: 0, y: 32, width: 32, height: 32 },
    vasa: { id: 13138, plane: 0, x: 0, y: 32, width: 32, height: 32 },
    vespula: { id: 13138, plane: 2, x: 0, y: 32, width: 32, height: 32 },
    vanguards: { id: 13139, plane: 0, x: 0, y: 0, width: 32, height: 32 },
    guardians: { id: 13138, plane: 2, x: 0, y: 0, width: 32, height: 32 },
    mystics: { id: 13138, plane: 1, x: 0, y: 0, width: 32, height: 32 },
    shamans: { id: 13138, plane: 0, x: 0, y: 0, width: 32, height: 32 },
    iceDemon: { id: 13139, plane: 0, x: 0, y: 32, width: 32, height: 32 },
    tightrope: { id: 13139, plane: 1, x: 0, y: 32, width: 32, height: 32 },
    crabs: { id: 13139, plane: 2, x: 0, y: 32, width: 32, height: 32 },
    thieving: { id: 13140, plane: 0, x: 0, y: 0, width: 32, height: 32 },
    muttadiles: {
        id: 13139,
        plane: 1,
        x: 0,
        y: 0,
        width: 32,
        height: 32,
        swim: [
            "loc.raids_floor_swamp_plane",
            "loc.raids_floor_swamp_edge_1",
            "loc.raids_floor_swamp_edge_2",
            "loc.raids_floor_swamp_edge_corner_1",
            "loc.raids_floor_swamp_edge_corner_2",
            "loc.raids_floor_swamp_edge_corner_3",
            "loc.raids_floor_swamp_edge_corner_4",
        ],
    },
    /** ToA rooms: the challenge area's map region (ToaRoomsTable), framed with the entrance. */
    akkha: { id: 14676, plane: 1, planes: [0, 1], x: 18, y: 16, width: 40, height: 32 },
    het: { id: 14674, plane: 0, x: 10, y: 16, width: 46, height: 32 },
    scabaras: { id: 14162, plane: 0, x: 4, y: 14, width: 58, height: 36 },
    kephri: { id: 14164, plane: 0, x: 4, y: 16, width: 50, height: 34 },
    apmeken: { id: 15186, plane: 0, x: 10, y: 14, width: 40, height: 36 },
    baba: { id: 15188, plane: 0, x: 10, y: 14, width: 44, height: 36 },
    crondis: { id: 15698, plane: 0, x: 14, y: 0, width: 38, height: 64 },
    zebak: { id: 15700, plane: 0, x: 2, y: 12, width: 60, height: 42 },
    wardens: { id: 15184, plane: 1, planes: [0, 1], x: 10, y: 12, width: 44, height: 50 },
    wardensFinal: { id: 15696, plane: 1, planes: [0, 1], x: 12, y: 0, width: 40, height: 52 },
} as const;

export type RoomName = keyof typeof ROOMS;
