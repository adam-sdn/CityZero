import { CONTRACT_VERSION, type CityResource, type CityState, type District, type Facility, type Point, type Road, type ScenarioDefinition } from "../contracts";
import { normaliseSeed, rounded, seededRandom } from "./determinism";
import { DISTRICT_BLUEPRINTS, ROAD_BLUEPRINTS } from "./scenario-data";
import { refreshMobility } from "./mobility";

/** Fixed, versioned inputs for the repeatable multi-source demonstration. */
export const CASCADE_SOURCES = [
  { districtId: "northbank", severity: 1 },
  { districtId: "east-market", severity: 1 },
] as const;

export const CASCADE_SCENARIO: Readonly<ScenarioDefinition> = {
  id: "dual-bank-cascade",
  name: "Dual-bank cascade",
  description: "Simultaneous critical floods at Northbank and East Market interrupt both electricity feeds, dependent water works, hospital backup service and connecting roads. A deterministic synthetic stress test, not a physical forecast.",
  version: "1.0",
  mapWidth: 1000,
  mapHeight: 700,
};

function point(x: number, y: number): Point {
  return { x: rounded(x * 10), y: rounded(y * 7) };
}

/** Always produces the same city for the same seed and run identity. */
export function createCity(seed: number = 42, runId?: string): CityState {
  const stableSeed = normaliseSeed(seed);
  const random = seededRandom(stableSeed);
  const districts: District[] = DISTRICT_BLUEPRINTS.map((blueprint) => {
    const { x, y } = blueprint;
    return {
      id: blueprint.id,
      name: blueprint.name,
      position: point(x, y),
      polygon: [point(x - 12, y - 13), point(x + 10, y - 13), point(x + 15, y), point(x + 10, y + 13), point(x - 12, y + 13), point(x - 15, y)],
      population: blueprint.population + Math.floor(random() * 800),
      evacuated: 0,
      floodLevel: 0,
      power: 100,
      water: 100,
      healthcare: 100,
    };
  });

  const roads: Road[] = ROAD_BLUEPRINTS.map(([id, name, fromDistrictId, toDistrictId], index) => {
    const from = districts.find((district) => district.id === fromDistrictId)!;
    const to = districts.find((district) => district.id === toDistrictId)!;
    const capacity = 140 + Math.floor(random() * 100);
    const load = Math.floor(capacity * (0.28 + random() * 0.25));
    const offset = index % 2 === 0 ? -10 : 10;
    return {
      id, name, fromDistrictId, toDistrictId,
      points: [
        { x: from.position.x, y: from.position.y + offset },
        { x: rounded((from.position.x + to.position.x) / 2), y: rounded((from.position.y + to.position.y) / 2 + offset) },
        { x: to.position.x, y: to.position.y + offset },
      ],
      status: "open",
      capacity,
      load,
      travelTime: Math.max(1, Math.ceil(Math.hypot(to.position.x - from.position.x, to.position.y - from.position.y) / 180)),
      congestion: rounded((load / capacity) * 100),
    };
  });

  const facilities: Facility[] = [
    { id: "substation-north", name: "Northbank Substation", kind: "substation", districtId: "northbank", position: point(26, 27), status: "operational", health: 100, capacity: 120, load: 82, dependencyIds: [] },
    { id: "substation-south", name: "East Grid Substation", kind: "substation", districtId: "east-market", position: point(79, 65), status: "operational", health: 100, capacity: 140, load: 94, dependencyIds: [] },
    { id: "hospital-central", name: "Civic General Hospital", kind: "hospital", districtId: "civic-centre", position: point(73, 25), status: "operational", health: 100, capacity: 180, load: 114, dependencyIds: ["substation-north"] },
    { id: "hospital-south", name: "Southbank Medical Centre", kind: "hospital", districtId: "southbank", position: point(53, 79), status: "operational", health: 100, capacity: 140, load: 88, dependencyIds: ["substation-south"] },
    { id: "pump-north", name: "West Canal Water Works", kind: "pump", districtId: "west-end", position: point(20, 63), status: "operational", health: 100, capacity: 80, load: 53, dependencyIds: ["substation-north"] },
    { id: "pump-south", name: "Southbank Water Works", kind: "pump", districtId: "southbank", position: point(45, 86), status: "operational", health: 100, capacity: 95, load: 64, dependencyIds: ["substation-south"] },
  ];

  const units: Array<[CityResource["kind"], string, string[]]> = [
    ["response_team", "Response team", ["northbank", "old-town", "southbank"]],
    ["ambulance", "Ambulance", ["civic-centre", "west-end", "southbank"]],
    ["repair_crew", "Repair crew", ["old-town", "east-market", "west-end"]],
    ["pump_crew", "Pump crew", ["northbank", "southbank", "old-town"]],
  ];
  const resources: CityResource[] = units.flatMap(([kind, label, districtIds]) => districtIds.map((districtId, index) => ({
    id: `${kind.replaceAll("_", "-")}-${index + 1}`,
    name: `${label} ${index + 1}`,
    kind,
    districtId,
    status: "available" as const,
    assignedTo: null,
    releaseTick: null,
  })));

  const city: CityState = {
    schemaVersion: CONTRACT_VERSION,
    runId: runId ?? `city-${stableSeed}-0`,
    seed: stableSeed,
    tick: 0,
    revision: 0,
    status: "ready",
    scenario: {
      id: "riverfront-flood",
      name: "Riverfront cascade",
      description: "A synthetic flood stresses transport, energy, water and healthcare. An educational model, not a physical network forecast.",
      version: "1.0",
      mapWidth: 1000,
      mapHeight: 700,
    },
    districts, roads, facilities, resources,
    incidents: [],
    events: [{ id: "event-0", tick: 0, type: "system", severity: "info", message: "City systems are nominal. Start the simulation or inject a flood to test the response.", entityIds: [] }],
    agentActivity: [],
    agentReports: [],
    actionOutcomes: [],
    commandRecords: [],
    actionRecords: [],
  };
  refreshMobility(city);
  return city;
}
