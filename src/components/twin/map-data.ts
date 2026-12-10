import type { LonLat } from "../../leeds/geo";
import { LEEDS_LIVERPOOL_CANAL, RIVER_AIRE } from "../../leeds/places";
import type { NetworkView } from "../../mobility/types";

/** A building footprint: polygon, height in metres, optional name (landmarks). `k` marks landmarks in procedural data. */
export interface Building { p: LonLat[]; h: number; n?: string; k?: string }
export interface CityContext { waterways: { p: LonLat[]; k: string }[]; water: LonLat[][]; parks: LonLat[][] }
export type HeatMode = "people" | "vehicles" | "off";
export interface MapLayers { heat: HeatMode; traffic: boolean; flood: boolean; buildings: boolean; labels: boolean }

// Local metric frame around Leeds city centre.
const LON0 = -1.5475;
const LAT0 = 53.7975;
const KX = 111_320 * Math.cos((LAT0 * Math.PI) / 180);
const KY = 110_540;
const toXY = ([lon, lat]: LonLat): [number, number] => [(lon - LON0) * KX, (lat - LAT0) * KY];
const toLonLat = (x: number, y: number): LonLat => [LON0 + x / KX, LAT0 + y / KY];

/**
 * Approximate positions and heights of well-known Leeds buildings, so the skyline is recognisable
 * before OpenStreetMap footprints are converted. Footprints are simplified boxes, not surveyed outlines.
 */
const LANDMARKS: { n: string; at: LonLat; h: number; w: number; d: number; rot?: number; ring?: number }[] = [
  { n: "Bridgewater Place", at: [-1.5489, 53.7924], h: 112, w: 30, d: 44, rot: 20 },
  { n: "Altus House", at: [-1.5433, 53.8047], h: 116, w: 26, d: 30, rot: 8 },
  { n: "Sky Plaza", at: [-1.5468, 53.8053], h: 106, w: 22, d: 26, rot: 8 },
  { n: "Broadcasting Tower", at: [-1.5536, 53.8044], h: 69, w: 18, d: 24, rot: -15 },
  { n: "Leeds Town Hall", at: [-1.5497, 53.8000], h: 68, w: 14, d: 14 },
  { n: "Leeds Town Hall", at: [-1.5497, 53.8000], h: 24, w: 62, d: 78 },
  { n: "Leeds Civic Hall", at: [-1.5488, 53.8022], h: 38, w: 70, d: 46 },
  { n: "Parkinson Building", at: [-1.5528, 53.8079], h: 57, w: 14, d: 14 },
  { n: "Parkinson Building", at: [-1.5528, 53.8075], h: 22, w: 90, d: 40 },
  { n: "Candle House", at: [-1.5466, 53.7937], h: 60, w: 24, d: 24, ring: 12 },
  { n: "City House", at: [-1.5476, 53.7962], h: 52, w: 60, d: 18, rot: 12 },
  { n: "West Point", at: [-1.5566, 53.7964], h: 58, w: 30, d: 40, rot: 10 },
  { n: "Platform", at: [-1.5442, 53.7956], h: 58, w: 40, d: 28 },
  { n: "Leeds Minster", at: [-1.5374, 53.7955], h: 42, w: 14, d: 14 },
  { n: "Leeds Minster", at: [-1.5381, 53.7955], h: 20, w: 56, d: 26 },
  { n: "Corn Exchange", at: [-1.5410, 53.7962], h: 26, w: 40, d: 40, ring: 16 },
  { n: "Royal Armouries", at: [-1.5323, 53.7917], h: 32, w: 90, d: 40, rot: -30 },
  { n: "First Direct Arena", at: [-1.5431, 53.8031], h: 34, w: 96, d: 96, ring: 18 },
  { n: "Trinity Leeds", at: [-1.5452, 53.7966], h: 26, w: 120, d: 80 },
  { n: "Kirkgate Market", at: [-1.5394, 53.7976], h: 17, w: 110, d: 80 },
  { n: "Leeds General Infirmary", at: [-1.5524, 53.8017], h: 36, w: 120, d: 60, rot: -10 },
  { n: "Leeds General Infirmary", at: [-1.5545, 53.8007], h: 28, w: 70, d: 50 },
  { n: "St James's University Hospital", at: [-1.5205, 53.8078], h: 32, w: 140, d: 70, rot: 15 },
  { n: "St James's University Hospital", at: [-1.5225, 53.8095], h: 24, w: 80, d: 60, rot: 15 },
  { n: "Merrion Centre", at: [-1.5445, 53.8012], h: 22, w: 140, d: 70 },
  { n: "Leeds Beckett University", at: [-1.5506, 53.8036], h: 34, w: 80, d: 36, rot: -15 },
  { n: "University of Leeds", at: [-1.5560, 53.8070], h: 26, w: 150, d: 90 },
  { n: "Victoria Gate", at: [-1.5383, 53.7991], h: 30, w: 70, d: 60 },
  { n: "Granary Wharf", at: [-1.5502, 53.7937], h: 40, w: 50, d: 30, rot: 25 },
];

/** Football and cricket grounds as four stands around a pitch. */
const STADIUMS: { n: string; at: LonLat; w: number; d: number; h: number; rot: number }[] = [
  { n: "Elland Road", at: [-1.5722, 53.7778], w: 150, d: 190, h: 28, rot: -14 },
  { n: "Headingley Stadium", at: [-1.5822, 53.8176], w: 150, d: 160, h: 20, rot: 10 },
];

function box(cx: number, cy: number, w: number, d: number, rotDeg: number): LonLat[] {
  const a = (rotDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) => toLonLat(cx + u * w * c - v * d * s, cy + u * w * s + v * d * c));
}

function ring(cx: number, cy: number, r: number, sides: number): LonLat[] {
  return Array.from({ length: sides }, (_, i) => toLonLat(cx + r * Math.cos((i / sides) * Math.PI * 2), cy + r * Math.sin((i / sides) * Math.PI * 2)));
}

type Seg = { ax: number; ay: number; bx: number; by: number; half: number };

function nearest(segs: Seg[], x: number, y: number): { dist: number; angle: number; half: number } {
  let best = Infinity;
  let angle = 0;
  let half = 0;
  for (const s of segs) {
    const dx = s.bx - s.ax;
    const dy = s.by - s.ay;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / len2));
    const d = Math.hypot(x - (s.ax + t * dx), y - (s.ay + t * dy)) - s.half;
    if (d < best) { best = d; angle = Math.atan2(dy, dx); half = s.half; }
  }
  return { dist: best, angle: (angle * 180) / Math.PI, half };
}

/**
 * Procedural massing used only until OpenStreetMap footprints are converted: a dense, street-aligned core
 * with Leeds landmarks at their approximate positions, and lower housing along the radial roads.
 */
export function schematicBuildings(network: NetworkView): Building[] {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out: Building[] = [];
  const ROAD_HALF = [14, 12, 10, 9, 8, 6, 5];

  const segs: Seg[] = [];
  for (const e of network.edges) {
    for (let i = 1; i < e.path.length; i++) {
      const [ax, ay] = toXY(e.path[i - 1]);
      const [bx, by] = toXY(e.path[i]);
      segs.push({ ax, ay, bx, by, half: ROAD_HALF[e.cls] ?? 5 });
    }
  }
  const water: Seg[] = [];
  for (const [line, half] of [[RIVER_AIRE, 30], [LEEDS_LIVERPOOL_CANAL, 14]] as const) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = toXY(line[i - 1]);
      const [bx, by] = toXY(line[i]);
      water.push({ ax, ay, bx, by, half });
    }
  }

  // Landmarks and stadiums first; their footprints are kept clear of filler blocks.
  const reserved: { x: number; y: number; r: number }[] = [];
  for (const l of LANDMARKS) {
    const [x, y] = toXY(l.at);
    out.push({ p: l.ring ? ring(x, y, l.w / 2, l.ring) : box(x, y, l.w, l.d, l.rot ?? 0), h: l.h, n: l.n, k: "landmark" });
    reserved.push({ x, y, r: Math.max(l.w, l.d) * 0.62 + 8 });
  }
  for (const s of STADIUMS) {
    const [x, y] = toXY(s.at);
    const a = (s.rot * Math.PI) / 180;
    const along = (u: number, v: number): [number, number] => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
    const t = 26;
    for (const [u, v, w, d] of [[0, s.d / 2 - t / 2, s.w, t], [0, -s.d / 2 + t / 2, s.w, t], [s.w / 2 - t / 2, 0, t, s.d - 2 * t], [-s.w / 2 + t / 2, 0, t, s.d - 2 * t]]) {
      const [cx, cy] = along(u, v);
      out.push({ p: box(cx, cy, w, d, s.rot), h: s.h, n: s.n, k: "landmark" });
    }
    out.push({ p: box(x, y, s.w - 2 * t, s.d - 2 * t, s.rot), h: 0.6, n: `${s.n} pitch`, k: "pitch" });
    reserved.push({ x, y, r: Math.max(s.w, s.d) * 0.6 + 12 });
  }
  const isReserved = (x: number, y: number, r: number) => reserved.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + r);

  // Dense city core: street-aligned blocks on a jittered grid inside an ellipse around the centre.
  const RX = 1750;
  const RY = 1250;
  const STEP = 40;
  for (let gy = -RY; gy <= RY; gy += STEP) {
    for (let gx = -RX; gx <= RX; gx += STEP) {
      const x = gx + (rnd() - 0.5) * 12;
      const y = gy + (rnd() - 0.5) * 12;
      const e = (x / RX) ** 2 + (y / RY) ** 2;
      if (e > 1 || rnd() < e * 0.55) continue;
      const w = 16 + rnd() * 16;
      const d = 14 + rnd() * 16;
      const size = Math.max(w, d) / 2;
      if (isReserved(x, y, size)) continue;
      const road = nearest(segs, x, y);
      if (road.dist < size * 0.75 + 4) continue;
      if (nearest(water, x, y).dist < size * 0.7 + 6) continue;
      const central = Math.exp(-((x + 60) ** 2 / 700 ** 2 + (y + 40) ** 2 / 520 ** 2));
      let h = 9 + rnd() * 9 + central * (14 + rnd() * 34);
      if (central > 0.35 && rnd() < 0.05) h = 48 + rnd() * 40;
      out.push({ p: box(x, y, w, d, road.angle), h });
    }
  }

  // Terraces and low-rise along roads outside the core.
  for (const s of segs) {
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
    if (len < 20) continue;
    const ux = (s.bx - s.ax) / len;
    const uy = (s.by - s.ay) / len;
    const angle = (Math.atan2(uy, ux) * 180) / Math.PI;
    for (let t = 12; t < len - 12; t += 15 + rnd() * 10) {
      for (const side of [-1, 1]) {
        for (const row of [0, 1]) {
          const off = s.half + 14 + row * 26 + rnd() * 4;
          const x = s.ax + ux * t - uy * off * side;
          const y = s.ay + uy * t + ux * off * side;
          if ((x / RX) ** 2 + (y / RY) ** 2 < 1.02) continue;
          if (row === 1 && rnd() < 0.35) continue;
          if (isReserved(x, y, 10)) continue;
          const near = nearest(segs, x, y);
          if (near.dist < 7) continue;
          if (nearest(water, x, y).dist < 12) continue;
          out.push({ p: box(x, y, 11 + rnd() * 6, 9 + rnd() * 5, angle), h: 6 + rnd() * 6 });
        }
      }
    }
  }
  return out;
}
