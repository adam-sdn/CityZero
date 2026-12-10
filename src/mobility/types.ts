import type { LonLat } from '../leeds/geo';

/** Travel modes the router supports. */
export const MODES = ['drive', 'bus', 'cycle', 'walk', 'step-free', 'emergency'] as const;
export type Mode = (typeof MODES)[number];

export const EVENT_KINDS = ['open-day', 'match-day', 'roadworks', 'concert', 'christmas-market', 'flood'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const INTERVENTION_KINDS = ['flood-wall', 'park-and-ride', 'staggered-exit', 'bus-lane', 'diversion-signs'] as const;
export type InterventionKind = (typeof INTERVENTION_KINDS)[number];

export const DAYS = ['weekday', 'saturday', 'sunday'] as const;
export type DayType = (typeof DAYS)[number];

/** Something happening in Leeds that changes demand (people, vehicles) or capacity (roads). */
export interface ScenarioEvent {
  id: string;
  kind: EventKind;
  /** Place id from src/leeds/places.ts where the event is centred. */
  placeId: string;
  /** Minutes after midnight. `end` may exceed 1440 for events past midnight. */
  start: number;
  end: number;
  /** 1 = small, 2 = typical, 3 = major. */
  intensity: 1 | 2 | 3;
  /** Roadworks only: the street name to restrict (matched against the network). */
  street?: string;
}

export interface Intervention {
  id: string;
  kind: InterventionKind;
}

export interface Scenario {
  /** Minutes after midnight, 0–1439. */
  minute: number;
  day: DayType;
  events: ScenarioEvent[];
  interventions: Intervention[];
}

export interface GridSpec {
  west: number;
  south: number;
  /** Cell size in degrees. */
  dLon: number;
  dLat: number;
  cols: number;
  rows: number;
  cellMetres: number;
}

export interface Hotspot {
  id: string;
  kind: 'crowd' | 'traffic' | 'flood' | 'access';
  severity: 'watch' | 'warning' | 'critical';
  at: LonLat;
  title: string;
  detail: string;
}

export interface Scorecard {
  peopleInCore: number;
  peakCrowdPerHectare: number;
  congestedRoadKm: number;
  closedRoadKm: number;
  averageDelayPercent: number;
  /** Share of core grid cells an ambulance reaches from the nearest A&E within 8 minutes. */
  hospitalAccessPercent: number;
  floodedBuildings: number;
  peopleInFloodZone: number;
  co2TonnesPerHour: number;
}

export type AgentId = 'transport' | 'emergency' | 'healthcare' | 'energy' | 'water';

export interface AgentNote {
  agent: AgentId;
  severity: 'info' | 'warning' | 'critical';
  message: string;
}

export interface Snapshot {
  scenario: Scenario;
  grid: GridSpec;
  /** People per cell, row-major from the south-west corner. */
  people: number[];
  /** Vehicles per cell (moving or queuing), row-major. */
  vehicles: number[];
  /** Flood depth per cell in metres (0 = dry), row-major. */
  flood: number[];
  /** Congestion 0–1+ for drawn road edges, aligned with NetworkView.edges. */
  congestion: number[];
  /** Indexes into NetworkView.edges that are closed to vehicles. */
  closed: number[];
  hotspots: Hotspot[];
  scorecard: Scorecard;
  agents: AgentNote[];
  dataSource: 'openstreetmap' | 'schematic';
}

export interface RouteLeg {
  mode: Mode;
  path: LonLat[];
  metres: number;
  minutes: number;
  /** Street names in travel order, de-duplicated. */
  streets: string[];
}

export interface RouteResult {
  from: string;
  to: string;
  mode: Mode;
  /** Route chosen with live conditions (closures, congestion, crowds, flood). */
  smart: RouteLeg;
  /** What a free-flow sat-nav would pick, re-timed under live conditions. */
  naive: RouteLeg;
  /** Minutes saved by the smart route compared with the naive one under live conditions. */
  minutesSaved: number;
  avoided: string[];
  explanation: string;
}

/** Lightweight drawable network sent to the browser. */
export interface NetworkView {
  attribution: string;
  dataSource: 'openstreetmap' | 'schematic';
  /** Drawable vehicle roads: [class index, path]. */
  edges: { cls: number; name: string; path: LonLat[] }[];
  classes: string[];
}
