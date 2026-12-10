/** Geographic helpers for the Leeds study area. Coordinates are [longitude, latitude] (WGS84). */
export type LonLat = [number, number];

/** Wider study area used for streets and routing. */
export const STUDY_AREA = { south: 53.77, north: 53.825, west: -1.6, east: -1.505 } as const;
/** City-core area used for 3D buildings and the crowd/traffic grid. */
export const CORE_AREA = { south: 53.773, north: 53.822, west: -1.59, east: -1.515 } as const;
export const ORIGIN: LonLat = [-1.5492, 53.7997];

const M_PER_DEG_LAT = 110_540;
const M_PER_DEG_LON = 111_320 * Math.cos((ORIGIN[1] * Math.PI) / 180);

/** Local planar metres east/north of the origin (accurate to <0.5% across the study area). */
export function toMetres([lon, lat]: LonLat): [number, number] {
  return [(lon - ORIGIN[0]) * M_PER_DEG_LON, (lat - ORIGIN[1]) * M_PER_DEG_LAT];
}

export function fromMetres([x, y]: [number, number]): LonLat {
  return [ORIGIN[0] + x / M_PER_DEG_LON, ORIGIN[1] + y / M_PER_DEG_LAT];
}

export function distanceMetres(a: LonLat, b: LonLat): number {
  const [ax, ay] = toMetres(a);
  const [bx, by] = toMetres(b);
  return Math.hypot(ax - bx, ay - by);
}

/** Distance from point p to segment ab, in metres. */
export function distanceToSegment(p: LonLat, a: LonLat, b: LonLat): number {
  const [px, py] = toMetres(p);
  const [ax, ay] = toMetres(a);
  const [bx, by] = toMetres(b);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function distanceToPolyline(p: LonLat, line: readonly LonLat[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, distanceToSegment(p, line[i - 1], line[i]));
  return best;
}

export function inArea(p: LonLat, area: { south: number; north: number; west: number; east: number }): boolean {
  return p[1] >= area.south && p[1] <= area.north && p[0] >= area.west && p[0] <= area.east;
}
