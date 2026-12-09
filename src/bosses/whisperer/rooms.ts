/**
 * The sunken cathedral in the Lassar Undercity (region 10595) and its Shadow Realm copy (region 9571, the
 * same tiles 256 squares west): the sim draws one or the other over the same grid.
 */
export const ROOMS = {
    whisperer: { id: 10595, plane: 0, x: 12, y: 10, width: 40, height: 44 },
    whispererShadow: { id: 9571, plane: 0, x: 12, y: 10, width: 40, height: 44 },
} as const;
