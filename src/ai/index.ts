import {
  RUNTIME_AGENT_KINDS,
  validateActionProposal,
  type ActionKind,
  type ActionProposal,
  type AgentActivity,
  type AgentDependency,
  type AgentReport,
  type CityState,
  type Priority,
  type ResourceKind,
  type RuntimeAgentKind,
  type Road,
} from "../contracts";
import { buildGeographicContext, geographicSourceFeatureIds, validateGeographicAction } from '../geospatial';

/** These are local heuristic policies, not a configured language-model service. */
export const COORDINATION_MODE = "local-deterministic" as const;

export interface AgentDecisionContext {
  agentId: RuntimeAgentKind;
  /** An isolated, recursively frozen snapshot. A provider cannot mutate the caller's city. */
  state: Readonly<CityState>;
  suggestedReport: Readonly<AgentReport>;
  signal: AbortSignal;
}

/** Return an array of proposals, or a report-like object with a proposals array.
 * Every proposal is untrusted and is checked before entering coordination.
 * No external provider is configured or called by the default implementation.
 */
export type AgentDecisionProvider = (context: AgentDecisionContext) => unknown | Promise<unknown>;

export interface CoordinationOptions {
  /** Optional test/integration seam, invoked independently for each runtime agent. */
  provider?: AgentDecisionProvider;
  providers?: Partial<Record<RuntimeAgentKind, AgentDecisionProvider>>;
  /** Per-agent asynchronous timeout, clamped to 1..5000ms; default 1000ms. */
  timeoutMs?: number;
}

export interface CoordinationResult {
  reports: AgentReport[];
  proposals: ActionProposal[];
  activities: AgentActivity[];
}

interface Candidate {
  proposal: ActionProposal;
  /** Only our local policies may have their unit assigned again during coordination. */
  reassignResource: boolean;
}

interface Investigation {
  report: AgentReport;
  candidates: Candidate[];
  failure?: string;
}

const AGENT_ORDER = new Map(RUNTIME_AGENT_KINDS.map((agent, index) => [agent, index]));
const RESOURCE_FOR_ACTION: Partial<Record<ActionKind, ResourceKind>> = {
  evacuate: "response_team",
  dispatch: "ambulance",
  restore_power: "repair_crew",
  clear_road: "repair_crew",
  restore_water: "pump_crew",
  deploy_pump: "pump_crew",
};

function compareIds(a: { id: string }, b: { id: string }): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function hash(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(36);
}

function identity(category: string, state: CityState, agentId: RuntimeAgentKind, detail: string): string {
  // Bound IDs even when a valid input runId already occupies its full 160 characters.
  const run = state.runId.length <= 45 ? state.runId : `run-${hash(state.runId)}`;
  return `${category}:${run}:${state.revision}:${agentId}:${hash(detail)}`;
}

function availableResources(state: CityState, kind: ResourceKind, targetId?: string) {
  const targetDistrict = state.districts.some((district) => district.id === targetId)
    ? targetId
    : state.facilities.find((facility) => facility.id === targetId)?.districtId;
  return state.resources
    .filter((resource) => resource.kind === kind && resource.status === "available"
      && resource.assignedTo === null && resource.releaseTick === null)
    .sort((a, b) => Number(b.districtId === targetDistrict) - Number(a.districtId === targetDistrict)
      || compareIds(a, b));
}

/** Read-only feasibility, not a route allocation: engine rechecks and selects the
 * actual corridor at commit. Include multi-hop links, matching its capacity and
 * closure preconditions without importing or mutating the simulation engine. */
/** Read-only feasibility check; restricted roads expose only 45% nominal capacity. */
export function hasAlternateCorridor(state: CityState, disrupted: Road): boolean {
  const queue = [disrupted.fromDistrictId];
  const visited = new Set(queue);
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    for (const road of state.roads) {
      const effectiveCapacity = road.capacity * (road.status === "restricted" ? 0.45 : 1);
      if (road.id === disrupted.id || road.status === "blocked" || road.load >= effectiveCapacity) continue;
      const neighbour = road.fromDistrictId === current ? road.toDistrictId
        : road.toDistrictId === current ? road.fromDistrictId : undefined;
      if (!neighbour) continue;
      if (neighbour === disrupted.toDistrictId) return true;
      if (!visited.has(neighbour)) { visited.add(neighbour); queue.push(neighbour); }
    }
  }
  return false;
}

function proposal(
  state: CityState,
  agentId: RuntimeAgentKind,
  kind: ActionKind,
  targetId: string,
  priority: Priority,
  reason: string,
  expectedImpact: string,
): ActionProposal | undefined {
  const resourceKind = RESOURCE_FOR_ACTION[kind];
  const sourceFeatureIds = geographicSourceFeatureIds(state, kind, targetId);
  const candidate = (resourceIds: string[]): ActionProposal => ({
    id: identity("proposal", state, agentId, `${kind}:${targetId}`),
    runId: state.runId, expectedRevision: state.revision, agentId, kind, targetId,
    resourceIds, priority,
    reason: sourceFeatureIds.length ? `${reason} Mapped source context: ${sourceFeatureIds.join(', ')}.` : reason,
    expectedImpact,
    ...(sourceFeatureIds.length ? { sourceFeatureIds } : {}),
  });
  const resource = resourceKind ? availableResources(state, resourceKind, targetId)
    .find(unit => !validateGeographicAction(state, candidate([unit.id]))) : undefined;
  if (resourceKind && !resource) return undefined;
  const result = candidate(resource ? [resource.id] : []);
  return validateGeographicAction(state, result) ? undefined : result;
}

function localPolicy(state: CityState, agentId: RuntimeAgentKind, geographicObservations: string[]): AgentReport {
  const flooded = state.districts.filter((district) => district.floodLevel >= 15
    && (!state.geography || state.geography.responseZones.some(zone => zone.simulationDistrictId === district.id && zone.floodPolygons?.length)))
    .sort((a, b) => b.floodLevel - a.floodLevel || compareIds(a, b));
  const activeFloods = state.incidents.filter((incident) => incident.status === "active");
  const observations: string[] = [...geographicObservations];
  let dependencies: AgentDependency[] = [];
  const proposals: ActionProposal[] = [];
  const add = (value: ActionProposal | undefined) => { if (value) proposals.push(value); };

  switch (agentId) {
    case "emergency": {
      const peopleAtRisk = flooded.reduce((sum, district) => sum + district.population - district.evacuated, 0);
      observations.push(`${activeFloods.length} active flood incident(s); ${peopleAtRisk} residents remain in flooded districts.`,
        `${availableResources(state, "response_team").length} response team(s) are available.`);
      dependencies = [
        { agentId: "transport", reason: "Keep evacuation access corridors usable; physically unsafe roads still require flood reduction." },
        { agentId: "healthcare", reason: "Coordinate medical capacity for affected residents." },
        { agentId: "water", reason: "Flood reduction lowers continued evacuation exposure." },
      ];
      const target = flooded.find((district) => district.evacuated < district.population);
      if (target) add(proposal(state, agentId, "evacuate", target.id, target.floodLevel >= 60 ? 1 : 2,
        `${target.name} has ${target.floodLevel}% flooding and ${target.population - target.evacuated} residents not yet evacuated.`,
        "Evacuate up to 500 residents with one response team; the engine determines the actual safe transition."));
      break;
    }
    case "transport": {
      const disrupted = state.roads.filter((road) => (road.status !== "open" || road.congestion >= 75)
        && (!state.geography || geographicSourceFeatureIds(state, road.status === 'open' ? 'reroute' : 'clear_road', road.id).length > 0))
        .sort((a, b) => Number(b.status === "blocked") - Number(a.status === "blocked")
          || b.congestion - a.congestion || compareIds(a, b));
      const floodAt = (districtId: string) => state.districts.find((district) => district.id === districtId)?.floodLevel ?? 0;
      observations.push(`${disrupted.length} road link(s) are restricted, blocked or heavily congested.`,
        `${availableResources(state, "repair_crew").length} repair crew(s) are shared with energy restoration.`);
      if (state.mobility?.scenarioId) {
        const scenarioNames = {
          "university-induction": "University induction",
          "otley-run": "Otley Run",
          "leeds-united-matchday": "Leeds United matchday",
          "arena-event": "Arena event",
        } as const;
        const vehicleDemand = state.mobility.flows.reduce((sum, flow) => sum + flow.vehicleDemandPerTick, 0);
        const vehicleCapacity = state.mobility.flows.reduce((sum, flow) => sum + flow.vehicleCapacityPerTick, 0);
        const pedestrianDemand = state.mobility.flows.reduce((sum, flow) => sum + flow.pedestrianDemandPerTick, 0);
        const pedestrianCapacity = state.mobility.flows.reduce((sum, flow) => sum + flow.pedestrianCapacityPerTick, 0);
        observations.push(
          `${scenarioNames[state.mobility.scenarioId]} / ${state.mobility.phase}: deterministic synthetic scenario estimate at logical tick ${state.mobility.assessedAtTick}; this is not observed live traffic or attendance.`,
          `Vehicle demand estimate: ${vehicleDemand} vehicles/tick against ${vehicleCapacity} modeled capacity; ${disrupted.length} corridor(s) currently meet the vehicle disruption threshold.`,
          `Pedestrian demand estimate: ${pedestrianDemand} pedestrians/tick against ${pedestrianCapacity} modeled capacity; mode units are separate and the existing reroute action does not change pedestrian flows.`,
          "Planning scope: corridor-level heuristic on the synthetic district graph; no globally optimal or street-level route is claimed.",
        );
      }
      dependencies = [
        { agentId: "emergency", reason: "Prioritise corridors needed for evacuation and response." },
        { agentId: "energy", reason: "Coordinate scarce repair units instead of assigning the same crew twice." },
        { agentId: "water", reason: "Road clearance is unsafe while an endpoint remains at 80% flooding or above." },
      ];
      const clearable = disrupted.find((road) => road.status !== "open"
        && Math.max(floodAt(road.fromDistrictId), floodAt(road.toDistrictId)) < 80);
      if (clearable) add(proposal(state, agentId, "clear_road", clearable.id,
        clearable.status === "blocked" ? 1 : 2,
        `${clearable.name} is ${clearable.status}; endpoint flooding is below the unsafe-clearance threshold.`,
        "Restore road access with one repair crew, subject to the engine's current safety checks."));
      if (!proposals.length) {
        const reroutable = disrupted.find((road) => road.status !== "blocked" && road.load > 0
          && hasAlternateCorridor(state, road));
        if (reroutable) add(proposal(state, agentId, "reroute", reroutable.id, 2,
          state.mobility?.scenarioId
            ? `${reroutable.name} is under synthetic ${state.mobility.scenarioId} vehicle pressure and a connected nonblocked corridor has spare modeled capacity. This is a corridor-level heuristic for operator review; it does not establish a globally optimal route.`
            : `${reroutable.name} is under pressure and has a connected nonblocked alternate corridor with spare capacity.`,
          state.mobility?.scenarioId
            ? "Planning option: redistribute some synthetic vehicle demand from this corridor through a connected alternate. The simulation rechecks route continuity and spare capacity before applying it. This action leaves pedestrian flows unchanged; review emergency access and local pedestrian tradeoffs."
            : "Reduce demand on the stressed link by redistributing traffic; no repair crew is consumed."));
      }
      if (disrupted.length && !proposals.length) observations.push("Waiting for safe access, an alternate route or an available repair crew; no unsafe clearance was proposed.");
      break;
    }
    case "energy": {
      const damaged = state.facilities.filter((facility) => facility.kind === "substation"
        && facility.status !== "operational" && !(facility.status === "recovering" && facility.health >= 60)).sort((a, b) => a.health - b.health || compareIds(a, b));
      observations.push(`${damaged.length} substation(s) require restoration.`,
        `${availableResources(state, "repair_crew").length} repair crew(s) are available before cross-agent reservations.`);
      dependencies = [
        { agentId: "healthcare", reason: "Hospitals may lose service when their upstream substation is unavailable." },
        { agentId: "water", reason: "Water facilities need their upstream power before full service can resume." },
        { agentId: "transport", reason: "Road clearance and power restoration share repair crews." },
      ];
      const target = damaged[0];
      if (target) add(proposal(state, agentId, "restore_power", target.id, 1,
        `${target.name} is ${target.status} at ${target.health}% health; dependent services may be affected.`,
        "Repair the substation with one crew and improve dependent electricity, hospital and water availability."));
      break;
    }
    case "healthcare": {
      const hospitals = state.facilities.filter((facility) => facility.kind === "hospital"
        && (!state.geography || state.geography.facilityLinks.some(link => link.simulationFacilityId === facility.id && link.verified && link.sourceFeatureId)))
        .sort((a, b) => b.load / Math.max(1, b.capacity) - a.load / Math.max(1, a.capacity) || compareIds(a, b));
      const offline = hospitals.filter((hospital) => hospital.status === "offline");
      observations.push(`${offline.length} hospital(s) are offline; ${hospitals.reduce((sum, hospital) => sum + hospital.load, 0)} beds are currently occupied.`,
        `${availableResources(state, "ambulance").length} ambulance(s) are available.`);
      dependencies = [
        { agentId: "energy", reason: "Restore upstream power before expecting offline hospitals to accept dispatches." },
        { agentId: "transport", reason: "Monitor road conditions supporting medical response." },
        { agentId: "emergency", reason: "Anticipate medical demand from flooded and evacuated communities." },
      ];
      const target = hospitals.find((hospital) => hospital.status !== "offline" && hospital.load > 0
        && (activeFloods.length > 0 || flooded.length > 0 || hospital.load / Math.max(1, hospital.capacity) >= 0.85
          || hospital.status === "degraded"));
      if (target) add(proposal(state, agentId, "dispatch", target.id,
        target.load / Math.max(1, target.capacity) >= 0.85 || target.status === "degraded" ? 1 : 2,
        `${target.name} is serving ${target.load}/${target.capacity} beds while flood or capacity pressure is present.`,
        "Deploy one ambulance response unit to reduce hospital demand by up to 18 beds in this synthetic model."));
      if (offline.length) observations.push("Offline hospitals remain dependent on infrastructure recovery; no ambulance is sent to an offline target.");
      break;
    }
    case "water": {
      const damaged = state.facilities.filter((facility) => facility.kind === "pump" && facility.status !== "operational"
        && !(facility.status === "recovering" && facility.health >= 60))
        .sort((a, b) => a.health - b.health || compareIds(a, b));
      observations.push(`${flooded.length} district(s) have flood levels requiring intervention; ${damaged.length} water facility/facilities require recovery.`,
        `${availableResources(state, "pump_crew").length} pump crew(s) are available for pumping and water restoration.`);
      dependencies = [
        { agentId: "energy", reason: "Upstream power restoration may be needed before a water facility can recover." },
        { agentId: "emergency", reason: "Pump the most exposed flooded district while residents are protected." },
        { agentId: "transport", reason: "Lower flood levels before requesting unsafe road clearance." },
      ];
      const floodedTarget = flooded[0];
      if (floodedTarget) add(proposal(state, agentId, "deploy_pump", floodedTarget.id,
        floodedTarget.floodLevel >= 60 ? 1 : 2,
        `${floodedTarget.name} has ${floodedTarget.floodLevel}% flooding affecting residents and infrastructure.`,
        "Deploy one pump crew to reduce district flood level by up to 25 points and limit cascading failures."));
      const pumpTarget = damaged.find((facility) => facility.dependencyIds.every((id) =>
        state.facilities.find((upstream) => upstream.id === id)?.status !== "offline"));
      if (pumpTarget) add(proposal(state, agentId, "restore_water", pumpTarget.id, floodedTarget ? 3 : 2,
        `${pumpTarget.name} is ${pumpTarget.status}; its upstream facilities are not offline.`,
        "Restore the water facility with a separate pump crew; actual service recovery follows simulation dependency checks."));
      break;
    }
  }

  return {
    agentId,
    tick: state.tick,
    observations,
    dependencies,
    proposals,
    summary: `Local deterministic ${agentId} policy: ${proposals.length ? "response candidates identified" : "monitoring; no currently actionable candidate"}. No language model is configured.`,
  };
}

function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value)) freeze(nested);
  }
  return value;
}

function providerProposals(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "object" && value !== null && "proposals" in value
    && Array.isArray(value.proposals)) return value.proposals;
  throw new Error("Decision output must be a proposal array or an object containing a proposals array.");
}

async function requestProvider(
  provider: AgentDecisionProvider,
  context: Omit<AgentDecisionContext, "signal">,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(() => provider({ ...context, signal: controller.signal })),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Decision request timed out after ${timeoutMs}ms; coordination can be retried.`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function investigate(state: CityState, agentId: RuntimeAgentKind, options: CoordinationOptions, geographicObservations: string[]): Promise<Investigation> {
  const report = localPolicy(state, agentId, geographicObservations);
  const provider = options.providers?.[agentId] ?? options.provider;
  if (!provider) return { report, candidates: report.proposals.map((value) => ({ proposal: value, reassignResource: true })) };

  const rawTimeout = options.timeoutMs ?? 1000;
  const timeoutMs = Number.isFinite(rawTimeout) ? Math.max(1, Math.min(5000, Math.floor(rawTimeout))) : 1000;
  try {
    const output = await requestProvider(provider, {
      agentId,
      state: freeze(structuredClone(state)),
      suggestedReport: freeze(structuredClone(report)),
    }, timeoutMs);
    const values = providerProposals(output);
    if (values.length > 20) throw new Error("Decision output exceeded the maximum of 20 proposals per agent.");
    const ids = new Set<string>();
    const proposals = values.map((value) => {
      const result = validateActionProposal(value);
      if (!result.valid) throw new Error(`Invalid decision output: ${result.issues.join("; ")}`);
      if (result.value.agentId !== agentId) throw new Error("Decision output cannot impersonate another runtime agent.");
      if (result.value.runId !== state.runId || result.value.expectedRevision !== state.revision) {
        throw new Error("Decision output refers to a different run or stale state revision.");
      }
      if (ids.has(result.value.id)) throw new Error("Decision output repeats a proposal identity.");
      ids.add(result.value.id);
      return structuredClone(result.value);
    });
    report.proposals = proposals;
    report.summary = `Injected ${agentId} decision provider returned ${proposals.length} structurally valid candidate(s); simulation approval is still required.`;
    return { report, candidates: proposals.map((value) => ({ proposal: value, reassignResource: false })) };
  } catch (error) {
    const detail = error instanceof Error ? error.message.slice(0, 500) : "The decision provider failed with a non-Error value.";
    report.proposals = [];
    report.observations.push(`Recoverable decision error: ${detail}`);
    report.summary = `The ${agentId} decision request failed visibly; no actions from this agent were submitted. Retry coordination after addressing the error.`;
    return { report, candidates: [], failure: detail };
  }
}

/** Inspect a snapshot, reserve finite units and return uncommitted proposals.
 * This module neither imports the simulation engine nor changes the supplied state.
 * The simulation remains the final authority for legality and actual application.
 */
export async function coordinateAgents(state: CityState, options: CoordinationOptions = {}): Promise<CoordinationResult> {
  const geographicObservations = state.geography ? buildGeographicContext(state).observations : [];
  const investigations = await Promise.all(RUNTIME_AGENT_KINDS.map((agent) => investigate(state, agent, options, geographicObservations)));
  const activities: AgentActivity[] = [];
  const proposals: ActionProposal[] = [];
  const reserved = new Set<string>();
  const actionTargets = new Set<string>();
  const ids = new Set<string>();
  const reportByAgent = new Map(investigations.map((entry) => [entry.report.agentId, entry.report]));

  const activity = (agentId: RuntimeAgentKind, status: AgentActivity["status"], message: string,
    priority: Priority, actionId?: string) => {
    const dependencies = reportByAgent.get(agentId)!.dependencies.map((dependency) => dependency.agentId);
    activities.push({
      id: identity("activity", state, agentId, `${status}:${actionId ?? "status"}`),
      agentId, tick: state.tick, status, message, dependencies, priority,
      ...(actionId ? { actionId } : {}),
    });
  };

  for (const { report, failure } of investigations) {
    activity(report.agentId, "observing", report.observations.join(" "), 3);
    report.proposals = [];
    if (failure) activity(report.agentId, "rejected", `Decision request failed: ${failure}`, 1);
  }

  const candidates = investigations.flatMap((entry) => entry.candidates)
    .sort((a, b) => a.proposal.priority - b.proposal.priority
      || AGENT_ORDER.get(a.proposal.agentId)! - AGENT_ORDER.get(b.proposal.agentId)!
      || compareIds(a.proposal, b.proposal));

  // Untrusted requests cannot reserve anything before simulation admission. A bad
  // provider must not suppress a valid local action through a target/unit conflict.
  // Protect local identities up front, regardless of candidate priority/order: the
  // engine records rejected IDs too, so passing a collision through could poison
  // a later legitimate action's idempotency record.
  const localIds = new Set(candidates.filter((candidate) => candidate.reassignResource)
    .map((candidate) => candidate.proposal.id));
  const injectedOwners = new Map<string, Set<RuntimeAgentKind>>();
  for (const candidate of candidates.filter((entry) => !entry.reassignResource)) {
    const owners = injectedOwners.get(candidate.proposal.id) ?? new Set<RuntimeAgentKind>();
    owners.add(candidate.proposal.agentId);
    injectedOwners.set(candidate.proposal.id, owners);
  }

  for (const candidate of candidates) {
    const value = { ...candidate.proposal, resourceIds: [...candidate.proposal.resourceIds] };
    const report = reportByAgent.get(value.agentId)!;
    const targetKey = `${value.kind === "clear_road" || value.kind === "reroute" ? "road" : value.kind}:${value.targetId}`;
    let issue: string | undefined;
    if (!candidate.reassignResource) {
      if (localIds.has(value.id)) issue = "Injected proposal identity conflicts with a trusted local action.";
      else if ((injectedOwners.get(value.id)?.size ?? 0) > 1) issue = "Injected proposal identity is ambiguous across runtime agents.";
      if (issue) {
        report.observations.push(`Deferred ${value.kind} for ${value.targetId}: ${issue}`);
        activity(value.agentId, "rejected", issue, value.priority, value.id);
      } else {
        // These are requested units, not allocations. In particular, capability,
        // target and unit-kind failures must be rejected by the engine before its
        // conflict arbitration, not accidentally consume a coordinator reservation.
        proposals.push(value);
        report.proposals.push(value);
        activity(value.agentId, "proposed", `${value.reason} Expected impact: ${value.expectedImpact} Requested resources await simulation admission.`, value.priority, value.id);
      }
      continue;
    }
    const resourceKind = RESOURCE_FOR_ACTION[value.kind];
    if (candidate.reassignResource && resourceKind) {
      const resource = availableResources(state, resourceKind, value.targetId).find((unit) => !reserved.has(unit.id)
        && !validateGeographicAction(state, { ...value, resourceIds: [unit.id] }));
      if (resource) value.resourceIds = [resource.id];
      else issue = `No unreserved ${resourceKind} remains after higher-priority coordination.`;
    }
    if (!issue && ids.has(value.id)) issue = "A different candidate already uses this proposal identity.";
    if (!issue && actionTargets.has(targetKey)) issue = "An earlier candidate already covers this action and target.";
    if (!issue && value.resourceIds.some((id) => reserved.has(id))) issue = "A required resource is reserved by an earlier coordinated action.";
    if (!issue && value.resourceIds.some((id) => !state.resources.some((resource) => resource.id === id
      && resource.status === "available" && resource.assignedTo === null && resource.releaseTick === null))) {
      issue = "A requested resource does not exist or is not available in this snapshot.";
    }
    const validation = validateActionProposal(value);
    if (!issue && !validation.valid) issue = `Proposal failed structural validation: ${validation.issues.join("; ")}`;
    if (issue) {
      report.observations.push(`Deferred ${value.kind} for ${value.targetId}: ${issue}`);
      activity(value.agentId, "rejected", issue, value.priority, value.id);
      continue;
    }
    ids.add(value.id);
    actionTargets.add(targetKey);
    value.resourceIds.forEach((id) => reserved.add(id));
    proposals.push(value);
    report.proposals.push(value);
    activity(value.agentId, "proposed", `${value.reason} Expected impact: ${value.expectedImpact}`, value.priority, value.id);
  }

  for (const { report, failure } of investigations) {
    if (!failure) {
      report.summary += ` ${report.proposals.length} proposal(s) selected after shared-resource coordination; none is applied by this module.`;
      if (!report.proposals.length) activity(report.agentId, "idle", report.summary, 3);
    }
  }
  return { reports: investigations.map((entry) => entry.report), proposals, activities };
}
