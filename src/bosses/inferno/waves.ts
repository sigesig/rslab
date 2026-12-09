/**
 * The Inferno's waves (wiki "Wave breakdown"), engine-neutral.
 * Each regular wave is [nibblers, bats, blobs, melee, rangers, magers]; 67 is Jad, 68 three Jads, 69 TzKal-Zuk.
 */
export type WaveCounts = readonly [number, number, number, number, number, number];

export const WAVES: readonly WaveCounts[] = [
  [3, 1, 0, 0, 0, 0], // 1
  [3, 2, 0, 0, 0, 0], // 2
  [6, 0, 0, 0, 0, 0], // 3
  [3, 0, 1, 0, 0, 0], // 4
  [3, 1, 1, 0, 0, 0], // 5
  [3, 2, 1, 0, 0, 0], // 6
  [3, 0, 2, 0, 0, 0], // 7
  [6, 0, 0, 0, 0, 0], // 8
  [3, 0, 0, 1, 0, 0], // 9
  [3, 1, 0, 1, 0, 0], // 10
  [3, 2, 0, 1, 0, 0], // 11
  [3, 0, 1, 1, 0, 0], // 12
  [3, 1, 1, 1, 0, 0], // 13
  [3, 2, 1, 1, 0, 0], // 14
  [3, 0, 2, 1, 0, 0], // 15
  [3, 0, 0, 2, 0, 0], // 16
  [6, 0, 0, 0, 0, 0], // 17
  [3, 0, 0, 0, 1, 0], // 18
  [3, 1, 0, 0, 1, 0], // 19
  [3, 2, 0, 0, 1, 0], // 20
  [3, 0, 1, 0, 1, 0], // 21
  [3, 1, 1, 0, 1, 0], // 22
  [3, 2, 1, 0, 1, 0], // 23
  [3, 0, 2, 0, 1, 0], // 24
  [3, 0, 0, 1, 1, 0], // 25
  [3, 1, 0, 1, 1, 0], // 26
  [3, 2, 0, 1, 1, 0], // 27
  [3, 0, 1, 1, 1, 0], // 28
  [3, 1, 1, 1, 1, 0], // 29
  [3, 2, 1, 1, 1, 0], // 30
  [3, 0, 2, 1, 1, 0], // 31
  [3, 0, 0, 2, 1, 0], // 32
  [3, 0, 0, 0, 2, 0], // 33
  [6, 0, 0, 0, 0, 0], // 34
  [3, 0, 0, 0, 0, 1], // 35
  [3, 1, 0, 0, 0, 1], // 36
  [3, 2, 0, 0, 0, 1], // 37
  [3, 0, 1, 0, 0, 1], // 38
  [3, 1, 1, 0, 0, 1], // 39
  [3, 2, 1, 0, 0, 1], // 40
  [3, 0, 2, 0, 0, 1], // 41
  [3, 0, 0, 1, 0, 1], // 42
  [3, 1, 0, 1, 0, 1], // 43
  [3, 2, 0, 1, 0, 1], // 44
  [3, 0, 1, 1, 0, 1], // 45
  [3, 1, 1, 1, 0, 1], // 46
  [3, 2, 1, 1, 0, 1], // 47
  [3, 0, 2, 1, 0, 1], // 48
  [3, 0, 0, 2, 0, 1], // 49
  [3, 0, 0, 0, 1, 1], // 50
  [3, 1, 0, 0, 1, 1], // 51
  [3, 2, 0, 0, 1, 1], // 52
  [3, 0, 1, 0, 1, 1], // 53
  [3, 1, 1, 0, 1, 1], // 54
  [3, 2, 1, 0, 1, 1], // 55
  [3, 0, 2, 0, 1, 1], // 56
  [3, 0, 0, 1, 1, 1], // 57
  [3, 1, 0, 1, 1, 1], // 58
  [3, 2, 0, 1, 1, 1], // 59
  [3, 0, 1, 1, 1, 1], // 60
  [3, 1, 1, 1, 1, 1], // 61
  [3, 2, 1, 1, 1, 1], // 62
  [3, 0, 2, 1, 1, 1], // 63
  [3, 0, 0, 2, 1, 1], // 64
  [3, 0, 0, 0, 2, 1], // 65
  [3, 0, 0, 0, 0, 2], // 66
];

export const REGULAR_WAVES = WAVES.length;
export const JAD_WAVE = 67;
export const TRIPLE_JAD_WAVE = 68;
export const ZUK_WAVE = 69;

/** Ticks between the last kill of a wave and the next spawn (upstream trainer: 8, plus one for late bloblets). */
export const NEXT_WAVE_TICKS = 9;

/** The nine monster spawn tiles (upstream trainer grid: region-local x - 6, y = 60 - local y). */
export const SPAWN_POINTS: readonly { x: number; y: number }[] = [
  { x: 12, y: 19 },
  { x: 33, y: 19 },
  { x: 14, y: 25 },
  { x: 34, y: 26 },
  { x: 27, y: 31 },
  { x: 16, y: 37 },
  { x: 34, y: 39 },
  { x: 12, y: 42 },
  { x: 26, y: 42 },
];

export const MONSTERS = ["Nibbler", "Bat", "Blob", "Melee", "Ranger", "Mage"] as const;

export function waveName(wave: number): string {
  if (wave === JAD_WAVE) return "JalTok-Jad";
  if (wave === TRIPLE_JAD_WAVE) return "Triple Jad";
  if (wave === ZUK_WAVE) return "TzKal-Zuk";
  const counts = WAVES[wave - 1];
  if (!counts) return "";
  return counts
    .map((n, i) => (n ? `${n}x ${MONSTERS[i]}` : ""))
    .filter(Boolean)
    .join(", ");
}

/** A spawn order as a short link value: indexes into SPAWN_POINTS, e.g. "407128563". */
export function encodeSpawns(spawns: readonly { x: number; y: number }[]): string {
  return spawns.map((s) => SPAWN_POINTS.findIndex((p) => p.x === s.x && p.y === s.y)).filter((i) => i >= 0).join("");
}

export function decodeSpawns(value: string | null): { x: number; y: number }[] | undefined {
  if (!value || !/^[0-8]{9}$/.test(value) || new Set(value).size !== 9) return undefined;
  return [...value].map((c) => ({ ...SPAWN_POINTS[Number(c)] }));
}
