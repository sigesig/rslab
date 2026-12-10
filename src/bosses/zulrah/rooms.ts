/**
 * Zulrah's shrine. The island sits on the border of map regions 9007 and 9008, so the scene is a
 * stitched window (scripts/reader): region y 128 + 47 is the 64x64 window from halfway up region
 * 9007 to halfway up 9008. Tiles below are in that window (x east, y north).
 */
export const SHRINE_REGION = (35 << 8) | (128 + 47);

export const ROOMS = {
    zulrah: { id: SHRINE_REGION, plane: 0, x: 4, y: 8, width: 52, height: 46, stitched: true },
} as const;
