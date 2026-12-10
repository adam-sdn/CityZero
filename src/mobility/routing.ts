import type { LonLat } from '../leeds/geo';
import { allows, CYCLE_KMH, edgePath, nearestNode, WALK_KMH, type Network } from './network';
import type { Mode, RouteLeg } from './types';

/** Live conditions the router weighs. Arrays are indexed by edge. */
export interface Conditions {
  /** Vehicle travel-time multiplier from congestion (1 = free flow). */
  vehicleDelay: Float64Array;
  /** Closed to all traffic including pedestrians (e.g. flood water). */
  closedAll: Uint8Array;
  /** Closed to vehicles only (roadworks, event road closures). */
  closedVehicle: Uint8Array;
  /** Walking-time multiplier from crowding (1 = clear). */
  walkDelay: Float64Array;
  /** Bus lanes or bus priority in force. */
  busPriority: Uint8Array;
}

export function freeFlow(net: Network): Conditions {
  const m = net.edgeFrom.length;
  return {
    vehicleDelay: new Float64Array(m).fill(1), closedAll: new Uint8Array(m), closedVehicle: new Uint8Array(m),
    walkDelay: new Float64Array(m).fill(1), busPriority: new Uint8Array(m),
  };
}

const VEHICLE_MODES = new Set<Mode>(['drive', 'bus', 'emergency']);
const BUS_WAIT_MINUTES = 5;
const BLOCKED_PENALTY_MINUTES = 9;

/** Minutes to traverse an edge, or Infinity if the mode cannot use it under these conditions. */
export function edgeMinutes(net: Network, edge: number, mode: Mode, c: Conditions): number {
  const metres = net.edgeLength[edge];
  if (c.closedAll[edge]) return Infinity;
  if (VEHICLE_MODES.has(mode) && c.closedVehicle[edge] && mode !== 'emergency') return Infinity;
  const delay = c.vehicleDelay[edge];
  switch (mode) {
    case 'drive':
      return (metres / 1000 / net.edgeSpeed[edge]) * 60 * delay;
    case 'bus': {
      const effective = c.busPriority[edge] ? 1 + (delay - 1) * 0.3 : delay;
      return (metres / 1000 / (net.edgeSpeed[edge] * 0.82)) * 60 * effective;
    }
    case 'emergency': {
      const blocked = c.closedVehicle[edge] ? 2.2 : 1;
      return (metres / 1000 / (net.edgeSpeed[edge] * 1.25)) * 60 * (1 + (delay - 1) * 0.35) * blocked;
    }
    case 'cycle':
      return (metres / 1000 / CYCLE_KMH) * 60 * (1 + (delay - 1) * 0.12);
    case 'walk':
    case 'step-free':
      return (metres / 1000 / WALK_KMH) * 60 * c.walkDelay[edge] * (mode === 'step-free' ? 1.12 : 1);
  }
}

const MAX_KMH: Record<Mode, number> = { drive: 70, bus: 58, emergency: 88, cycle: CYCLE_KMH, walk: WALK_KMH, 'step-free': WALK_KMH / 1.12 };

class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() { return this.items.length; }
  push(item: number, key: number) {
    this.items.push(item); this.keys.push(key);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= key) break;
      [this.items[i], this.items[p]] = [this.items[p], this.items[i]];
      [this.keys[i], this.keys[p]] = [this.keys[p], this.keys[i]];
      i = p;
    }
  }
  pop(): number {
    const top = this.items[0];
    const lastItem = this.items.pop()!;
    const lastKey = this.keys.pop()!;
    if (this.items.length) {
      this.items[0] = lastItem; this.keys[0] = lastKey;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let s = i;
        if (l < this.items.length && this.keys[l] < this.keys[s]) s = l;
        if (r < this.items.length && this.keys[r] < this.keys[s]) s = r;
        if (s === i) break;
        [this.items[i], this.items[s]] = [this.items[s], this.items[i]];
        [this.keys[i], this.keys[s]] = [this.keys[s], this.keys[i]];
        i = s;
      }
    }
    return top;
  }
}

export interface PathResult { edges: number[]; forward: boolean[]; minutes: number }

/** A* shortest-time path between nodes; returns undefined when unreachable. */
export function shortestPath(net: Network, from: number, to: number, mode: Mode, c: Conditions): PathResult | undefined {
  const n = net.lon.length;
  const dist = new Float64Array(n).fill(Infinity);
  const via = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const kx = 111.32 * Math.cos((net.lat[to] * Math.PI) / 180);
  const minutesPerKm = 60 / MAX_KMH[mode];
  const h = (node: number) => Math.hypot((net.lon[node] - net.lon[to]) * kx, (net.lat[node] - net.lat[to]) * 110.54) * minutesPerKm;
  const heap = new Heap();
  dist[from] = 0;
  heap.push(from, h(from));
  while (heap.size) {
    const node = heap.pop();
    if (done[node]) continue;
    done[node] = 1;
    if (node === to) break;
    for (let k = net.outStart[node]; k < net.outStart[node + 1]; k++) {
      const code = net.out[k];
      const edge = code >> 1;
      const forward = (code & 1) === 0;
      if (!allows(net, edge, mode, forward)) continue;
      const cost = edgeMinutes(net, edge, mode, c);
      if (!Number.isFinite(cost)) continue;
      const next = forward ? net.edgeTo[edge] : net.edgeFrom[edge];
      const d = dist[node] + cost;
      if (d < dist[next]) { dist[next] = d; via[next] = code; heap.push(next, d + h(next)); }
    }
  }
  if (!Number.isFinite(dist[to])) return undefined;
  const edges: number[] = [];
  const forward: boolean[] = [];
  for (let node = to; node !== from;) {
    const code = via[node];
    const edge = code >> 1;
    const fwd = (code & 1) === 0;
    edges.push(edge); forward.push(fwd);
    node = fwd ? net.edgeFrom[edge] : net.edgeTo[edge];
  }
  edges.reverse(); forward.reverse();
  return { edges, forward, minutes: dist[to] };
}

/** Re-times an existing path under different conditions; blocked edges cost a turn-back penalty. */
export function retime(net: Network, path: PathResult, mode: Mode, c: Conditions): { minutes: number; blocked: number[] } {
  let minutes = 0;
  const blocked: number[] = [];
  let inBlock = false;
  for (const edge of path.edges) {
    const t = edgeMinutes(net, edge, mode, c);
    if (Number.isFinite(t)) { minutes += t; inBlock = false; continue; }
    // One wait-or-turn-back penalty per blocked stretch: a closed street is many short edges in the real network.
    blocked.push(edge);
    minutes += (inBlock ? 0 : BLOCKED_PENALTY_MINUTES) + edgeMinutes(net, edge, mode, cachedFreeFlow(net));
    inBlock = true;
  }
  return { minutes: minutes + (mode === 'bus' ? BUS_WAIT_MINUTES : 0), blocked };
}

const freeFlowCache = new WeakMap<Network, Conditions>();
function cachedFreeFlow(net: Network): Conditions {
  let c = freeFlowCache.get(net);
  if (!c) { c = freeFlow(net); freeFlowCache.set(net, c); }
  return c;
}

export function toLeg(net: Network, path: PathResult, mode: Mode, minutes: number): RouteLeg {
  const coords: LonLat[] = [];
  const streets: string[] = [];
  let metres = 0;
  path.edges.forEach((edge, i) => {
    const seg = edgePath(net, edge, path.forward[i]);
    coords.push(...(coords.length ? seg.slice(1) : seg));
    metres += net.edgeLength[edge];
    const name = net.names[net.edgeName[edge]];
    if (name && streets[streets.length - 1] !== name) streets.push(name);
  });
  return { mode, path: coords, metres: Math.round(metres), minutes: Math.round(minutes * 10) / 10, streets: [...new Set(streets)] };
}

export function routeBetween(net: Network, from: LonLat, to: LonLat, mode: Mode, c: Conditions) {
  const a = nearestNode(net, from, mode);
  const b = nearestNode(net, to, mode);
  return { a, b, path: a === b ? { edges: [], forward: [], minutes: 0 } : shortestPath(net, a, b, mode, c) };
}
