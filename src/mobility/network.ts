import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STUDY_AREA, type LonLat } from '../leeds/geo';
import { buildSchematicNetwork, ROAD_CLASSES, type RawNetwork } from '../leeds/schematic-network';
import type { Mode } from './types';

/** Free-flow vehicle speeds (km/h) and hourly capacity (vehicles/h, one direction) by road class. */
const CLASS_SPEED: Record<string, number> = { motorway: 70, trunk: 45, primary: 34, secondary: 30, tertiary: 27, local: 21, service: 14 };
const CLASS_CAPACITY: Record<string, number> = { motorway: 3600, trunk: 2400, primary: 1500, secondary: 1050, tertiary: 760, local: 380, service: 180 };
export const WALK_KMH = 4.8;
export const CYCLE_KMH = 15;

export interface Network {
  source: 'openstreetmap' | 'schematic';
  attribution: string;
  classes: string[];
  names: string[];
  lon: Float64Array;
  lat: Float64Array;
  edgeFrom: Int32Array;
  edgeTo: Int32Array;
  edgeLength: Float64Array;
  edgeClass: Uint8Array;
  edgeOneway: Uint8Array;
  edgeCar: Uint8Array;
  edgeName: Int32Array;
  edgeGeom: LonLat[][];
  /** Free-flow vehicle speed (km/h); 0 for non-vehicle edges. */
  edgeSpeed: Float64Array;
  edgeCapacity: Float64Array;
  /** CSR adjacency: for node n, out[outStart[n]..outStart[n+1]) are edge*2 (+1 when traversed backwards). */
  outStart: Int32Array;
  out: Int32Array;
  cellIndex: Map<number, number[]>;
}

const CELL = 0.002;
const cellKey = (lon: number, lat: number) => Math.floor((lon + 180) / CELL) * 100000 + Math.floor((lat + 90) / CELL);

export function buildNetwork(raw: RawNetwork, source: Network['source']): Network {
  const n = raw.nodes.length;
  const m = raw.edges.length;
  const lon = new Float64Array(n);
  const lat = new Float64Array(n);
  raw.nodes.forEach(([x, y], i) => { lon[i] = x; lat[i] = y; });
  const net: Network = {
    source, attribution: raw.attribution, classes: raw.classes, names: raw.names, lon, lat,
    edgeFrom: new Int32Array(m), edgeTo: new Int32Array(m), edgeLength: new Float64Array(m), edgeClass: new Uint8Array(m),
    edgeOneway: new Uint8Array(m), edgeCar: new Uint8Array(m), edgeName: new Int32Array(m), edgeGeom: new Array(m),
    edgeSpeed: new Float64Array(m), edgeCapacity: new Float64Array(m), outStart: new Int32Array(n + 1), out: new Int32Array(0),
    cellIndex: new Map(),
  };
  const degree = new Int32Array(n);
  raw.edges.forEach(([a, b, len, cls, oneway, car, name, geom], i) => {
    net.edgeFrom[i] = a; net.edgeTo[i] = b; net.edgeLength[i] = len; net.edgeClass[i] = cls;
    net.edgeOneway[i] = oneway; net.edgeCar[i] = car; net.edgeName[i] = name; net.edgeGeom[i] = geom;
    const clsName = raw.classes[cls];
    net.edgeSpeed[i] = car ? CLASS_SPEED[clsName] ?? 20 : 0;
    net.edgeCapacity[i] = car ? CLASS_CAPACITY[clsName] ?? 300 : 0;
    degree[a]++; degree[b]++;
  });
  for (let i = 0; i < n; i++) net.outStart[i + 1] = net.outStart[i] + degree[i];
  net.out = new Int32Array(net.outStart[n]);
  const fill = net.outStart.slice(0, n);
  for (let i = 0; i < m; i++) {
    net.out[fill[net.edgeFrom[i]]++] = i * 2;
    net.out[fill[net.edgeTo[i]]++] = i * 2 + 1;
  }
  for (let i = 0; i < n; i++) {
    const key = cellKey(lon[i], lat[i]);
    const list = net.cellIndex.get(key);
    if (list) list.push(i); else net.cellIndex.set(key, [i]);
  }
  return net;
}

/** Whether a mode may use an edge, and in which direction (forward = from → to). */
export function allows(net: Network, edge: number, mode: Mode, forward: boolean): boolean {
  const cls = net.classes[net.edgeClass[edge]];
  const vehicle = net.edgeCar[edge] === 1;
  switch (mode) {
    case 'drive':
    case 'bus':
    case 'emergency':
      return vehicle && (forward || net.edgeOneway[edge] === 0);
    case 'cycle':
      return (vehicle && cls !== 'motorway' && cls !== 'trunk' && (forward || net.edgeOneway[edge] === 0)) || cls === 'cycleway';
    case 'walk':
      return cls !== 'motorway' && cls !== 'trunk';
    case 'step-free':
      return cls !== 'motorway' && cls !== 'trunk' && cls !== 'steps';
  }
}

export function edgePath(net: Network, edge: number, forward = true): LonLat[] {
  const path: LonLat[] = [[net.lon[net.edgeFrom[edge]], net.lat[net.edgeFrom[edge]]], ...net.edgeGeom[edge],
    [net.lon[net.edgeTo[edge]], net.lat[net.edgeTo[edge]]]];
  return forward ? path : path.reverse();
}

export function edgeMidpoint(net: Network, edge: number): LonLat {
  const geom = net.edgeGeom[edge];
  if (geom.length) return geom[Math.floor(geom.length / 2)];
  return [(net.lon[net.edgeFrom[edge]] + net.lon[net.edgeTo[edge]]) / 2, (net.lat[net.edgeFrom[edge]] + net.lat[net.edgeTo[edge]]) / 2];
}

/** Nearest node usable by a mode, searching outward through the spatial index. */
export function nearestNode(net: Network, at: LonLat, mode: Mode): number {
  let best = -1;
  let bestD = Infinity;
  for (let ring = 0; ring < 12 && best < 0; ring++) {
    for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
      const list = net.cellIndex.get(cellKey(at[0] + dx * CELL, at[1] + dy * CELL));
      if (!list) continue;
      for (const node of list) {
        let usable = false;
        for (let k = net.outStart[node]; k < net.outStart[node + 1] && !usable; k++) {
          const e = net.out[k] >> 1;
          usable = allows(net, e, mode, (net.out[k] & 1) === 0) || allows(net, e, mode, (net.out[k] & 1) === 1);
        }
        if (!usable) continue;
        const d = (net.lon[node] - at[0]) ** 2 * 0.35 + (net.lat[node] - at[1]) ** 2;
        if (d < bestD) { bestD = d; best = node; }
      }
    }
  }
  if (best < 0) throw new Error('No reachable street near that point.');
  return best;
}

let cached: Network | undefined;

/** Loads the OpenStreetMap network when converted, otherwise the schematic network. */
export function loadNetwork(): Network {
  if (cached) return cached;
  const file = join(process.cwd(), 'data', 'leeds', 'network.json');
  if (process.env.CITYZERO_LEEDS_DATA !== 'schematic' && existsSync(file)) {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as RawNetwork;
    cached = buildNetwork(raw, 'openstreetmap');
  } else {
    cached = buildNetwork(buildSchematicNetwork(), 'schematic');
  }
  return cached;
}

/** For tests: force a specific network. */
export function setNetworkForTests(net: Network | undefined) { cached = net; }

export function inStudyArea(p: LonLat): boolean {
  return p[1] >= STUDY_AREA.south && p[1] <= STUDY_AREA.north && p[0] >= STUDY_AREA.west && p[0] <= STUDY_AREA.east;
}

export { ROAD_CLASSES };
