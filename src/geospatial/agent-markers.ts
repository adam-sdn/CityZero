import type { AgentReport, CityState, RuntimeAgentKind } from "../contracts";

export type AgentAssignmentStatus = "proposed" | "applied" | "rejected";

export interface AgentMapAssignment {
  id: string;
  agentId: RuntimeAgentKind;
  agentName: string;
  shortLabel: string;
  status: AgentAssignmentStatus;
  actionLabel: string;
  targetId: string;
  targetName: string;
  targetProvenance: string;
  coordinates: [number, number];
  reason: string;
}

export interface AgentAssignmentGroup {
  id: string;
  coordinates: [number, number];
  assignments: AgentMapAssignment[];
  status: AgentAssignmentStatus;
  markerLabel: string;
  accessibleLabel: string;
}

const agentNames: Record<RuntimeAgentKind, string> = {
  emergency: "Emergency response",
  transport: "Transport",
  energy: "Energy",
  healthcare: "Healthcare",
  water: "Water infrastructure",
};
const agentShortNames: Record<RuntimeAgentKind, string> = {
  emergency: "ER",
  transport: "TR",
  energy: "EN",
  healthcare: "HC",
  water: "WA",
};
const actionNames: Record<string, string> = {
  dispatch: "Dispatch support",
  reroute: "Reroute traffic",
  restore_power: "Restore power",
  restore_water: "Restore water",
  clear_road: "Clear road",
  evacuate: "Support evacuation",
  deploy_pump: "Deploy pump",
};
const validCoordinate = (point: unknown): point is [number, number] =>
  Array.isArray(point) && point.length >= 2
  && typeof point[0] === "number" && Number.isFinite(point[0]) && Math.abs(point[0]) <= 180
  && typeof point[1] === "number" && Number.isFinite(point[1]) && Math.abs(point[1]) <= 90;

function roadMidpoint(lines: number[][][]): [number, number] | undefined {
  let longest: { a: number[]; b: number[]; length: number } | undefined;
  for (const line of lines) for (let index = 1; index < line.length; index++) {
    const a = line[index - 1];
    const b = line[index];
    if (!validCoordinate(a) || !validCoordinate(b)) continue;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!longest || length > longest.length) longest = { a, b, length };
  }
  if (!longest) return undefined;
  return [(longest.a[0] + longest.b[0]) / 2, (longest.a[1] + longest.b[1]) / 2];
}

function targetLocation(state: CityState, targetId: string) {
  const zone = state.geography?.responseZones.find((candidate) => candidate.simulationDistrictId === targetId);
  if (zone && validCoordinate(zone.anchor)) {
    return {
      coordinates: zone.anchor,
      targetName: zone.name,
      targetProvenance: "Synthetic response-sector anchor; not a tracked agent position",
    };
  }
  const facility = state.geography?.facilityLinks.find((candidate) => candidate.simulationFacilityId === targetId);
  if (facility && validCoordinate(facility.position)) {
    return {
      coordinates: facility.position,
      targetName: facility.name ?? "Mapped facility target",
      targetProvenance: facility.verified
        ? "Mapped facility location; operational state is simulated"
        : "Synthetic demonstration target; not a surveyed facility",
    };
  }
  const road = state.geography?.roadLinks.find((candidate) => candidate.simulationRoadId === targetId && candidate.coverage === "mapped");
  const position = road && roadMidpoint(road.geometry);
  if (position) {
    return {
      coordinates: position,
      targetName: "Mapped road target",
      targetProvenance: "Source-derived road segment midpoint; not a live unit location",
    };
  }
  return undefined;
}

function latestReports(state: CityState): AgentReport[] {
  const latest = new Map<RuntimeAgentKind, AgentReport>();
  for (const report of state.agentReports) {
    if (report.tick > state.tick) continue;
    const previous = latest.get(report.agentId);
    if (!previous || report.tick > previous.tick) latest.set(report.agentId, report);
  }
  return [...latest.values()];
}

/** Build display-only assignment markers from the current reports and pinned Leeds target links. */
export function buildAgentMapAssignments(state: CityState): AgentMapAssignment[] {
  if (!state.geography || state.geography.mode !== "leeds") return [];
  const assignments: AgentMapAssignment[] = [];
  for (const report of latestReports(state)) {
    const proposal = [...report.proposals]
      .filter((candidate) => candidate.runId === state.runId)
      .sort((a, b) => a.priority - b.priority)[0];
    if (!proposal) continue;
    const location = targetLocation(state, proposal.targetId);
    if (!location) continue;
    const outcome = state.actionRecords.find((record) => record.proposal.id === proposal.id)?.outcome
      ?? state.actionOutcomes.find((candidate) => candidate.actionId === proposal.id);
    assignments.push({
      id: proposal.id,
      agentId: report.agentId,
      agentName: agentNames[report.agentId],
      shortLabel: agentShortNames[report.agentId],
      status: outcome?.status ?? "proposed",
      actionLabel: actionNames[proposal.kind] ?? "Response action",
      targetId: proposal.targetId,
      targetName: location.targetName,
      targetProvenance: location.targetProvenance,
      coordinates: location.coordinates,
      reason: proposal.reason,
    });
  }
  return assignments;
}

/** Coincident target markers share one dot and expose each assignment in the accessible detail. */
export function groupAgentMapAssignments(assignments: AgentMapAssignment[]): AgentAssignmentGroup[] {
  const groups = new Map<string, AgentMapAssignment[]>();
  for (const assignment of assignments) {
    const key = assignment.coordinates.map((value) => value.toFixed(5)).join(",");
    groups.set(key, [...(groups.get(key) ?? []), assignment]);
  }
  return [...groups.entries()].map(([key, grouped]) => {
    const first = grouped[0];
    const status: AgentAssignmentStatus = grouped.some((entry) => entry.status === "proposed")
      ? "proposed" : grouped.some((entry) => entry.status === "rejected") ? "rejected" : "applied";
    const labels = grouped.map((entry) => entry.agentName).join(", ");
    return {
      id: "assignment-" + key,
      coordinates: first.coordinates,
      assignments: grouped,
      status,
      markerLabel: grouped.length === 1 ? first.shortLabel : String(grouped.length),
      accessibleLabel: labels + " assigned to " + first.targetName + ". " + status
        + " status. Simulated target location, not agent tracking.",
    };
  });
}
