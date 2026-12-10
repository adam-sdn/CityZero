import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CORE_AREA, distanceMetres, distanceToPolyline, type LonLat } from '../leeds/geo';
import { getPlace, PLACES, RIVER_AIRE, resolvePlace } from '../leeds/places';
import { edgeMidpoint, edgePath, loadNetwork, nearestNode, type Network } from './network';
import { freeFlow, retime, routeBetween, shortestPath, toLeg, type Conditions, type PathResult } from './routing';
import { clock, EVENT_PROFILES, hasIntervention, INTERVENTIONS } from './scenario';
import type { AgentNote, GridSpec, Hotspot, InterventionKind, Mode, NetworkView, RouteResult, Scenario, ScenarioEvent, Scorecard, Snapshot } from './types';

// ---------------------------------------------------------------------------
// Grid and land use

const CELL_M = 100;
export const GRID: GridSpec = (() => {
  const dLat = CELL_M / 110_540;
  const dLon = CELL_M / (111_320 * Math.cos((53.8 * Math.PI) / 180));
  return {
    west: CORE_AREA.west, south: CORE_AREA.south, dLon, dLat, cellMetres: CELL_M,
    cols: Math.ceil((CORE_AREA.east - CORE_AREA.west) / dLon), rows: Math.ceil((CORE_AREA.north - CORE_AREA.south) / dLat),
  };
})();
const CELLS = GRID.cols * GRID.rows;
const cellOf = (p: LonLat) => {
  const c = Math.floor((p[0] - GRID.west) / GRID.dLon);
  const r = Math.floor((p[1] - GRID.south) / GRID.dLat);
  return c < 0 || r < 0 || c >= GRID.cols || r >= GRID.rows ? -1 : r * GRID.cols + c;
};
const cellCentre = (i: number): LonLat => [GRID.west + ((i % GRID.cols) + 0.5) * GRID.dLon, GRID.south + (Math.floor(i / GRID.cols) + 0.5) * GRID.dLat];

type Use = 'home' | 'work' | 'retail' | 'campus' | 'health';
interface LandUse { floor: Record<Use, Float64Array>; buildingCells: Int32Array; buildingCount: number; source: 'openstreetmap' | 'schematic' }

const USE_OF: Record<string, Use> = {
  house: 'home', detached: 'home', semidetached_house: 'home', terrace: 'home', residential: 'home', apartments: 'home', dormitory: 'home', bungalow: 'home',
  office: 'work', commercial: 'work', industrial: 'work', warehouse: 'work', civic: 'work', public: 'work', government: 'work', hotel: 'work',
  retail: 'retail', supermarket: 'retail', kiosk: 'retail', train_station: 'retail', transportation: 'retail',
  university: 'campus', college: 'campus', school: 'campus', hospital: 'health',
};

function polygonArea(p: LonLat[]): number {
  let a = 0;
  const k = 111_320 * Math.cos((53.8 * Math.PI) / 180);
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] * k + p[i][0] * k) * (p[j][1] - p[i][1]) * 110_540;
  return Math.abs(a / 2);
}

// Schematic land use from named places: [centre, use, spread (m), floor area (m²)]. Its totals per use are the
// calibration targets: OpenStreetMap footprints decide where floor space is, these totals decide how much.
const BLOBS: [LonLat, Use, number, number][] = [
  [[-1.5478, 53.7985], 'work', 380, 2_600_000], [[-1.543, 53.7975], 'retail', 260, 900_000], [[-1.5552, 53.8065], 'campus', 260, 650_000],
  [[-1.549, 53.8041], 'campus', 160, 260_000], [[-1.5521, 53.8017], 'health', 120, 160_000], [[-1.5205, 53.8078], 'health', 150, 200_000],
  [[-1.5635, 53.8125], 'home', 420, 1_100_000], [[-1.578, 53.8195], 'home', 380, 700_000], [[-1.556, 53.789], 'home', 330, 420_000],
  [[-1.531, 53.7845], 'home', 380, 520_000], [[-1.525, 53.8015], 'home', 330, 480_000], [[-1.5835, 53.7975], 'home', 380, 620_000],
  [[-1.5328, 53.7918], 'home', 250, 260_000], [[-1.573, 53.8028], 'work', 300, 380_000],
];
const USES: Use[] = ['home', 'work', 'retail', 'campus', 'health'];
/** Outbuildings and car parks hold no people. */
const EMPTY_KINDS = new Set(['garage', 'garages', 'shed', 'parking', 'roof', 'carport', 'hut', 'greenhouse', 'storage_tank', 'bunker', 'construction', 'ruins']);

function addBlobs(floor: Record<Use, Float64Array>, only?: Use) {
  for (let i = 0; i < CELLS; i++) {
    const c = cellCentre(i);
    for (const [at, use, sigma, total] of BLOBS) {
      if (only && use !== only) continue;
      const d = distanceMetres(c, at);
      floor[use][i] += (total / (2 * Math.PI * sigma * sigma)) * Math.exp(-(d * d) / (2 * sigma * sigma)) * CELL_M * CELL_M;
    }
  }
}

function insidePolygon(p: LonLat, poly: LonLat[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if ((poly[i][1] > p[1]) !== (poly[j][1] > p[1]) && p[0] < ((poly[j][0] - poly[i][0]) * (p[1] - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) inside = !inside;
  }
  return inside;
}
/** Grid cells under a footprint with the share of the footprint in each, sampled every 25 m. */
function footprintCells(poly: LonLat[]): [number, number][] {
  const xs = poly.map((q) => q[0]);
  const ys = poly.map((q) => q[1]);
  const stepX = GRID.dLon / 4;
  const stepY = GRID.dLat / 4;
  const hits = new Map<number, number>();
  let n = 0;
  for (let x = Math.min(...xs) + stepX / 2; x < Math.max(...xs); x += stepX) {
    for (let y = Math.min(...ys) + stepY / 2; y < Math.max(...ys); y += stepY) {
      if (!insidePolygon([x, y], poly)) continue;
      n++;
      const c = cellOf([x, y]);
      if (c >= 0) hits.set(c, (hits.get(c) ?? 0) + 1);
    }
  }
  return n ? [...hits].map(([c, k]) => [c, k / n] as [number, number]) : [];
}

let landUse: LandUse | undefined;
function loadLandUse(): LandUse {
  if (landUse) return landUse;
  const floor = { home: new Float64Array(CELLS), work: new Float64Array(CELLS), retail: new Float64Array(CELLS), campus: new Float64Array(CELLS), health: new Float64Array(CELLS) };
  const file = join(process.cwd(), 'public', 'data', 'leeds', 'buildings.json');
  if (process.env.CITYZERO_LEEDS_DATA !== 'schematic' && existsSync(file)) {
    const data = JSON.parse(readFileSync(file, 'utf8')) as { buildings: { p: LonLat[]; h: number; k: string; t?: string }[] };
    const cells = new Int32Array(data.buildings.length);
    data.buildings.forEach((b, i) => {
      const cx = b.p.reduce((s, q) => s + q[0], 0) / b.p.length;
      const cy = b.p.reduce((s, q) => s + q[1], 0) / b.p.length;
      const cell = cellOf([cx, cy]);
      cells[i] = cell;
      const kind = b.t ?? b.k;
      if (EMPTY_KINDS.has(kind)) return;
      const footprint = polygonArea(b.p);
      const area = footprint * Math.max(1, Math.round(b.h / 3.2));
      const use = USE_OF[kind];
      // Large footprints (hospital blocks, shopping centres) spread over every grid cell they cover.
      const share = footprint > 2500 ? footprintCells(b.p) : cell >= 0 ? [[cell, 1]] as [number, number][] : [];
      for (const [c, w] of share) {
        if (use) floor[use][c] += area * w;
        else { floor.work[c] += area * w * 0.45; floor.home[c] += area * w * 0.4; floor.retail[c] += area * w * 0.15; }
      }
    });
    // Rescale each use to the calibrated total.
    for (const use of USES) {
      const target = BLOBS.filter((b) => b[1] === use).reduce((t, b) => t + b[3], 0);
      const have = floor[use].reduce((t, v) => t + v, 0);
      // Hospitals and campuses are often tagged only on a few buildings: a big stretch would pile a whole
      // use into one block, so beyond 3x the schematic blobs place that use instead.
      if (have * 3 < target) { floor[use].fill(0); addBlobs(floor, use); continue; }
      const k = target / have;
      for (let i = 0; i < CELLS; i++) floor[use][i] *= k;
    }
    landUse = { floor, buildingCells: cells, buildingCount: data.buildings.length, source: 'openstreetmap' };
  } else {
    addBlobs(floor);
    landUse = { floor, buildingCells: new Int32Array(0), buildingCount: 0, source: 'schematic' };
  }
  return landUse;
}

// ---------------------------------------------------------------------------
// Time profiles (share of peak occupancy by hour, interpolated)

const PROFILE: Record<'home' | 'work' | 'retail' | 'campus' | 'traffic', Record<'weekday' | 'weekend', number[]>> = {
  //            0    1    2    3    4    5    6    7    8    9   10   11   12   13   14   15   16   17   18   19   20   21   22   23
  home: { weekday: [.95, .96, .97, .97, .97, .95, .9, .78, .55, .45, .42, .42, .43, .43, .44, .48, .56, .66, .76, .82, .86, .9, .92, .94], weekend: [.92, .94, .96, .97, .97, .97, .95, .92, .86, .78, .68, .6, .56, .55, .56, .6, .66, .72, .78, .82, .85, .88, .9, .92] },
  work: { weekday: [.03, .02, .02, .02, .02, .03, .08, .3, .78, .96, 1, 1, .92, .96, 1, .98, .9, .62, .3, .14, .09, .06, .05, .04], weekend: [.02, .02, .02, .02, .02, .02, .03, .06, .1, .14, .17, .18, .18, .18, .17, .15, .12, .09, .06, .05, .04, .03, .03, .02] },
  retail: { weekday: [.05, .03, .02, .02, .02, .02, .04, .12, .3, .45, .6, .72, .85, .85, .78, .74, .72, .74, .6, .48, .4, .34, .25, .12], weekend: [.08, .05, .03, .02, .02, .02, .03, .08, .2, .45, .72, .92, 1, 1, .98, .94, .86, .74, .58, .48, .42, .38, .3, .16] },
  campus: { weekday: [.02, .02, .02, .02, .02, .02, .03, .1, .45, .85, .95, .98, .9, .95, .95, .85, .7, .45, .25, .18, .12, .08, .05, .03], weekend: [.02, .02, .02, .02, .02, .02, .02, .03, .06, .1, .14, .15, .15, .15, .14, .12, .1, .07, .05, .04, .03, .03, .02, .02] },
  traffic: { weekday: [.08, .05, .04, .04, .06, .14, .38, .74, .92, .7, .56, .56, .6, .6, .62, .72, .86, .95, .74, .52, .4, .32, .22, .13], weekend: [.12, .08, .06, .05, .05, .07, .14, .26, .4, .54, .64, .7, .72, .72, .7, .68, .64, .6, .52, .44, .38, .32, .25, .17] },
};
const OCCUPANCY: Record<Use, number> = { home: 1 / 38, work: 1 / 16, retail: 1 / 14, campus: 1 / 12, health: 1 / 22 };

function profile(name: keyof typeof PROFILE, s: Scenario, minute = s.minute) {
  const table = PROFILE[name][s.day === 'weekday' ? 'weekday' : 'weekend'];
  const h = (((minute % 1440) + 1440) % 1440) / 60;
  const i = Math.floor(h);
  return table[i] + (table[(i + 1) % 24] - table[i]) * (h - i);
}
const sunday = (s: Scenario, v: number) => (s.day === 'sunday' ? v * 0.8 : v);

// ---------------------------------------------------------------------------
// Event dynamics

interface EventState { event: ScenarioEvent; atVenue: number; arriving: number; leaving: number; active: boolean }

/** People at, arriving at (per hour) and leaving (per hour) an event at the scenario minute. */
export function eventState(event: ScenarioEvent, s: Scenario): EventState {
  const p = EVENT_PROFILES[event.kind];
  const total = p.attendance[event.intensity - 1];
  const t = s.minute < event.start - 240 && event.end > 1440 ? s.minute + 1440 : s.minute;
  const staggered = hasIntervention(s, 'staggered-exit') && (event.kind === 'match-day' || event.kind === 'concert');
  const exit = staggered ? 90 : 45;
  let atVenue = 0;
  let arriving = 0;
  let leaving = 0;
  if (event.kind === 'match-day' || event.kind === 'concert') {
    const ramp = event.kind === 'match-day' ? 120 : 90;
    if (t >= event.start - ramp && t < event.start) { const f = (t - (event.start - ramp)) / ramp; atVenue = total * f * f; arriving = (total * 2 * f) / (ramp / 60); }
    else if (t >= event.start && t < event.end) atVenue = total;
    else if (t >= event.end && t < event.end + exit) { const f = (t - event.end) / exit; atVenue = total * (1 - f); leaving = (total * 2 * (1 - f)) / (exit / 60); }
  } else if (event.kind === 'open-day' || event.kind === 'christmas-market') {
    if (t >= event.start && t < event.end) {
      const span = event.end - event.start;
      const f = (t - event.start) / span;
      const shape = event.kind === 'open-day' ? Math.sin(Math.PI * Math.min(1, f * 1.15)) : 0.55 + 0.45 * Math.sin(Math.PI * f * 0.9 + 0.3);
      atVenue = total * 0.55 * Math.max(0, shape);
      arriving = f < 0.5 ? (total / (span / 60)) * 1.2 : (total / (span / 60)) * 0.5;
      leaving = f >= 0.45 ? (total / (span / 60)) * 1.1 : (total / (span / 60)) * 0.3;
    }
  }
  return { event, atVenue, arriving, leaving, active: t >= event.start - 120 && t < event.end + exit };
}

/** Flood water level in metres above normal river level at the scenario minute. */
function floodLevel(event: ScenarioEvent, s: Scenario): number {
  if (s.minute < event.start || s.minute >= event.end) return 0;
  const f = (s.minute - event.start) / (event.end - event.start);
  const peak = [0.9, 1.7, 2.6][event.intensity - 1];
  return peak * Math.min(1, Math.sin(Math.PI * f) * 1.25);
}

/** Cells along the river that the city-centre defences protect. */
const DEFENDED = (p: LonLat) => p[0] > -1.5585 && p[0] < -1.528;

// ---------------------------------------------------------------------------
// Network-wide caches

/** The River Aire's course: the mapped OpenStreetMap river when available, else the approximate line. */
function riverLines(): LonLat[][] {
  const file = join(process.cwd(), 'public', 'data', 'leeds', 'context.json');
  if (process.env.CITYZERO_LEEDS_DATA !== 'schematic' && existsSync(file)) {
    const ctx = JSON.parse(readFileSync(file, 'utf8')) as { waterways?: { n: string; k: string; p: LonLat[] }[] };
    const aire = (ctx.waterways ?? []).filter((w) => w.k === 'river' && /aire/i.test(w.n) && w.p.length > 1).map((w) => w.p);
    if (aire.length) return aire;
  }
  return [RIVER_AIRE as LonLat[]];
}

let riverDistance: Float64Array | undefined;
/** Background flow as a share of capacity at the peak hour, by road class (residential streets and service roads carry little through traffic). */
const BACKGROUND: Record<string, number> = { motorway: 0.78, trunk: 0.78, primary: 0.78, secondary: 0.74, tertiary: 0.62, local: 0.14, service: 0.04 };
function riverDistances(): Float64Array {
  if (riverDistance) return riverDistance;
  riverDistance = new Float64Array(CELLS);
  const lines = riverLines();
  for (let i = 0; i < CELLS; i++) {
    let d = Infinity;
    for (const line of lines) d = Math.min(d, distanceToPolyline(cellCentre(i), line));
    riverDistance[i] = d;
  }
  return riverDistance;
}
/** Simple ground-height proxy (m above river): the Aire valley rises steadily away from the water. */
function groundAboveRiver(d: number, p: LonLat) {
  const valley = p[0] < -1.565 ? 0.012 : 0.017; // Kirkstall Road's floodplain is wider and flatter.
  return 0.4 + d * valley + Math.max(0, d - 220) * 0.03;
}

interface NetCache { net: Network; edgeCell: Int32Array; drawn: number[]; viewMap: Int32Array; carEdges: number[] }
let netCache: NetCache | undefined;
function cache(): NetCache {
  const net = loadNetwork();
  if (netCache?.net === net) return netCache;
  const m = net.edgeFrom.length;
  const edgeCell = new Int32Array(m);
  const drawn: number[] = [];
  const viewMap = new Int32Array(m).fill(-1);
  const carEdges: number[] = [];
  const maxDrawn = net.classes.indexOf('local');
  for (let e = 0; e < m; e++) {
    edgeCell[e] = cellOf(edgeMidpoint(net, e));
    if (net.edgeCar[e]) carEdges.push(e);
    if (net.edgeCar[e] && net.edgeClass[e] <= maxDrawn) { viewMap[e] = drawn.length; drawn.push(e); }
  }
  netCache = { net, edgeCell, drawn, viewMap, carEdges };
  return netCache;
}

export function networkView(): NetworkView {
  const { net, drawn } = cache();
  return {
    attribution: net.attribution, dataSource: net.source, classes: net.classes,
    edges: drawn.map((e) => ({ cls: net.edgeClass[e], name: net.names[net.edgeName[e]], path: edgePath(net, e).map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5] as LonLat) })),
  };
}

const GATEWAYS: LonLat[] = [[-1.53, 53.78], [-1.534, 53.8085], [-1.5965, 53.8165], [-1.595, 53.798], [-1.51, 53.8]];
const pathCache = new Map<string, PathResult | undefined>();
function cachedPath(from: LonLat, to: LonLat, mode: Mode): PathResult | undefined {
  const { net } = cache();
  const key = `${net.source}|${mode}|${from.join(',')}|${to.join(',')}`;
  if (!pathCache.has(key)) {
    const a = nearestNode(net, from, mode);
    const b = nearestNode(net, to, mode);
    pathCache.set(key, a === b ? undefined : shortestPath(net, a, b, mode, freeFlow(net)));
  }
  return pathCache.get(key);
}

// ---------------------------------------------------------------------------
// Simulation

interface Model { s: Scenario; people: Float64Array; vehicles: Float64Array; flood: Float64Array; volume: Float64Array; c: Conditions; ratio: Float64Array; events: EventState[] }

function simulate(s: Scenario): Model {
  const { net, edgeCell, carEdges } = cache();
  const lu = loadLandUse();
  const m = net.edgeFrom.length;
  const people = new Float64Array(CELLS);
  const vehicles = new Float64Array(CELLS);
  const flood = new Float64Array(CELLS);
  const c = freeFlow(net);
  const volume = new Float64Array(m);
  const events = s.events.map((e) => eventState(e, s));

  // Resident, worker, shopper and student population by land use and time of day.
  const occ: Record<Use, number> = {
    home: profile('home', s), work: sunday(s, profile('work', s)), retail: sunday(s, profile('retail', s)), campus: profile('campus', s), health: 0.85,
  };
  for (let i = 0; i < CELLS; i++) {
    let v = 0;
    for (const use of ['home', 'work', 'retail', 'campus', 'health'] as Use[]) v += lu.floor[use][i] * OCCUPANCY[use] * occ[use];
    people[i] = v;
  }
  // Event crowds at venues, and walking flows between the station and the venue.
  const station = getPlace('leeds-station')!.at;
  for (const st of events) {
    const place = getPlace(st.event.placeId)!;
    if (st.atVenue > 0) spread(people, place.at, st.atVenue, st.event.kind === 'christmas-market' ? 260 : st.event.kind === 'open-day' ? 220 : 120);
    const walkers = (st.arriving + st.leaving) * EVENT_PROFILES[st.event.kind].split.walkFromStation;
    if (walkers > 0) {
      const path = cachedPath(station, place.at, 'walk');
      if (path) for (const e of path.edges) {
        const cell = edgeCell[e];
        if (cell >= 0) people[cell] += walkers * (net.edgeLength[e] / 1000 / 4.8); // people on the edge at any moment
      }
      spread(people, station, walkers * 0.08, 90);
    }
  }

  // Flood depth by cell (River Aire); defences protect the city-centre stretch.
  const level = Math.max(0, ...s.events.filter((e) => e.kind === 'flood').map((e) => floodLevel(e, s)));
  if (level > 0) {
    const dist = riverDistances();
    const defended = hasIntervention(s, 'flood-wall');
    for (let i = 0; i < CELLS; i++) {
      const p = cellCentre(i);
      if (defended && DEFENDED(p) && dist[i] < 420) continue;
      const depth = level - groundAboveRiver(dist[i], p);
      if (depth > 0.05) flood[i] = Math.round(depth * 100) / 100;
    }
  }

  // Background traffic on every vehicle edge.
  const traffic = sunday(s, profile('traffic', s));
  for (const e of carEdges) volume[e] = net.edgeCapacity[e] * traffic * (BACKGROUND[net.classes[net.edgeClass[e]]] ?? 0.45);

  // Event car trips between the venue and the city's gateways.
  const parkAndRide = hasIntervention(s, 'park-and-ride');
  for (const st of events) {
    const share = EVENT_PROFILES[st.event.kind].split.car * (parkAndRide ? 0.65 : 1);
    // 2.2 people per car; car parks empty about 1.6x slower than the crowd leaves on foot.
    const cars = ((st.arriving + st.leaving) * share) / 2.2 / 1.6;
    if (cars <= 0) continue;
    const place = getPlace(st.event.placeId)!;
    for (const gate of GATEWAYS) {
      const path = st.leaving > st.arriving ? cachedPath(place.at, gate, 'drive') : cachedPath(gate, place.at, 'drive');
      if (path) for (const e of path.edges) volume[e] += cars / GATEWAYS.length;
    }
  }

  // Capacity changes: roadworks, event road closures, flood water.
  const diversions = hasIntervention(s, 'diversion-signs');
  for (const st of events) {
    const ev = st.event;
    if (ev.kind === 'roadworks' && s.minute >= ev.start && s.minute < ev.end) {
      const street = (ev.street ?? '').toLowerCase();
      const factor = [0.55, 0.3, 0][ev.intensity - 1];
      const works: number[] = [];
      for (const e of carEdges) if (net.names[net.edgeName[e]].toLowerCase() === street) works.push(e);
      for (const e of works) {
        // Reduced capacity is modelled as proportionally more demand per remaining lane.
        if (factor === 0) c.closedVehicle[e] = 1;
        else volume[e] /= factor;
      }
      // Displaced traffic spills onto nearby streets.
      const spill = (diversions ? 0.12 : 0.32) * [0.5, 0.8, 1][ev.intensity - 1];
      const centre = works.length ? edgeMidpoint(net, works[Math.floor(works.length / 2)]) : undefined;
      if (centre) for (const e of carEdges) {
        if (c.closedVehicle[e] || works.includes(e)) continue;
        const d = distanceMetres(edgeMidpoint(net, e), centre);
        if (d < 450) volume[e] *= 1 + spill * (1 - d / 450);
      }
    }
    if ((ev.kind === 'match-day' || ev.kind === 'concert') && st.active && (st.atVenue > 0 || st.leaving > 0)) {
      const venue = getPlace(ev.placeId)!.at;
      for (const e of carEdges) if (net.classes[net.edgeClass[e]] !== 'motorway' && distanceMetres(edgeMidpoint(net, e), venue) < 230) c.closedVehicle[e] = 1;
    }
    if (ev.kind === 'christmas-market' && st.active) {
      const at = getPlace(ev.placeId)!.at;
      for (const e of carEdges) if (net.classes[net.edgeClass[e]] === 'local' && distanceMetres(edgeMidpoint(net, e), at) < 160) c.closedVehicle[e] = 1;
    }
  }
  if (level > 0) for (let e = 0; e < m; e++) {
    const cell = edgeCell[e];
    const depth = cell >= 0 ? flood[cell] : 0;
    if (depth > 0.3) c.closedAll[e] = 1;
    else if (depth > 0.12 && net.edgeCar[e]) c.closedVehicle[e] = 1;
  }

  // Congestion (BPR-style) and vehicles on the network.
  const ratio = new Float64Array(m);
  const busLanes = hasIntervention(s, 'bus-lane');
  for (const e of carEdges) {
    if (c.closedVehicle[e] || c.closedAll[e]) { ratio[e] = 0; continue; }
    const x = volume[e] / net.edgeCapacity[e];
    ratio[e] = x;
    c.vehicleDelay[e] = Math.min(4.5, 1 + 0.6 * x ** 4);
    if (busLanes && net.edgeClass[e] <= net.classes.indexOf('secondary')) c.busPriority[e] = 1;
    const cell = edgeCell[e];
    if (cell >= 0) vehicles[cell] += (Math.min(volume[e], net.edgeCapacity[e] * 1.6) * (net.edgeLength[e] / 1000)) / (net.edgeSpeed[e] / c.vehicleDelay[e]);
  }
  // Crowding slows walking.
  for (let e = 0; e < m; e++) {
    const cell = edgeCell[e];
    if (cell >= 0) c.walkDelay[e] = Math.min(2.6, 1 + Math.max(0, people[cell] - 700) / 1400);
  }
  return { s, people, vehicles, flood, volume, c, ratio, events };
}

function spread(grid: Float64Array, at: LonLat, total: number, sigma: number) {
  const centre = cellOf(at);
  if (centre < 0) return;
  const reach = Math.ceil((sigma * 2.5) / CELL_M);
  const weights: [number, number][] = [];
  let sum = 0;
  const c0 = centre % GRID.cols;
  const r0 = Math.floor(centre / GRID.cols);
  for (let dr = -reach; dr <= reach; dr++) for (let dc = -reach; dc <= reach; dc++) {
    const r = r0 + dr;
    const c = c0 + dc;
    if (r < 0 || c < 0 || r >= GRID.rows || c >= GRID.cols) continue;
    const d = Math.hypot(dr, dc) * CELL_M;
    const w = Math.exp(-(d * d) / (2 * sigma * sigma));
    weights.push([r * GRID.cols + c, w]);
    sum += w;
  }
  for (const [i, w] of weights) grid[i] += (total * w) / sum;
}

// ---------------------------------------------------------------------------
// Travel times, scorecard, hotspots and agent notes

/** Multi-source travel time (minutes) from the given points to every node. */
function travelTimes(net: Network, sources: LonLat[], mode: Mode, c: Conditions): Float64Array {
  const n = net.lon.length;
  const dist = new Float64Array(n).fill(Infinity);
  const done = new Uint8Array(n);
  const queue: [number, number][] = [];
  const push = (node: number, d: number) => {
    queue.push([d, node]);
    let i = queue.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (queue[p][0] <= d) break; [queue[i], queue[p]] = [queue[p], queue[i]]; i = p; }
  };
  const pop = () => {
    const top = queue[0];
    const last = queue.pop()!;
    if (queue.length) {
      queue[0] = last;
      let i = 0;
      for (;;) { const l = 2 * i + 1; const r = l + 1; let s = i; if (l < queue.length && queue[l][0] < queue[s][0]) s = l; if (r < queue.length && queue[r][0] < queue[s][0]) s = r; if (s === i) break; [queue[i], queue[s]] = [queue[s], queue[i]]; i = s; }
    }
    return top;
  };
  for (const src of sources) {
    let node: number;
    try { node = nearestNode(net, src, mode); } catch { continue; }
    dist[node] = 0;
    push(node, 0);
  }
  // Lazily import edge timing to avoid a cycle at module load.
  while (queue.length) {
    const [d, node] = pop();
    if (done[node]) continue;
    done[node] = 1;
    for (let k = net.outStart[node]; k < net.outStart[node + 1]; k++) {
      const code = net.out[k];
      const edge = code >> 1;
      const forward = (code & 1) === 0;
      // Ambulances travel away from the hospital, so traverse edges in their legal direction.
      if (!net.edgeCar[edge] || (!forward && net.edgeOneway[edge])) continue;
      const t = edgeTime(net, edge, c);
      if (!Number.isFinite(t)) continue;
      const next = forward ? net.edgeTo[edge] : net.edgeFrom[edge];
      if (d + t < dist[next]) { dist[next] = d + t; push(next, d + t); }
    }
  }
  return dist;
}
function edgeTime(net: Network, edge: number, c: Conditions) {
  if (c.closedAll[edge]) return Infinity;
  const blocked = c.closedVehicle[edge] ? 2.2 : 1;
  return (net.edgeLength[edge] / 1000 / (net.edgeSpeed[edge] * 1.25)) * 60 * (1 + (c.vehicleDelay[edge] - 1) * 0.35) * blocked;
}

let cellNodeCache: { net: Network; node: Int32Array; metres: Float64Array } | undefined;
/** Nearest vehicle-accessible node for each grid cell. */
function cellNodes() {
  const { net } = cache();
  if (cellNodeCache?.net === net) return cellNodeCache;
  const node = new Int32Array(CELLS);
  const metres = new Float64Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    const at = cellCentre(i);
    try {
      node[i] = nearestNode(net, at, 'emergency');
      metres[i] = distanceMetres(at, [net.lon[node[i]], net.lat[node[i]]]);
    } catch {
      node[i] = -1; // no street within reach: the cell counts as not covered
      metres[i] = Infinity;
    }
  }
  cellNodeCache = { net, node, metres };
  return cellNodeCache;
}

const OD_PAIRS: [string, string][] = [
  ['leeds-station', 'lgi'], ['leeds-station', 'st-james'], ['headingley-village', 'hunslet'], ['armley', 'arena'],
  ['kirkstall', 'trinity'], ['elland-road', 'millennium-square'], ['hyde-park', 'royal-armouries'], ['burmantofts', 'holbeck'],
  ['kirkgate-market', 'uni-leeds'], ['bus-station', 'lgi'], ['kirkstall-road', 'briggate'],
];

function score(model: Model): Scorecard {
  const { net, carEdges } = cache();
  const lu = loadLandUse();
  let peopleInCore = 0;
  let peak = 0;
  let peopleInFlood = 0;
  for (let i = 0; i < CELLS; i++) {
    peopleInCore += model.people[i];
    peak = Math.max(peak, model.people[i]);
    if (model.flood[i] > 0) peopleInFlood += model.people[i];
  }
  let congestedKm = 0;
  let closedKm = 0;
  let co2 = 0;
  for (const e of carEdges) {
    const km = net.edgeLength[e] / 1000;
    if (model.c.closedVehicle[e] || model.c.closedAll[e]) { closedKm += km; continue; }
    if (model.ratio[e] > 0.9) congestedKm += km;
    co2 += Math.min(model.volume[e], net.edgeCapacity[e] * 1.6) * km * 0.17 * (1 + 0.6 * Math.max(0, model.ratio[e] - 0.6));
  }
  // Average driving delay across representative trips.
  const ff = freeFlow(net);
  let delaySum = 0;
  let delayCount = 0;
  for (const [a, b] of OD_PAIRS) {
    const from = getPlace(a)!.at;
    const to = getPlace(b)!.at;
    let base: ReturnType<typeof routeBetween>['path'];
    let live: ReturnType<typeof routeBetween>['path'];
    try {
      base = routeBetween(net, from, to, 'drive', ff).path;
      live = routeBetween(net, from, to, 'drive', model.c).path;
    } catch {
      continue; // a place outside the converted street extract
    }
    if (base && base.minutes > 0) {
      delaySum += live ? live.minutes / base.minutes - 1 : 1.5;
      delayCount++;
    }
  }
  // Ambulance access from the two A&E departments.
  const times = travelTimes(net, [getPlace('lgi')!.at, getPlace('st-james')!.at], 'emergency', model.c);
  const nodes = cellNodes();
  let reachable = 0;
  let populated = 0;
  for (let i = 0; i < CELLS; i++) {
    if (model.people[i] < 40) continue;
    populated++;
    // Last stretch from the nearest street node to the cell centre, at ambulance walking-in speed.
    if (times[nodes.node[i]] + nodes.metres[i] / 250 <= 8 && model.flood[i] < 0.3) reachable++;
  }
  let flooded = 0;
  if (lu.buildingCount) for (const cell of lu.buildingCells) { if (cell >= 0 && model.flood[cell] > 0.1) flooded++; }
  else for (let i = 0; i < CELLS; i++) if (model.flood[i] > 0.1) flooded += Math.round((lu.floor.home[i] + lu.floor.work[i] + lu.floor.retail[i]) / 900);
  return {
    peopleInCore: Math.round(peopleInCore / 100) * 100,
    peakCrowdPerHectare: Math.round(peak),
    congestedRoadKm: Math.round(congestedKm * 10) / 10,
    closedRoadKm: Math.round(closedKm * 10) / 10,
    averageDelayPercent: delayCount ? Math.round((delaySum / delayCount) * 100) : 0,
    hospitalAccessPercent: populated ? Math.round((reachable / populated) * 100) : 100,
    floodedBuildings: flooded,
    peopleInFloodZone: Math.round(peopleInFlood / 10) * 10,
    co2TonnesPerHour: Math.round(co2 / 100) / 10,
  };
}

function nearestPlaceName(at: LonLat) {
  let best = PLACES[0];
  let d = Infinity;
  for (const p of PLACES) { const x = distanceMetres(p.at, at); if (x < d) { d = x; best = p; } }
  return d < 1300 ? best.name : 'the River Aire';
}

function findHotspots(model: Model, card: Scorecard): Hotspot[] {
  const { net, carEdges } = cache();
  const out: Hotspot[] = [];
  // Crowds: local maxima above the watch threshold.
  const cells = [...model.people.keys()].filter((i) => model.people[i] > 900).sort((a, b) => model.people[b] - model.people[a]);
  const taken: LonLat[] = [];
  const names = new Set<string>();
  for (const i of cells) {
    const at = cellCentre(i);
    const name = nearestPlaceName(at);
    if (taken.some((t) => distanceMetres(t, at) < 450) || names.has(name)) continue;
    taken.push(at);
    names.add(name);
    const v = Math.round(model.people[i]);
    out.push({ id: `crowd-${i}`, kind: 'crowd', severity: v > 2600 ? 'critical' : v > 1600 ? 'warning' : 'watch', at, title: `Crowding near ${nearestPlaceName(at)}`, detail: `About ${v.toLocaleString('en-GB')} people per hectare.` });
    if (taken.length >= 4) break;
  }
  // Traffic: worst named streets.
  const byStreet = new Map<string, { ratio: number; at: LonLat }>();
  for (const e of carEdges) {
    const name = net.names[net.edgeName[e]];
    if (!name || model.ratio[e] < 1) continue;
    const prev = byStreet.get(name);
    if (!prev || model.ratio[e] > prev.ratio) byStreet.set(name, { ratio: model.ratio[e], at: edgeMidpoint(net, e) });
  }
  [...byStreet.entries()].sort((a, b) => b[1].ratio - a[1].ratio).slice(0, 3).forEach(([name, v]) => out.push({
    id: `traffic-${name}`, kind: 'traffic', severity: v.ratio > 1.3 ? 'critical' : 'warning', at: v.at,
    title: v.ratio > 1.5 ? `${name} gridlocked` : `${name} at ${Math.round(v.ratio * 100)}% of capacity`, detail: v.ratio > 1.5 ? 'Demand is far above what the road can carry; queues are spreading.' : 'Queues are building; expect long delays.',
  }));
  // Flood.
  let deepest = -1;
  for (let i = 0; i < CELLS; i++) if (model.flood[i] > 0 && (deepest < 0 || model.flood[i] > model.flood[deepest])) deepest = i;
  if (deepest >= 0) out.push({ id: 'flood', kind: 'flood', severity: model.flood[deepest] > 1 ? 'critical' : 'warning', at: cellCentre(deepest), title: `Flood water ${model.flood[deepest].toFixed(1)} m deep near ${nearestPlaceName(cellCentre(deepest))}`, detail: `${card.floodedBuildings.toLocaleString('en-GB')} buildings in the flood extent; ${card.closedRoadKm} km of road closed.` });
  if (card.hospitalAccessPercent < 90) out.push({ id: 'access', kind: 'access', severity: card.hospitalAccessPercent < 75 ? 'critical' : 'warning', at: getPlace('lgi')!.at, title: `Ambulance cover down to ${card.hospitalAccessPercent}%`, detail: 'Share of the core an ambulance reaches from A&E within 8 minutes.' });
  return out;
}

function agentNotes(model: Model, card: Scorecard, hotspots: Hotspot[]): AgentNote[] {
  const s = model.s;
  const notes: AgentNote[] = [];
  const traffic = hotspots.filter((h) => h.kind === 'traffic');
  notes.push(traffic.length
    ? { agent: 'transport', severity: traffic[0].severity === 'critical' ? 'critical' : 'warning', message: `${traffic[0].title}. ${card.congestedRoadKm} km congested; average trip delay ${card.averageDelayPercent}%.${hasIntervention(s, 'bus-lane') ? ' Bus priority active.' : ''}` }
    : { agent: 'transport', severity: 'info', message: `Network flowing at ${clock(s.minute)}. Average trip delay ${card.averageDelayPercent}%.` });
  const crowd = hotspots.find((h) => h.kind === 'crowd');
  const live = model.events.filter((e) => e.active);
  notes.push(crowd && crowd.severity !== 'watch'
    ? { agent: 'emergency', severity: crowd.severity === 'critical' ? 'critical' : 'warning', message: `${crowd.title}: ${crowd.detail} Stewarding and one-way pedestrian flows recommended.` }
    : { agent: 'emergency', severity: 'info', message: live.length ? `${live.length} active event${live.length > 1 ? 's' : ''}; crowd levels manageable.` : 'No major crowd risks.' });
  notes.push({ agent: 'healthcare', severity: card.hospitalAccessPercent < 75 ? 'critical' : card.hospitalAccessPercent < 90 ? 'warning' : 'info', message: `Ambulances reach ${card.hospitalAccessPercent}% of the core within 8 minutes from LGI and St James's.` });
  const flooding = card.floodedBuildings > 0;
  notes.push(flooding
    ? { agent: 'energy', severity: card.floodedBuildings > 400 ? 'critical' : 'warning', message: `${card.floodedBuildings.toLocaleString('en-GB')} buildings in flood water. Isolate riverside supplies before water reaches switchgear.` }
    : { agent: 'energy', severity: 'info', message: 'No flood risk to power supplies.' });
  notes.push(flooding
    ? { agent: 'water', severity: card.peopleInFloodZone > 2000 ? 'critical' : 'warning', message: `${card.peopleInFloodZone.toLocaleString('en-GB')} people in the flood extent. Deploy pumps and sandbag the lowest streets.${hasIntervention(s, 'flood-wall') ? ' City-centre defences holding.' : ''}` }
    : { agent: 'water', severity: 'info', message: 'River Aire within normal levels.' });
  return notes;
}

/** Full city picture for a scenario: heat grids, congestion, closures, hotspots, scorecard and agent notes. */
export function snapshot(s: Scenario): Snapshot {
  const { drawn, net } = cache();
  const model = simulate(s);
  const card = score(model);
  const hotspots = findHotspots(model, card);
  const closed: number[] = [];
  drawn.forEach((e, i) => { if (model.c.closedVehicle[e] || model.c.closedAll[e]) closed.push(i); });
  return {
    scenario: s, grid: GRID,
    people: Array.from(model.people, (v) => Math.round(v)),
    vehicles: Array.from(model.vehicles, (v) => Math.round(v * 10) / 10),
    flood: Array.from(model.flood),
    congestion: drawn.map((e) => Math.round(model.ratio[e] * 100) / 100),
    closed, hotspots, scorecard: card, agents: agentNotes(model, card, hotspots),
    dataSource: net.source === 'openstreetmap' && loadLandUse().source === 'openstreetmap' ? 'openstreetmap' : 'schematic',
  };
}

// ---------------------------------------------------------------------------
// Routing between places

export function resolveLocation(input: string | LonLat): { name: string; at: LonLat } | undefined {
  if (Array.isArray(input)) return { name: nearestPlaceName(input), at: input };
  const place = getPlace(input) ?? resolvePlace(input);
  return place && { name: place.name, at: place.at };
}

export function planRoute(s: Scenario, fromInput: string | LonLat, toInput: string | LonLat, mode: Mode): RouteResult {
  const from = resolveLocation(fromInput);
  const to = resolveLocation(toInput);
  if (!from || !to) throw new Error(`Unknown place: ${!from ? String(fromInput) : String(toInput)}.`);
  const { net } = cache();
  const model = simulate(s);
  const ff = freeFlow(net);
  const naiveFree = routeBetween(net, from.at, to.at, mode, ff).path;
  const smartPath = routeBetween(net, from.at, to.at, mode, model.c).path;
  if (!naiveFree) throw new Error(`No ${mode} route between ${from.name} and ${to.name}.`);
  const naiveLive = retime(net, naiveFree, mode, model.c);
  const smartLive = smartPath ? retime(net, smartPath, mode, model.c).minutes : Infinity;
  const smart = smartPath ? toLeg(net, smartPath, mode, smartLive) : toLeg(net, naiveFree, mode, naiveLive.minutes);
  const naive = toLeg(net, naiveFree, mode, naiveLive.minutes);
  const avoided = [...new Set(naive.streets.filter((x) => !smart.streets.includes(x)))].slice(0, 4);
  const blockedNames = [...new Set(naiveLive.blocked.map((e) => net.names[net.edgeName[e]]).filter(Boolean))];
  const saved = Math.max(0, Math.round((naive.minutes - smart.minutes) * 10) / 10);
  const reasons: string[] = [];
  if (blockedNames.length) reasons.push(`the usual route is blocked on ${blockedNames.slice(0, 2).join(' and ')}`);
  const phrase = (e: ScenarioEvent) => (e.kind === 'roadworks' ? `roadworks on ${e.street}` : e.kind === 'match-day' ? 'match at Elland Road' : e.kind === 'concert' ? 'arena concert'
    : e.kind === 'flood' ? 'River Aire flood' : e.kind === 'open-day' ? 'University open day' : 'Christmas market');
  const live = model.events.filter((e) => e.active).map((e) => phrase(e.event));
  if (live.length) reasons.push(`it accounts for the ${[...new Set(live)].join(' and the ')}`);
  const explanation = saved >= 1
    ? `Take ${smart.streets.slice(0, 3).join(', ') || 'the suggested route'}: ${smart.minutes} min instead of ${naive.minutes} min on the usual route${avoided.length ? `, avoiding ${avoided.slice(0, 2).join(' and ')}` : ''}. ${reasons.length ? `This is because ${reasons.join(', and ')}.` : ''}`.trim()
    : `The usual route is still the best: about ${smart.minutes} min via ${smart.streets.slice(0, 3).join(', ') || 'local streets'}.`;
  return { from: from.name, to: to.name, mode, smart, naive, minutesSaved: saved, avoided, explanation };
}

// ---------------------------------------------------------------------------
// What-if suggestions: each suggestion is measured by re-running the model.

export interface Suggestion { kind: InterventionKind; label: string; description: string; before: Scorecard; after: Scorecard; benefit: string; gains: number }

export function suggestInterventions(s: Scenario): Suggestion[] {
  const kinds = new Set(s.events.map((e) => e.kind));
  const before = snapshot(s).scorecard;
  const out: Suggestion[] = [];
  for (const [kind, info] of Object.entries(INTERVENTIONS) as [InterventionKind, (typeof INTERVENTIONS)[InterventionKind]][]) {
    if (hasIntervention(s, kind) || !info.appliesTo.some((k) => kinds.has(k))) continue;
    const after = snapshot({ ...s, interventions: [...s.interventions, { id: kind, kind }] }).scorecard;
    const parts: string[] = [];
    if (before.floodedBuildings - after.floodedBuildings > 0) parts.push(`${(before.floodedBuildings - after.floodedBuildings).toLocaleString('en-GB')} fewer buildings flooded`);
    if (before.averageDelayPercent - after.averageDelayPercent >= 1) parts.push(`trip delay ${before.averageDelayPercent}% → ${after.averageDelayPercent}%`);
    if (before.congestedRoadKm - after.congestedRoadKm >= 0.2) parts.push(`${(before.congestedRoadKm - after.congestedRoadKm).toFixed(1)} km less congestion`);
    if (before.peakCrowdPerHectare - after.peakCrowdPerHectare >= 50) parts.push(`peak crowd ${before.peakCrowdPerHectare.toLocaleString('en-GB')} → ${after.peakCrowdPerHectare.toLocaleString('en-GB')} per ha`);
    if (after.hospitalAccessPercent - before.hospitalAccessPercent >= 1) parts.push(`ambulance cover ${before.hospitalAccessPercent}% → ${after.hospitalAccessPercent}%`);
    if (before.co2TonnesPerHour - after.co2TonnesPerHour >= 0.1) parts.push(`${(before.co2TonnesPerHour - after.co2TonnesPerHour).toFixed(1)} t CO₂/h saved`);
    out.push({ kind, label: info.label, description: info.description, before, after, gains: parts.length, benefit: parts.length ? parts.join(' · ') : 'Little measurable effect at this time.' });
  }
  return out.sort((a, b) => b.gains - a.gains);
}

/** All street names in the loaded network. */
export function networkStreetNames(): string[] {
  return cache().net.names.filter(Boolean);
}

/** Canonical street name in the network matching the input (case-insensitive, then partial). */
export function findStreet(input: string): string | undefined {
  const { net } = cache();
  const q = input.trim().toLowerCase();
  if (!q) return undefined;
  const names = net.names.filter(Boolean);
  return names.find((n) => n.toLowerCase() === q) ?? names.find((n) => n.toLowerCase() === `the ${q}`)
    ?? names.filter((n) => n.toLowerCase().includes(q)).sort((a, b) => a.length - b.length)[0];
}
