import type { CityState, MobilityFlow, MobilityScenarioId, MobilityState } from "../contracts";
import { rounded } from "./determinism";

/** Named demonstrations. Hotspots identify only coarse synthetic model sectors. */
export const MOBILITY_SCENARIOS: ReadonlyArray<{
  id: MobilityScenarioId;
  name: string;
  description: string;
  focus: string;
}> = [
  { id: "university-induction", name: "University induction", description: "Synthetic arrival and dispersal pressure near Leeds university areas.", focus: "University areas · estimated demand" },
  { id: "otley-run", name: "Otley Run", description: "An illustrative, time-phased pedestrian and vehicle scenario along an assumed corridor.", focus: "Assumed corridor · estimated demand" },
  { id: "leeds-united-matchday", name: "Leeds United matchday", description: "Synthetic arrival, peak and departure demand around Elland Road and connecting sectors.", focus: "Elland Road · estimated demand" },
  { id: "arena-event", name: "First Direct Arena event", description: "Synthetic arrival and dispersal demand around the city-centre arena area.", focus: "Arena area · estimated demand" },
];

const districts: Record<MobilityScenarioId, readonly string[]> = {
  "university-induction": ["northbank", "old-town", "civic-centre"],
  "otley-run": ["west-end", "northbank", "old-town", "civic-centre"],
  "leeds-united-matchday": ["west-end", "southbank", "east-market"],
  "arena-event": ["northbank", "old-town", "civic-centre", "east-market"],
};

const phases: ReadonlyArray<{ name: string; vehicle: number; pedestrian: number }> = [
  { name: "early arrivals", vehicle: 0.22, pedestrian: 0.28 },
  { name: "arrivals", vehicle: 0.48, pedestrian: 0.62 },
  { name: "peak arrival", vehicle: 0.76, pedestrian: 0.92 },
  { name: "event peak", vehicle: 0.35, pedestrian: 0.46 },
  { name: "dispersal", vehicle: 0.62, pedestrian: 0.78 },
  { name: "late dispersal", vehicle: 0.38, pedestrian: 0.48 },
  { name: "background", vehicle: 0.12, pedestrian: 0.16 },
  { name: "background", vehicle: 0.12, pedestrian: 0.16 },
];

function stableUnit(seed: number, scenarioId: string, roadId: string): number {
  let hash = (seed ^ 2166136261) >>> 0;
  for (const char of `${scenarioId}:${roadId}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash / 0xffffffff;
}

function sectorWeight(state: CityState, scenarioId: MobilityScenarioId, road: CityState["roads"][number]): number {
  const focus = districts[scenarioId];
  const endpoints = [road.fromDistrictId, road.toDistrictId];
  const matches = endpoints.filter((id) => focus.includes(id)).length;
  if (scenarioId === "otley-run") {
    // The demonstration's assumed corridor progresses across synthetic sectors.
    const elapsed = (state.tick - (state.mobility?.startedAtTick ?? state.tick) + 8) % 8;
    const movingFocus = ["west-end", "northbank", "northbank", "old-town", "old-town", "civic-centre", "civic-centre", "old-town"][elapsed];
    return endpoints.includes(movingFocus) ? 1 : matches ? 0.38 : 0.12;
  }
  return matches === 2 ? 1 : matches === 1 ? 0.72 : 0.18;
}

function scenarioDemand(state: CityState, road: CityState["roads"][number], baseline: number): {
  vehicle: number; pedestrians: number; phase: string;
} {
  const scenarioId = state.mobility?.scenarioId;
  const startedAtTick = state.mobility?.startedAtTick ?? state.tick;
  if (!scenarioId) return { vehicle: baseline, pedestrians: 0, phase: "baseline" };
  const elapsed = Math.max(0, state.tick - startedAtTick);
  const phase = phases[elapsed % phases.length];
  const weight = sectorWeight(state, scenarioId, road);
  const variation = 0.9 + stableUnit(state.seed, scenarioId, road.id) * 0.2;
  const vehicle = rounded(baseline + road.capacity * phase.vehicle * weight * variation);
  const pedestrianCapacity = Math.max(180, Math.round(road.capacity * 2.8));
  const basePedestrians = Math.round(pedestrianCapacity * 0.08);
  // Event crowd estimates can exceed modeled capacity; congestion is allowed to
  // exceed 100% so unmet pressure stays visible rather than disappearing.
  const pedestrians = Math.round(basePedestrians + pedestrianCapacity * phase.pedestrian * weight * variation * (scenarioId === "otley-run" ? 1.25 : 1));
  return { vehicle, pedestrians, phase: phase.name };
}

/** Recompute separate, deterministic mode estimates for the current logical tick. */
export function refreshMobility(state: CityState): MobilityState {
  const scenarioId = state.mobility?.scenarioId ?? null;
  const prior = new Map(state.mobility?.flows.map((flow) => [flow.roadId, flow]) ?? []);
  let activePhase = "baseline";
  const flows: MobilityFlow[] = state.roads.map((road) => {
    const previousFlow = prior.get(road.id);
    const baseline = previousFlow?.baselineVehicleDemandPerTick ?? road.load;
    const routingAdjustment = previousFlow?.vehicleRoutingAdjustmentPerTick ?? 0;
    const demand = scenarioDemand(state, road, baseline);
    activePhase = demand.phase;
    const vehicleCapacity = road.capacity;
    const effectiveVehicleCapacity = vehicleCapacity * (road.status === "restricted" ? 0.45 : 1);
    const pedestrianCapacity = Math.max(180, Math.round(road.capacity * 2.8));
    const routedVehicleDemand = Math.max(0, rounded(demand.vehicle + routingAdjustment));
    const actualVehicleLoad = road.status === "blocked" ? 0 : Math.min(effectiveVehicleCapacity, routedVehicleDemand);
    road.load = actualVehicleLoad;
    road.congestion = road.status === "blocked" ? 100 : rounded(Math.min(100, actualVehicleLoad / Math.max(1, effectiveVehicleCapacity) * 100));
    const from = state.districts.find((district) => district.id === road.fromDistrictId)!;
    const to = state.districts.find((district) => district.id === road.toDistrictId)!;
    const baseTicks = Math.max(1, Math.ceil(Math.hypot(to.position.x - from.position.x, to.position.y - from.position.y) / 180));
    road.travelTime = road.status === "blocked" ? baseTicks * 4 : Math.ceil(baseTicks * (1 + road.congestion / 100));
    const pedestrianServed = road.status === "blocked" ? 0 : Math.min(pedestrianCapacity, demand.pedestrians);
    return {
      roadId: road.id,
      baselineVehicleDemandPerTick: baseline,
      vehicleDemandPerTick: routedVehicleDemand,
      vehicleRoutingAdjustmentPerTick: routingAdjustment,
      vehicleServedPerTick: actualVehicleLoad,
      vehicleCapacityPerTick: vehicleCapacity,
      vehicleCongestion: road.status === "blocked" ? 100 : rounded(Math.min(200, routedVehicleDemand / Math.max(1, effectiveVehicleCapacity) * 100)),
      pedestrianDemandPerTick: demand.pedestrians,
      pedestrianServedPerTick: pedestrianServed,
      pedestrianUnservedPerTick: Math.max(0, demand.pedestrians - pedestrianServed),
      pedestrianCapacityPerTick: pedestrianCapacity,
      pedestrianCongestion: road.status === "blocked" ? 100 : rounded(Math.min(200, demand.pedestrians / pedestrianCapacity * 100)),
    };
  });
  state.mobility = {
    scenarioId,
    startedAtTick: scenarioId ? state.mobility?.startedAtTick ?? state.tick : null,
    assessedAtTick: state.tick,
    phase: activePhase,
    provenance: "synthetic-scenario-estimate",
    flows,
  };
  return state.mobility;
}
