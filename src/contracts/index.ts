/** CITYZERO simulation contract v1. All time is logical; no wall-clock fields. */
export const CONTRACT_VERSION = "1.0" as const;

export const RUNTIME_AGENT_KINDS = [
  "emergency", "transport", "energy", "healthcare", "water",
] as const;
export type RuntimeAgentKind = (typeof RUNTIME_AGENT_KINDS)[number];
export type AgentKind = RuntimeAgentKind;

export const ACTION_KINDS = [
  "dispatch", "reroute", "restore_power", "restore_water", "clear_road",
  "evacuate", "deploy_pump",
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];
/** 1 is highest priority, 3 is lowest. */
export type Priority = 1 | 2 | 3;
/** 1 is critical, 2 is moderate, 3 is minor (same ordering as priority). */
export type FloodSeverity = 1 | 2 | 3;
export type SimulationStatus = "ready" | "running" | "paused";
export type InfrastructureStatus = "operational" | "degraded" | "offline" | "recovering";
export type RoadStatus = "open" | "restricted" | "blocked";
export type FacilityKind = "hospital" | "substation" | "pump";
export type ResourceKind = "ambulance" | "response_team" | "repair_crew" | "pump_crew";

/** Synthetic map coordinates in a 1000 x 700 view box; not geographic data. */
export interface Point { x: number; y: number }

export interface District {
  id: string;
  name: string;
  position: Point;
  polygon: Point[];
  population: number;
  evacuated: number;
  /** Flood severity and service availability are percentages, 0..100. */
  floodLevel: number;
  power: number;
  water: number;
  healthcare: number;
}

export interface Road {
  id: string;
  name: string;
  fromDistrictId: string;
  toDistrictId: string;
  points: Point[];
  status: RoadStatus;
  /** Vehicles per tick, current demand in vehicles per tick, logical travel ticks. */
  capacity: number;
  load: number;
  travelTime: number;
  /** 0..100; distinct from physical closure status. */
  congestion: number;
}

export interface Facility {
  id: string;
  name: string;
  kind: FacilityKind;
  districtId: string;
  position: Point;
  status: InfrastructureStatus;
  /** 0..100. Capacity/load units: hospital beds, substation MW, pump ML/day. */
  health: number;
  capacity: number;
  load: number;
  /** IDs of upstream facilities; references must resolve within this run. */
  dependencyIds: string[];
}

/** Each resource is one indivisible dispatchable unit. */
export interface CityResource {
  id: string;
  name: string;
  kind: ResourceKind;
  districtId: string;
  status: "available" | "deployed";
  assignedTo: string | null;
  releaseTick: number | null;
}
export type Resource = CityResource;

export interface Incident {
  id: string;
  kind: "flood";
  /** Engine-created floods identify their initiating wave; optional for legacy snapshots. */
  waveId?: string;
  districtId: string;
  severity: FloodSeverity;
  startedAtTick: number;
  status: "active" | "contained" | "resolved";
  description: string;
  affectedIds: string[];
}

export interface SimulationEvent {
  id: string;
  tick: number;
  type: "system" | "incident" | "infrastructure" | "action" | "resource";
  severity: "info" | "warning" | "critical" | "success";
  message: string;
  entityIds: string[];
  actionId?: string;
  agentId?: RuntimeAgentKind;
}

export interface AgentDependency {
  agentId: RuntimeAgentKind;
  reason: string;
}

/** A proposal is untrusted input, not a committed city-state change. */
export interface ActionProposal {
  id: string;
  runId: string;
  expectedRevision: number;
  agentId: RuntimeAgentKind;
  kind: ActionKind;
  targetId: string;
  /** Unique resource unit IDs; [] is valid for actions not requiring a unit. */
  resourceIds: string[];
  priority: Priority;
  reason: string;
  expectedImpact: string;
  /** Real source references for a mapped target; never permission to mutate GIS. */
  sourceFeatureIds?: string[];
}

export interface AgentReport {
  agentId: RuntimeAgentKind;
  tick: number;
  observations: string[];
  dependencies: AgentDependency[];
  proposals: ActionProposal[];
  summary: string;
}

export interface AgentActivity {
  id: string;
  agentId: RuntimeAgentKind;
  tick: number;
  status: "observing" | "proposed" | "applied" | "rejected" | "idle";
  message: string;
  dependencies: RuntimeAgentKind[];
  priority: Priority;
  actionId?: string;
}

export type ActionOutcomeCode =
  | "APPLIED" | "INVALID_ACTION" | "STALE_REVISION" | "WRONG_RUN"
  | "DUPLICATE_ID" | "RESOURCE_UNAVAILABLE" | "CONFLICT"
  | "TARGET_UNAVAILABLE" | "PRECONDITION_FAILED";

export interface ActionOutcome {
  id: string;
  actionId: string;
  agentId: RuntimeAgentKind;
  targetId: string;
  resourceIds: string[];
  status: "applied" | "rejected";
  code: ActionOutcomeCode;
  message: string;
  tick: number;
  /** Authoritative revision after the action batch, not a client-side guess. */
  revision: number;
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  version: "1.0";
  mapWidth: number;
  mapHeight: number;
}

export const MOBILITY_SCENARIO_IDS = [
  "university-induction", "otley-run", "leeds-united-matchday", "arena-event",
] as const;
export type MobilityScenarioId = (typeof MOBILITY_SCENARIO_IDS)[number];

/** Mode-separated demand on the synthetic district corridors, not observed counts. */
export interface MobilityFlow {
  roadId: string;
  baselineVehicleDemandPerTick: number;
  vehicleDemandPerTick: number;
  /** Signed persistent per-link route-plan allocation offset. */
  vehicleRoutingAdjustmentPerTick?: number;
  /** Actual current load after capacity, closures and validated actions. */
  vehicleServedPerTick: number;
  vehicleCapacityPerTick: number;
  vehicleCongestion: number;
  pedestrianDemandPerTick: number;
  pedestrianServedPerTick: number;
  pedestrianUnservedPerTick: number;
  pedestrianCapacityPerTick: number;
  pedestrianCongestion: number;
}

export interface MobilityState {
  scenarioId: MobilityScenarioId | null;
  startedAtTick: number | null;
  assessedAtTick: number;
  phase: string;
  provenance: "synthetic-scenario-estimate";
  flows: MobilityFlow[];
}

export interface CommandRecord {
  id: string;
  fingerprint: string;
  revision: number;
  outcomes: ActionOutcome[];
}

export interface ActionRecord {
  proposal: ActionProposal;
  outcome: ActionOutcome;
}

export interface CityState {
  schemaVersion: typeof CONTRACT_VERSION;
  runId: string;
  seed: number;
  tick: number;
  revision: number;
  status: SimulationStatus;
  scenario: ScenarioDefinition;
  districts: District[];
  roads: Road[];
  facilities: Facility[];
  resources: CityResource[];
  incidents: Incident[];
  events: SimulationEvent[];
  agentActivity: AgentActivity[];
  agentReports: AgentReport[];
  actionOutcomes: ActionOutcome[];
  commandRecords: CommandRecord[];
  actionRecords: ActionRecord[];
  /** Synthetic mode-separated demand on the coarse simulation corridors. */
  mobility?: MobilityState;
  /** Optional, bounded, source-derived index; operational behaviour remains synthetic. */
  geography?: GeographicContext;
}

export type LngLat = [number, number];
export interface GeographicResponseZone {
  simulationDistrictId: string;
  name: string;
  label: "synthetic response zone";
  anchor: LngLat;
  polygon: LngLat[];
  /** Synthetic river-buffer intersection; not a surveyed/live flood extent. */
  floodPolygons?: LngLat[][];
}
export interface GeographicRoadLink {
  simulationRoadId: string;
  sourceFeatureIds: string[];
  coverage: "mapped" | "unknown";
  /** Actual source linework, bounded to at most 16 source segments per aggregate. */
  geometry: LngLat[][];
}
export interface GeographicFacilityLink {
  simulationFacilityId: string;
  sourceFeatureId?: string;
  name?: string;
  position: LngLat;
  verified: boolean;
  isSimulated: boolean;
}
export interface GeographicContext {
  mode: "leeds";
  dataVersion: string;
  coverageBounds: [number, number, number, number];
  responseZones: GeographicResponseZone[];
  roadLinks: GeographicRoadLink[];
  facilityLinks: GeographicFacilityLink[];
}

export interface CommandContext {
  id: string;
  runId: string;
  expectedRevision: number;
}

export type SimulationCommand = CommandContext & (
  | { type: "start" }
  | { type: "pause" }
  | { type: "step"; ticks?: number }
  | { type: "flood"; districtId: string; severity: FloodSeverity }
  /** Fixed, versioned simultaneous infrastructure crisis; no caller-defined effects. */
  | { type: "cascade" }
  | { type: "enable_leeds" }
  | { type: "set_mobility_scenario"; scenarioId: MobilityScenarioId | null }
  | { type: "coordinate" }
  | { type: "recover" }
  | { type: "reset"; seed: number }
);
export type CommandRequest = SimulationCommand;

export interface SnapshotResponse {
  ok: true;
  state: CityState;
  /** Outcomes from this request; full history is in state.actionOutcomes. */
  outcomes: ActionOutcome[];
}
export interface SimulationErrorResponse {
  ok: false;
  error: { code: string; message: string; issues?: string[] };
  /** A fresh snapshot may accompany a stale-context error. */
  state?: CityState;
}
export type SimulationApiResponse = SnapshotResponse | SimulationErrorResponse;

/** Pure engine output; the application boundary turns this into the API envelope. */
export interface SimulationResult {
  state: CityState;
  outcomes: ActionOutcome[];
  error?: { code: string; message: string; issues?: string[] };
}

export type ValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; issues: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9._:-]{1,160}$/.test(value);
const isRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const isPriority = (value: unknown): value is Priority => value === 1 || value === 2 || value === 3;
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 1000;

function contextIssues(value: Record<string, unknown>): string[] {
  const issues: string[] = [];
  if (!isId(value.id)) issues.push("id must be a nonempty identifier (max 160 characters)");
  if (!isId(value.runId)) issues.push("runId must be a nonempty identifier (max 160 characters)");
  if (!isRevision(value.expectedRevision)) issues.push("expectedRevision must be a nonnegative safe integer");
  return issues;
}

/** Structural validation only. Simulation must separately enforce domain legality. */
export function validateActionProposal(value: unknown): ValidationResult<ActionProposal> {
  if (!isRecord(value)) return { valid: false, issues: ["action must be an object"] };
  const issues = contextIssues(value);
  const fields = new Set([
    "id", "runId", "expectedRevision", "agentId", "kind", "targetId",
    "resourceIds", "priority", "reason", "expectedImpact", "sourceFeatureIds",
  ]);
  if (Object.keys(value).some((key) => !fields.has(key))) issues.push("action contains unknown fields");
  if (!RUNTIME_AGENT_KINDS.includes(value.agentId as RuntimeAgentKind)) issues.push("agentId is not a known runtime agent");
  if (!ACTION_KINDS.includes(value.kind as ActionKind)) issues.push("kind is not an allowed action");
  if (!isId(value.targetId)) issues.push("targetId must be a nonempty identifier");
  if (!Array.isArray(value.resourceIds) || value.resourceIds.length > 20 || !Array.from(value.resourceIds).every(isId)) {
    issues.push("resourceIds must contain at most 20 valid resource identifiers");
  } else if (new Set(value.resourceIds).size !== value.resourceIds.length) {
    issues.push("resourceIds must be unique");
  }
  if (!isPriority(value.priority)) issues.push("priority must be 1, 2 or 3");
  if (value.sourceFeatureIds !== undefined && (!Array.isArray(value.sourceFeatureIds)
    || value.sourceFeatureIds.length > 16
    || !Array.from(value.sourceFeatureIds).every((id) => typeof id === "string" && /^[A-Za-z0-9._:/-]{1,160}$/.test(id))
    || new Set(value.sourceFeatureIds).size !== value.sourceFeatureIds.length)) {
    issues.push("sourceFeatureIds must contain at most 16 unique source identifiers");
  }
  if (!isText(value.reason)) issues.push("reason must contain 1..1000 characters");
  if (!isText(value.expectedImpact)) issues.push("expectedImpact must contain 1..1000 characters");
  return issues.length ? { valid: false, issues } : { valid: true, value: value as unknown as ActionProposal };
}

export function isActionProposal(value: unknown): value is ActionProposal {
  return validateActionProposal(value).valid;
}

/** Validates API request shape; it never mutates state or authorises an action. */
export function validateSimulationCommand(value: unknown): ValidationResult<SimulationCommand> {
  if (!isRecord(value)) return { valid: false, issues: ["command must be an object"] };
  const issues = contextIssues(value);
  const fields = new Set(["id", "runId", "expectedRevision", "type"]);
  switch (value.type) {
    case "start": case "pause": case "coordinate": case "recover": case "cascade": case "enable_leeds": break;
    case "set_mobility_scenario":
      fields.add("scenarioId");
      if (value.scenarioId !== null && !MOBILITY_SCENARIO_IDS.includes(value.scenarioId as MobilityScenarioId)) {
        issues.push("scenarioId must be a supported mobility scenario or null");
      }
      break;
    case "step":
      fields.add("ticks");
      if (value.ticks !== undefined && (!isRevision(value.ticks) || value.ticks < 1 || value.ticks > 100)) {
        issues.push("ticks must be an integer from 1 to 100");
      }
      break;
    case "flood":
      fields.add("districtId"); fields.add("severity");
      if (!isId(value.districtId)) issues.push("districtId must be a nonempty identifier");
      if (!isPriority(value.severity)) issues.push("severity must be 1, 2 or 3");
      break;
    case "reset":
      fields.add("seed");
      if (!isRevision(value.seed) || value.seed > 0xffffffff) issues.push("seed must be an unsigned 32-bit integer");
      break;
    default: issues.push("type is not a supported simulation command");
  }
  if (Object.keys(value).some((key) => !fields.has(key))) issues.push("command contains unknown fields");
  return issues.length ? { valid: false, issues } : { valid: true, value: value as unknown as SimulationCommand };
}
