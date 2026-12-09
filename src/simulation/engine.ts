import {
  RUNTIME_AGENT_KINDS,
  validateActionProposal,
  validateSimulationCommand,
  type ActionKind,
  type ActionOutcome,
  type ActionOutcomeCode,
  type ActionProposal,
  type CityState,
  type Facility,
  type InfrastructureStatus,
  type Priority,
  type ResourceKind,
  type Road,
  type RuntimeAgentKind,
  type SimulationCommand,
  type SimulationEvent,
  type SimulationResult,
} from "../contracts";
import { clamp, rounded } from "./determinism";
import { FLOOD_NEIGHBOURS } from "./scenario-data";
import { CASCADE_SCENARIO, CASCADE_SOURCES, createCity } from "./scenario";
import { attachLeedsGeography, validateGeographicAction } from "../geospatial";
import { refreshMobility } from "./mobility";

const CAPABILITIES: Record<RuntimeAgentKind, readonly ActionKind[]> = {
  emergency: ["evacuate"],
  transport: ["reroute", "clear_road"],
  energy: ["restore_power"],
  healthcare: ["dispatch"],
  water: ["restore_water", "deploy_pump"],
};
const REQUIRED_RESOURCE: Partial<Record<ActionKind, ResourceKind>> = {
  evacuate: "response_team",
  dispatch: "ambulance",
  clear_road: "repair_crew",
  restore_power: "repair_crew",
  restore_water: "pump_crew",
  deploy_pump: "pump_crew",
};
const NORTH_DISTRICTS = new Set(["northbank", "old-town", "civic-centre"]);

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function effectiveRoadCapacity(road: Road): number {
  return road.capacity * (road.status === "restricted" ? 0.45 : 1);
}

function fingerprintAction(action: ActionProposal): string {
  return JSON.stringify([action.id, action.runId, action.expectedRevision, action.agentId, action.kind, action.targetId, [...action.resourceIds].sort(), action.priority, action.reason, action.expectedImpact, [...(action.sourceFeatureIds ?? [])].sort()]);
}

function fingerprintCommand(command: SimulationCommand): string {
  const detail = command.type === "flood" ? [command.districtId, command.severity]
    : command.type === "step" ? [command.ticks ?? 1]
      : command.type === "set_mobility_scenario" ? [command.scenarioId]
      : command.type === "reset" ? [command.seed] : [];
  return JSON.stringify([command.id, command.runId, command.expectedRevision, command.type, ...detail]);
}

function hash(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) result = Math.imul(result ^ value.charCodeAt(index), 16777619);
  return (result >>> 0).toString(36);
}

function addEvent(state: CityState, type: SimulationEvent["type"], severity: SimulationEvent["severity"], message: string, entityIds: string[] = [], action?: ActionProposal): void {
  // Application-owned failures may have a different identifier format. Never
  // restart the numeric sequence merely because the last event is not ours.
  const sequence = state.events.reduce((highest, event) => {
    const suffix = /^event-(\d+)$/.exec(event.id)?.[1];
    const value = suffix === undefined ? 0 : Number(suffix);
    return Number.isSafeInteger(value) ? Math.max(highest, value) : highest;
  }, 0);
  state.events.push({
    id: `event-${sequence + 1}`, tick: state.tick, type, severity, message, entityIds,
    ...(action ? { actionId: action.id, agentId: action.agentId } : {}),
  });
  state.events = state.events.slice(-300);
}

function severityForFlood(level: number): Priority {
  return level >= 70 ? 1 : level >= 40 ? 2 : 3;
}

function recentlyApplied(state: CityState, kind: ActionKind, targetId: string): boolean {
  return state.actionRecords.some((record) => record.proposal.kind === kind && record.proposal.targetId === targetId && record.outcome.status === "applied" && state.tick - record.outcome.tick <= 3);
}

function districtFlood(state: CityState, districtId: string): number {
  return state.districts.find((district) => district.id === districtId)?.floodLevel ?? 0;
}

function availability(status: InfrastructureStatus): number {
  return status === "operational" ? 100 : status === "recovering" ? 80 : status === "degraded" ? 50 : 0;
}

function ownStatus(state: CityState, facility: Facility): InfrastructureStatus {
  if (facility.health <= 20) return "offline";
  const restoration = facility.kind === "substation" ? "restore_power" : "restore_water";
  if (recentlyApplied(state, restoration, facility.id)) return "recovering";
  if (facility.health < 65 || districtFlood(state, facility.districtId) >= 45) return "degraded";
  if (facility.health < 100) return "recovering";
  return "operational";
}

/** Recompute all dependent read-model values in a fixed, bounded order. */
function refreshInfrastructure(state: CityState, damage: boolean = false): void {
  const previousStatuses = new Map(state.facilities.map((facility) => [facility.id, facility.status]));
  const hadFlood = state.incidents.length > 0;
  for (const facility of state.facilities) {
    const activeFlood = state.incidents.some((incident) => incident.districtId === facility.districtId && incident.status === "active");
    const flood = districtFlood(state, facility.districtId);
    const protectedFromDamage = recentlyApplied(state, facility.kind === "substation" ? "restore_power" : "restore_water", facility.id);
    if (damage && activeFlood && flood >= 40 && !protectedFromDamage) {
      facility.health = clamp(rounded(facility.health - Math.max(4, flood / 10)), 0, 100);
    } else if (damage && hadFlood && !activeFlood && facility.health < 100) {
      facility.health = clamp(facility.health + 10, 0, 100);
    }
    facility.status = ownStatus(state, facility);
  }

  // Substations have no dependencies. Hospitals have emergency backup at 50%;
  // pumps cannot provide water without their upstream electricity supply.
  for (const facility of state.facilities.filter((item) => item.kind !== "substation")) {
    const missingPower = facility.dependencyIds.some((id) => state.facilities.find((item) => item.id === id)?.status === "offline");
    if (missingPower && facility.status !== "offline") facility.status = facility.kind === "hospital" ? "degraded" : "offline";
    if (facility.kind === "hospital" && damage) {
      const pressure = state.incidents.filter((incident) => incident.status === "active").length;
      facility.load = clamp(facility.load + pressure * 2, 0, facility.capacity);
    }
  }

  for (const road of state.roads) {
    const flood = Math.max(districtFlood(state, road.fromDistrictId), districtFlood(state, road.toDistrictId));
    const protectedRoad = recentlyApplied(state, "clear_road", road.id) && flood < 80;
    const previous = road.status;
    road.status = protectedRoad ? (flood >= 25 ? "restricted" : "open") : flood >= 50 ? "blocked" : flood >= 25 ? "restricted" : "open";
    if (road.status === "blocked") road.load = 0;
    else if (damage) road.load = clamp(rounded(road.load * 0.94 + road.capacity * 0.06), 0, road.capacity);
    const effectiveCapacity = road.capacity * (road.status === "restricted" ? 0.45 : 1);
    road.congestion = road.status === "blocked" ? 100 : rounded(clamp((road.load / effectiveCapacity) * 100, 0, 100));
    const from = state.districts.find((district) => district.id === road.fromDistrictId)!;
    const to = state.districts.find((district) => district.id === road.toDistrictId)!;
    const baseTicks = Math.max(1, Math.ceil(Math.hypot(to.position.x - from.position.x, to.position.y - from.position.y) / 180));
    road.travelTime = road.status === "blocked" ? baseTicks * 4 : Math.ceil(baseTicks * (1 + road.congestion / 100));
    if (previous !== road.status) addEvent(state, "infrastructure", road.status === "blocked" ? "warning" : "info", `${road.name} is ${road.status}${road.status === "blocked" ? " by floodwater" : " as conditions change"}.`, [road.id, road.fromDistrictId, road.toDistrictId]);
  }

  for (const district of state.districts) {
    const north = NORTH_DISTRICTS.has(district.id);
    const power = state.facilities.find((facility) => facility.id === (north ? "substation-north" : "substation-south"))!;
    const pump = state.facilities.find((facility) => facility.id === (north ? "pump-north" : "pump-south"))!;
    const hospital = state.facilities.find((facility) => facility.id === (north ? "hospital-central" : "hospital-south"))!;
    const localFactor = 1 - district.floodLevel / 250;
    district.power = rounded(clamp(availability(power.status) * localFactor, 0, 100));
    district.water = rounded(clamp(availability(pump.status) * localFactor, 0, 100));
    const demandFactor = hospital.load >= hospital.capacity * 0.85 ? 0.75 : 1;
    district.healthcare = rounded(clamp(availability(hospital.status) * localFactor * demandFactor, 0, 100));
  }

  for (const facility of state.facilities) {
    if (previousStatuses.get(facility.id) !== facility.status) {
      const dependency = facility.dependencyIds.find((id) => state.facilities.find((upstream) => upstream.id === id)?.status === "offline");
      addEvent(state, "infrastructure", facility.status === "offline" ? "critical" : facility.status === "operational" ? "success" : "warning", `${facility.name} is ${facility.status}${dependency ? " because its upstream substation is offline" : facility.status === "operational" ? " after restoration" : " under current flood and repair conditions"}.`, [facility.id, ...facility.dependencyIds]);
    }
  }
  for (const incident of state.incidents.filter((item) => item.status !== "resolved")) {
    incident.severity = severityForFlood(districtFlood(state, incident.districtId));
    const ownFacilities = state.facilities.filter((facility) => facility.districtId === incident.districtId).map((facility) => facility.id);
    const dependentFacilities = state.facilities.filter((facility) => facility.dependencyIds.some((id) => ownFacilities.includes(id))).map((facility) => facility.id);
    incident.affectedIds = [incident.districtId, ...state.roads.filter((road) => road.fromDistrictId === incident.districtId || road.toDistrictId === incident.districtId).map((road) => road.id), ...ownFacilities, ...dependentFacilities];
  }
}

function incidentWaveId(incident: CityState["incidents"][number]): string {
  return incident.waveId ?? `legacy-${incident.id}`;
}

function createFlood(state: CityState, districtId: string, severity: Priority, waveId: string, propagated: boolean = false, level?: number): void {
  const district = state.districts.find((item) => item.id === districtId)!;
  district.floodLevel = clamp(Math.max(district.floodLevel, level ?? (severity === 1 ? 78 : severity === 2 ? 57 : 36)), 0, 100);
  const existing = state.incidents.find((incident) => incident.districtId === districtId && incident.status !== "resolved");
  if (existing) {
    const reopened = existing.status !== "active" || incidentWaveId(existing) !== waveId;
    existing.status = "active";
    existing.waveId = waveId;
    existing.severity = severityForFlood(district.floodLevel);
    if (!propagated || reopened) existing.startedAtTick = state.tick;
    if (reopened) {
      existing.description = `A new flood wave ${propagated ? "has reached" : "was triggered in"} ${district.name}.`;
      addEvent(state, "incident", severity === 1 ? "critical" : "warning", `A new flood wave ${propagated ? "reaches" : "was triggered in"} ${district.name} (${rounded(district.floodLevel)}% severity).`, [districtId, existing.id]);
    }
  } else {
    state.incidents.push({
      id: `incident-${state.incidents.length + 1}`, kind: "flood", waveId, districtId,
      severity: severityForFlood(district.floodLevel), startedAtTick: state.tick,
      status: "active", description: `${propagated ? "Floodwater has spread into" : "River flooding in"} ${district.name}.`, affectedIds: [districtId],
    });
    addEvent(state, "incident", severity === 1 ? "critical" : "warning", `${propagated ? "Floodwater spreads into" : "Flood incident declared in"} ${district.name} (${rounded(district.floodLevel)}% severity).`, [districtId]);
  }
  // Immediate inundation can disable a substation even before the next tick.
  if (!propagated && district.floodLevel >= 70) {
    for (const facility of state.facilities.filter((item) => item.districtId === districtId)) facility.health = Math.min(facility.health, facility.kind === "substation" ? 18 : 55);
  }
}

function stepTick(state: CityState): void {
  state.tick += 1;
  const before = new Map(state.districts.map((district) => [district.id, district.floodLevel]));
  const activeAtStart = state.incidents.filter((incident) => incident.status === "active").map((incident) => ({ ...incident }));
  for (const district of state.districts) {
    const incident = state.incidents.find((item) => item.districtId === district.id && item.status === "active")
      ?? state.incidents.find((item) => item.districtId === district.id && item.status === "contained");
    if (!incident) continue;
    if (incident.status === "contained") {
      district.floodLevel = Math.max(0, rounded(district.floodLevel - 18));
      if (district.floodLevel === 0) {
        incident.status = "resolved";
        addEvent(state, "incident", "success", `Floodwater has receded in ${district.name}; the incident is resolved.`, [district.id, incident.id]);
      }
    } else {
      district.floodLevel = clamp(rounded(district.floodLevel + (incident.severity === 1 ? 5 : incident.severity === 2 ? 4 : 3)), 0, 100);
    }
  }
  // Each tick reads the pre-tick flood snapshot, so a cascade crosses at most
  // one district boundary per tick and cannot recursively diverge.
  for (const incident of activeAtStart) {
    const sourceLevel = before.get(incident.districtId) ?? 0;
    if (sourceLevel < 55) continue;
    for (const neighbourId of FLOOD_NEIGHBOURS[incident.districtId] ?? []) {
      // The Leeds river model cannot invent inundation outside its source-derived footprint.
      if (state.geography && !state.geography.responseZones.some(zone => zone.simulationDistrictId === neighbourId && zone.floodPolygons?.length)) continue;
      const waveId = incidentWaveId(incident);
      // A district already active under any wave needs no duplicate incident.
      // Containment/recovery protects against this wave, never all future waves.
      const alreadyActive = state.incidents.some((item) => item.districtId === neighbourId && item.status === "active");
      const protectedFromWave = state.incidents.some((item) => item.districtId === neighbourId && incidentWaveId(item) === waveId && (item.status === "contained" || item.status === "resolved"));
      if (alreadyActive || protectedFromWave) continue;
      const spill = rounded(clamp((sourceLevel - 30) * 0.5, 15, 35));
      createFlood(state, neighbourId, severityForFlood(spill), waveId, true, spill);
    }
  }
  for (const resource of state.resources) {
    if (resource.status === "deployed" && resource.releaseTick !== null && resource.releaseTick <= state.tick) {
      resource.status = "available";
      resource.assignedTo = null;
      resource.releaseTick = null;
      addEvent(state, "resource", "info", `${resource.name} completed its assignment and is available in ${state.districts.find((district) => district.id === resource.districtId)?.name ?? resource.districtId}.`, [resource.id, resource.districtId]);
    }
  }
  refreshInfrastructure(state, true);
  refreshMobility(state);
}

function commandError(state: CityState, code: string, message: string, issues?: string[]): SimulationResult {
  return { state, outcomes: [], error: { code, message, ...(issues ? { issues } : {}) } };
}

/** Pure operator-command admission and state transition. */
export function applyCommand(state: CityState, command: SimulationCommand): SimulationResult {
  const validated = validateSimulationCommand(command);
  if (!validated.valid) return commandError(state, "INVALID_COMMAND", "The simulation command is malformed.", validated.issues);
  const value = validated.value;
  const fingerprint = fingerprintCommand(value);
  const previous = state.commandRecords.find((record) => record.id === value.id);
  if (previous) return previous.fingerprint === fingerprint ? { state, outcomes: previous.outcomes } : commandError(state, "DUPLICATE_ID", "This command identity was already used with different content.");
  if (value.runId !== state.runId) return commandError(state, "WRONG_RUN", "The command belongs to a different simulation run.");
  if (value.expectedRevision !== state.revision) return commandError(state, "STALE_REVISION", "The city changed; observe the latest revision before sending this command.");
  if (value.type === "flood" && !state.districts.some((district) => district.id === value.districtId)) return commandError(state, "TARGET_UNAVAILABLE", "The selected district does not exist.");
  if (value.type === "flood" && state.geography && !state.geography.responseZones.some(zone => zone.simulationDistrictId === value.districtId && zone.floodPolygons?.length)) {
    return commandError(state, "PRECONDITION_FAILED", "This response sector has no modelled river/canal flood footprint. Select a covered sector; this model does not simulate other flood mechanisms.");
  }
  if (value.type === "reset") {
    const initial = createCity(value.seed, `city-${value.seed}-reset-${state.revision + 1}-${hash(state.runId)}`);
    const reset = state.geography ? attachLeedsGeography(initial) : initial;
    reset.commandRecords.push({ id: value.id, fingerprint, revision: reset.revision, outcomes: [] });
    addEvent(reset, "system", "success", "A fresh seeded city was created. Decisions from the previous run can no longer apply.");
    return { state: reset, outcomes: [] };
  }
  const next = structuredClone(state);
  next.revision += 1;
  switch (value.type) {
    case "enable_leeds": {
      Object.assign(next, attachLeedsGeography(next));
      if (next.districts.some(district => district.floodLevel > 0 && !next.geography?.responseZones.some(zone => zone.simulationDistrictId === district.id && zone.floodPolygons?.length))) {
        return commandError(state, "PRECONDITION_FAILED", "Recover or reset the schematic flood before enabling Leeds: one affected sector is outside the mapped river model.");
      }
      addEvent(next, "system", "info", "Leeds geography enabled. Response zones, utility networks and incident behaviour remain synthetic; mapped roads and hospital references retain real source identifiers.");
      break;
    }
    case "set_mobility_scenario": {
      next.mobility = {
        scenarioId: value.scenarioId,
        startedAtTick: value.scenarioId ? next.tick : null,
        assessedAtTick: next.tick,
        phase: value.scenarioId ? "early arrivals" : "baseline",
        provenance: "synthetic-scenario-estimate",
        flows: next.mobility?.flows.map((flow) => ({ ...flow, vehicleRoutingAdjustmentPerTick: 0 })) ?? [],
      };
      refreshMobility(next);
      const selected = value.scenarioId;
      addEvent(next, "system", "info", selected
        ? `Synthetic mobility scenario selected: ${selected}. Pedestrian and vehicle demand are estimates on coarse simulation corridors, not observed Leeds counts.`
        : "Synthetic event demand cleared; baseline simulated traffic restored.");
      break;
    }
    case "start":
      next.status = "running";
      addEvent(next, "system", "info", "Simulation running. Each committed step advances logical city time.");
      break;
    case "pause":
      next.status = "paused";
      addEvent(next, "system", "info", "Simulation paused. The city clock advances only on an explicit step.");
      break;
    case "step":
      if (next.status === "ready") next.status = "paused";
      for (let index = 0; index < (value.ticks ?? 1); index++) stepTick(next);
      addEvent(next, "system", "info", `Advanced ${value.ticks ?? 1} logical tick${(value.ticks ?? 1) === 1 ? "" : "s"}; city time is T+${next.tick}.`);
      break;
    case "flood":
      createFlood(next, value.districtId, value.severity, `wave-${next.revision}-${hash(value.id)}`);
      refreshInfrastructure(next);
      break;
    case "cascade": {
      // Admit all sources in one revision before publishing dependent values.
      // A shared wave preserves containment protection where their fronts meet.
      const waveId = `wave-${next.revision}-${hash(value.id)}`;
      next.scenario = { ...CASCADE_SCENARIO };
      const sourceNames = CASCADE_SOURCES.map(source => next.districts.find(district => district.id === source.districtId)?.name ?? source.districtId).join(" and ");
      if (next.geography) next.scenario.description = `Synthetic simultaneous river-buffer exercise at ${sourceNames}; source geography is real, operating capacities and failures are model assumptions.`;
      addEvent(next, "incident", "critical", `Cascade Mode: simultaneous critical flooding at ${sourceNames} threatens both electricity feeds, water services, hospital services and transport corridors.`, CASCADE_SOURCES.map((source) => source.districtId));
      for (const source of CASCADE_SOURCES) createFlood(next, source.districtId, source.severity, waveId);
      refreshInfrastructure(next);
      break;
    }
    case "recover":
      for (const incident of next.incidents.filter((item) => item.status === "active")) incident.status = "contained";
      for (const district of next.districts) district.floodLevel = Math.max(0, district.floodLevel - 15);
      for (const facility of next.facilities) if (facility.health < 65) facility.health = 65;
      addEvent(next, "system", "success", "Recovery initiated: flood sources are contained, water will recede on each tick, and infrastructure restoration has begun. Deployed teams finish their existing assignments.");
      refreshInfrastructure(next);
      break;
    case "coordinate":
      addEvent(next, "system", "info", "A fresh coordinated response cycle was requested from all five runtime agents.");
      break;
  }
  if (value.type !== "set_mobility_scenario" && next.mobility) refreshMobility(next);
  next.commandRecords.push({ id: value.id, fingerprint, revision: next.revision, outcomes: [] });
  return { state: next, outcomes: [] };
}

type Rejection = { code: ActionOutcomeCode; message: string };

/** Dijkstra on the tiny synthetic district graph, excluding the disrupted road. */
function alternateRoute(state: CityState, disrupted: Road): Road[] | undefined {
  const queue = [{ districtId: disrupted.fromDistrictId, cost: 0, route: [] as Road[] }];
  const visited = new Set<string>();
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost || compareIds(a.districtId, b.districtId));
    const current = queue.shift()!;
    if (visited.has(current.districtId)) continue;
    visited.add(current.districtId);
    if (current.districtId === disrupted.toDistrictId) return current.route;
    const candidates = state.roads.filter((road) => road.id !== disrupted.id && road.status !== "blocked" && road.load < effectiveRoadCapacity(road) && (road.fromDistrictId === current.districtId || road.toDistrictId === current.districtId)).sort((a, b) => compareIds(a.id, b.id));
    for (const road of candidates) {
      const neighbour = road.fromDistrictId === current.districtId ? road.toDistrictId : road.fromDistrictId;
      if (!visited.has(neighbour)) queue.push({ districtId: neighbour, cost: current.cost + road.travelTime + road.congestion / 50, route: [...current.route, road] });
    }
  }
  return undefined;
}

function legalAction(state: CityState, proposal: ActionProposal): Rejection | undefined {
  if (!CAPABILITIES[proposal.agentId].includes(proposal.kind)) return { code: "INVALID_ACTION", message: `${proposal.agentId} is not authorised to request ${proposal.kind}.` };
  const geographicRejection = validateGeographicAction(state, proposal);
  if (geographicRejection) return geographicRejection;
  const resourceKind = REQUIRED_RESOURCE[proposal.kind];
  if (resourceKind && proposal.resourceIds.length === 0) return { code: "RESOURCE_UNAVAILABLE", message: `${proposal.kind} requires an available ${resourceKind.replaceAll("_", " ")} unit.` };
  if (!resourceKind && proposal.resourceIds.length) return { code: "INVALID_ACTION", message: "Traffic rerouting must not reserve a response resource." };
  for (const id of proposal.resourceIds) {
    const resource = state.resources.find((item) => item.id === id);
    if (!resource || resource.kind !== resourceKind || resource.status !== "available" || resource.assignedTo !== null) return { code: "RESOURCE_UNAVAILABLE", message: `Resource ${id} is missing, already deployed, or incompatible with this action.` };
  }
  const district = state.districts.find((item) => item.id === proposal.targetId);
  const facility = state.facilities.find((item) => item.id === proposal.targetId);
  const road = state.roads.find((item) => item.id === proposal.targetId);
  switch (proposal.kind) {
    case "evacuate":
      if (!district) return { code: "TARGET_UNAVAILABLE", message: "Evacuation requires a district target." };
      if (district.floodLevel < 15 || district.evacuated >= district.population) return { code: "PRECONDITION_FAILED", message: "This district has no exposed residents requiring evacuation." };
      break;
    case "deploy_pump":
      if (!district) return { code: "TARGET_UNAVAILABLE", message: "A mobile pump requires a district target." };
      if (district.floodLevel < 15) return { code: "PRECONDITION_FAILED", message: "This district does not have enough floodwater to require a pump." };
      break;
    case "restore_power":
      if (!facility || facility.kind !== "substation") return { code: "TARGET_UNAVAILABLE", message: "Power restoration requires a substation target." };
      if (facility.status === "operational" && facility.health === 100) return { code: "PRECONDITION_FAILED", message: "The substation is already fully operational." };
      break;
    case "restore_water":
      if (!facility || facility.kind !== "pump") return { code: "TARGET_UNAVAILABLE", message: "Water restoration requires a pump facility target." };
      if (facility.dependencyIds.some((id) => state.facilities.find((upstream) => upstream.id === id)?.status === "offline")) return { code: "PRECONDITION_FAILED", message: "Restore the pump's upstream electricity before restoring water service." };
      if (facility.status === "operational" && facility.health === 100) return { code: "PRECONDITION_FAILED", message: "The water facility is already fully operational." };
      break;
    case "dispatch":
      if (!facility || facility.kind !== "hospital") return { code: "TARGET_UNAVAILABLE", message: "Medical dispatch requires a hospital target." };
      if (facility.status === "offline" || facility.load <= 0) return { code: "PRECONDITION_FAILED", message: "The receiving hospital is unavailable or has no patients needing assistance." };
      break;
    case "clear_road":
      if (!road) return { code: "TARGET_UNAVAILABLE", message: "Road clearance requires a road target." };
      if (road.status === "open") return { code: "PRECONDITION_FAILED", message: "This road is already open." };
      if (Math.max(districtFlood(state, road.fromDistrictId), districtFlood(state, road.toDistrictId)) >= 80) return { code: "PRECONDITION_FAILED", message: "Floodwater is too deep for a safe road clearance; deploy pumps or contain the flood first." };
      break;
    case "reroute": {
      if (!road) return { code: "TARGET_UNAVAILABLE", message: "Rerouting requires a road target." };
      if (road.status === "open" && road.congestion < 50) return { code: "PRECONDITION_FAILED", message: "This road has no congestion or restriction requiring rerouting." };
      if (road.load <= 0 || !alternateRoute(state, road)) return { code: "PRECONDITION_FAILED", message: "No connected alternate corridor has capacity for this traffic." };
      break;
    }
  }
  return undefined;
}

function targetDistrictId(state: CityState, proposal: ActionProposal): string {
  return state.districts.find((item) => item.id === proposal.targetId)?.id
    ?? state.facilities.find((item) => item.id === proposal.targetId)?.districtId
    ?? state.roads.find((item) => item.id === proposal.targetId)?.fromDistrictId
    ?? state.districts[0].id;
}

function applyLegalAction(state: CityState, proposal: ActionProposal): string {
  const count = proposal.resourceIds.length;
  const district = state.districts.find((item) => item.id === proposal.targetId);
  const facility = state.facilities.find((item) => item.id === proposal.targetId);
  const road = state.roads.find((item) => item.id === proposal.targetId);
  let message = "";
  switch (proposal.kind) {
    case "evacuate": {
      const moved = Math.min(district!.population - district!.evacuated, 500 * count);
      district!.evacuated += moved;
      message = `${moved.toLocaleString("en-GB")} residents evacuated from ${district!.name}; ${count} response team${count === 1 ? "" : "s"} assigned.`;
      break;
    }
    case "deploy_pump":
      district!.floodLevel = Math.max(0, district!.floodLevel - 25 * count);
      if (district!.floodLevel < 25) {
        for (const incident of state.incidents.filter((item) => item.districtId === district!.id && item.status === "active")) incident.status = "contained";
      }
      message = `Mobile pumping reduced floodwater in ${district!.name} to ${district!.floodLevel}%${district!.floodLevel < 25 ? "; the local flood source is contained" : ""}.`;
      break;
    case "restore_power":
      facility!.health = Math.min(100, facility!.health + 45 * count);
      facility!.status = "recovering";
      message = `Repair crews restored ${facility!.name} to ${facility!.health}% health; electricity-dependent services can recover.`;
      break;
    case "restore_water":
      facility!.health = Math.min(100, facility!.health + 45 * count);
      facility!.status = "recovering";
      message = `Water crews restored ${facility!.name} to ${facility!.health}% health.`;
      break;
    case "dispatch": {
      const assisted = Math.min(facility!.load, 18 * count);
      facility!.load -= assisted;
      message = `Medical dispatch assisted ${assisted} patients at ${facility!.name}; ${count} ambulance${count === 1 ? "" : "s"} assigned.`;
      break;
    }
    case "clear_road":
      road!.status = "restricted";
      road!.load = Math.min(road!.capacity * 0.3, road!.load);
      message = `${road!.name} was cleared for restricted access; clearance protection lasts three logical ticks.`;
      break;
    case "reroute": {
      const route = alternateRoute(state, road!)!;
      const moved = rounded(Math.min(road!.load * 0.4, ...route.map((alternate) => effectiveRoadCapacity(alternate) - alternate.load)));
      for (const alternate of route) alternate.load = rounded(alternate.load + moved);
      road!.load = rounded(road!.load - moved);
      message = `Traffic control rerouted ${moved} vehicles per tick away from ${road!.name} via ${route.map((alternate) => alternate.name).join(" → ")}.`;
      break;
    }
  }
  for (const id of proposal.resourceIds) {
    const resource = state.resources.find((item) => item.id === id)!;
    resource.status = "deployed";
    resource.assignedTo = proposal.id;
    resource.releaseTick = state.tick + 3;
    resource.districtId = targetDistrictId(state, proposal);
  }
  return message;
}

function conflictKey(proposal: ActionProposal): string {
  return `${proposal.kind === "clear_road" || proposal.kind === "reroute" ? "road" : proposal.kind}:${proposal.targetId}`;
}

/**
 * Validate one same-revision batch, then apply in stable priority order.
 * Rejections only add audit records: they never alter city entities/resources.
 * An identical retry returns its recorded outcome and never applies twice.
 */
export function applyProposals(state: CityState, proposals: unknown[]): SimulationResult {
  if (!Array.isArray(proposals) || proposals.length > 100) return commandError(state, "INVALID_ACTION", "A response batch must contain at most 100 proposals.");
  if (!proposals.length) return { state, outcomes: [] };
  const next = structuredClone(state);
  const revision = state.revision + 1;
  const reservedTargets = new Set<string>();
  const outcomes: ActionOutcome[] = [];
  let addedRecords = 0;
  const candidates = proposals.map((raw, index) => ({ raw, index, validated: validateActionProposal(raw) }));
  candidates.sort((a, b) => {
    const left = a.validated.valid ? a.validated.value : undefined;
    const right = b.validated.valid ? b.validated.value : undefined;
    return (left?.priority ?? 3) - (right?.priority ?? 3)
      || (left ? RUNTIME_AGENT_KINDS.indexOf(left.agentId) : 5) - (right ? RUNTIME_AGENT_KINDS.indexOf(right.agentId) : 5)
      || compareIds(left?.id ?? "", right?.id ?? "") || a.index - b.index;
  });
  for (const candidate of candidates) {
    const proposal = candidate.validated.valid ? candidate.validated.value : undefined;
    let rejection: Rejection | undefined;
    if (proposal) {
      const recorded = next.actionRecords.find((record) => record.proposal.id === proposal.id);
      if (recorded && fingerprintAction(recorded.proposal) === fingerprintAction(proposal)) {
        outcomes.push(structuredClone(recorded.outcome));
        continue;
      }
      if (recorded) rejection = { code: "DUPLICATE_ID", message: "This proposal identity was already used with different content." };
      else if (proposal.runId !== state.runId) rejection = { code: "WRONG_RUN", message: "The proposal belongs to a different simulation run." };
      else if (proposal.expectedRevision !== state.revision) rejection = { code: "STALE_REVISION", message: "The proposal was based on a stale city revision. Observe again before deciding." };
      else if (reservedTargets.has(conflictKey(proposal))) rejection = { code: "CONFLICT", message: "A higher-priority action in this batch already reserved this target." };
      else rejection = legalAction(next, proposal);
    } else rejection = { code: "INVALID_ACTION", message: `Malformed proposal rejected: ${candidate.validated.valid ? "unknown action" : candidate.validated.issues.join("; ")}.` };

    const actionId = proposal?.id ?? `invalid-${state.revision}-${candidate.index}`;
    const agentId = proposal?.agentId ?? "emergency";
    const targetId = proposal?.targetId ?? "unknown";
    const priorRoadLoads = !rejection && proposal?.kind === "reroute"
      ? new Map(next.roads.map((road) => [road.id, road.load]))
      : undefined;
    const message = rejection ? rejection.message : applyLegalAction(next, proposal!);
    if (!rejection && proposal?.kind === "reroute" && priorRoadLoads) {
      for (const flow of next.mobility?.flows ?? []) {
        const road = next.roads.find((item) => item.id === flow.roadId);
        const before = priorRoadLoads.get(flow.roadId);
        if (!road || before === undefined) continue;
        const delta = rounded(road.load - before);
        flow.vehicleRoutingAdjustmentPerTick = rounded((flow.vehicleRoutingAdjustmentPerTick ?? 0) + delta);
        flow.vehicleDemandPerTick = Math.max(0, rounded(flow.vehicleDemandPerTick + delta));
        flow.vehicleServedPerTick = road.load;
        flow.vehicleCongestion = road.status === "blocked" ? 100 : rounded(Math.min(200, flow.vehicleDemandPerTick / Math.max(1, road.capacity * (road.status === "restricted" ? 0.45 : 1)) * 100));
      }
    }
    const outcome: ActionOutcome = {
      id: `outcome-${revision}-${next.actionOutcomes.length + 1}`,
      actionId, agentId, targetId,
      resourceIds: proposal ? [...proposal.resourceIds] : [],
      status: rejection ? "rejected" : "applied",
      code: rejection?.code ?? "APPLIED",
      message, tick: state.tick, revision,
    };
    outcomes.push(outcome);
    next.actionOutcomes.push(outcome);
    if (proposal && !next.actionRecords.some((record) => record.proposal.id === proposal.id)) next.actionRecords.push({ proposal: structuredClone(proposal), outcome });
    if (proposal && !rejection) reservedTargets.add(conflictKey(proposal));
    next.agentActivity.push({
      id: `activity-${revision}-${next.agentActivity.length}-${actionId}`,
      agentId, tick: state.tick, status: rejection ? "rejected" : "applied", message,
      dependencies: [], priority: proposal?.priority ?? 3, actionId,
    });
    next.agentActivity = next.agentActivity.slice(-300);
    addEvent(next, "action", rejection ? "warning" : "success", message, proposal ? [proposal.targetId, ...proposal.resourceIds] : [], proposal);
    addedRecords++;
  }
  if (!addedRecords) return { state, outcomes };
  next.revision = revision;
  // A rejected-only batch must not recompute (and thereby change) domain values.
  if (outcomes.some((outcome) => outcome.status === "applied" && outcome.revision === revision)) {
    refreshInfrastructure(next);
    for (const flow of next.mobility?.flows ?? []) {
      const road = next.roads.find((item) => item.id === flow.roadId);
      if (road) flow.vehicleServedPerTick = road.load;
    }
  }
  return { state: next, outcomes };
}
