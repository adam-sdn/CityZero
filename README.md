# CITYZERO

**An interactive urban digital twin for exploring infrastructure disruption, emergency response, and mobility scenarios in Leeds.**

CITYZERO combines a 3D map grounded in public geographic data with a deterministic city simulation and a command-centre interface. Users can inspect mapped features, run synthetic infrastructure and flood scenarios, compare pedestrian and vehicle pressure estimates, and review AI-agent recommendations before actions are applied.

> **Project status:** Demonstration-stage engineering prototype. CITYZERO is not an emergency dispatch system, live traffic service, calibrated flood model, or source of real-world safety advice.

## At a glance

- **Real geography:** Leeds district boundary, OpenStreetMap-derived features, Environment Agency terrain and flood-risk data, and mapped facilities.
- **Synthetic operations:** Six simulation districts, infrastructure networks, finite response resources, incidents, and dependencies.
- **Five deterministic policy agents:** Emergency, transport, energy, healthcare, and water.
- **Interactive map:** MapLibre GL JS with vector features, terrain, building extrusions, layers, and simulation overlays.
- **Reproducibility:** Seeded city generation, logical simulation ticks, validated commands, and regression tests.
- **Mobility scenarios:** Baseline plus university induction, an assumed Otley Run corridor, Leeds United matchday, and First Direct Arena event profiles.

## Screens and capabilities

### Leeds map

The command centre uses MapLibre GL JS to render the Leeds geographic context. The map includes local vector tiles for buildings, roads, railways, waterways, green spaces, and mapped facilities. Terrain and official planning flood zones are shown as geographic context, separate from synthetic incident effects.

Map interactions include:

- Pan, zoom, rotate, and tilt.
- Toggle geographic layers and simulation overlays.
- Inspect mapped features and their source attributes.
- View infrastructure and agent-assignment markers.
- Compare the Leeds map with a schematic simulation view.

### Simulation and response

The simulation models districts, roads, hospitals, substations, water pumps, resources, incidents, and infrastructure dependencies. Floods can affect roads and connected infrastructure. The simulation advances in logical ticks and produces state transitions that can be inspected in the command centre.

Five local policies inspect the simulation state and produce structured reports and action proposals:

| Agent | Responsibility |
| --- | --- |
| Emergency | Incident response, dispatch, evacuation, and response coordination |
| Transport | Road disruption, congestion, and vehicle reroute proposals |
| Energy | Power infrastructure and restoration proposals |
| Healthcare | Hospital capacity and healthcare continuity |
| Water | Water infrastructure and restoration proposals |

Agent proposals are treated as untrusted input. CITYZERO validates proposals and lets the simulation engine decide whether they are legal and feasible. Selecting a mobility scenario refreshes advice; it does not silently apply proposals. Applying coordinated actions is an explicit operation.

### Mobility scenarios

Mobility scenarios provide deterministic, mode-separated estimates for pedestrians and vehicles. The interface shows estimated demand, served flow, capacity, congestion, and overflow pressure where applicable.

Included profiles:

- University induction.
- Otley Run, represented by an explicitly assumed corridor.
- Leeds United matchday.
- First Direct Arena event.
- Baseline conditions.

These are **synthetic scenario estimates**, not live traffic counts, measured pedestrian volumes, official event data, or street-level forecasts. The current simulation uses 15 coarse corridors rather than a complete routable street and footway network. Agent reroutes are heuristic vehicle suggestions; pedestrian route allocation and globally optimal urban-planning plans are not implemented.

## Architecture

CITYZERO is a modular Next.js application. The simulation and AI policy modules are TypeScript domain code; the command centre is a React interface; and geographic map assets are served as static files.

```mermaid
flowchart LR
    Operator["Operator"]
    UI["Next.js / React command centre"]
    Map["MapLibre GL JS map"]
    API["Next.js simulation API"]
    Coordinator["Application coordinator"]
    AI["Five deterministic policy agents"]
    Contracts["Shared contracts and validators"]
    Engine["Authoritative simulation engine"]
    State["In-memory CityState"]
    Manifest["Geospatial manifest"]
    Tiles["Versioned static vector tiles"]
    Terrain["Local terrain and geographic layers"]

    Operator --> UI
    UI --> API
    UI --> Map
    API --> Coordinator
    Coordinator --> AI
    AI --> Contracts
    Coordinator --> Contracts
    Coordinator --> Engine
    Engine --> State
    State --> Coordinator
    Coordinator --> API
    API --> UI
    Map --> Manifest
    Manifest --> Tiles
    Map --> Terrain
```

### Command and validation sequence

```mermaid
sequenceDiagram
    actor Operator
    participant UI as Command Centre
    participant API as Simulation API
    participant C as CityzeroCoordinator
    participant A as Local Policy Agents
    participant V as Contract Validators
    participant S as Simulation Engine

    Operator->>UI: Start run or submit command
    UI->>API: GET snapshot / POST command
    API->>API: Check request size, origin, content type and JSON
    API->>V: Validate command shape and context
    V-->>API: Valid command or structured rejection
    API->>C: Execute command
    C->>A: Inspect immutable simulation observation
    A-->>C: Reports and action proposals
    C->>V: Validate proposals and coordination constraints
    V-->>C: Accepted candidates and rejected proposals
    C->>S: Apply legal proposals and command
    S->>S: Check current state, resources and domain rules
    S-->>C: Updated state and action outcomes
    C-->>API: Snapshot and outcomes
    API-->>UI: Authoritative response
    UI-->>Operator: Render state, reports and outcomes
```

Mobility scenario selection is an advice-only path: the interface requests a fresh assessment without applying proposed actions. The simulation remains the authority for action validation and state changes.

### Domain model

The following UML-style class diagram summarizes the principal shared contract relationships. The code defines these as TypeScript interfaces and discriminated unions.

```mermaid
classDiagram
    class CityState {
        +string schemaVersion
        +string runId
        +number seed
        +number tick
        +number revision
        +SimulationStatus status
        +District[] districts
        +Road[] roads
        +Facility[] facilities
        +CityResource[] resources
        +Incident[] incidents
        +AgentReport[] agentReports
        +ActionRecord[] actionRecords
        +MobilityState mobility
    }

    class District {
        +string id
        +string name
        +number population
        +number floodLevel
        +number power
        +number water
        +number healthcare
    }

    class Road {
        +string id
        +string fromDistrictId
        +string toDistrictId
        +RoadStatus status
        +number capacity
        +number load
        +number congestion
    }

    class Facility {
        +string id
        +FacilityKind kind
        +string districtId
        +InfrastructureStatus status
        +number capacity
        +string[] dependencyIds
    }

    class CityResource {
        +string id
        +ResourceKind kind
        +string status
        +string assignedTo
    }

    class Incident {
        +string id
        +string districtId
        +number severity
        +number level
        +string waveId
    }

    class AgentReport {
        +RuntimeAgentKind agentId
        +string summary
        +AgentDependency[] dependencies
        +ActionProposal[] proposals
    }

    class ActionProposal {
        +string id
        +ActionKind kind
        +string targetId
        +Priority priority
        +string rationale
    }

    class ActionOutcome {
        +string proposalId
        +ActionOutcomeCode code
        +string message
    }

    class MobilityState {
        +MobilityScenarioId scenarioId
        +number assessedAtTick
        +MobilityFlow[] flows
    }

    CityState "1" o-- "*" District
    CityState "1" o-- "*" Road
    CityState "1" o-- "*" Facility
    CityState "1" o-- "*" CityResource
    CityState "1" o-- "*" Incident
    CityState "1" o-- "*" AgentReport
    CityState "1" o-- "0..1" MobilityState
    AgentReport "1" o-- "*" ActionProposal
    AgentReport "1" o-- "*" AgentDependency
    ActionProposal --> ActionOutcome : validated into
    Facility --> District : located in
    Facility --> Facility : depends on
    Road --> District : connects
```

## Technology stack

| Area | Technology |
| --- | --- |
| Language | TypeScript with strict compiler settings |
| Web framework | Next.js 16 |
| UI | React 19 |
| Map rendering | MapLibre GL JS |
| Icons | Lucide React |
| Runtime | Node.js 22 or later |
| Unit and integration tests | Node test runner through `tsx` |
| Browser test framework | Playwright |
| Vector tile generation | Node.js scripts, `geojson-vt`, and `vt-pbf` |
| Geospatial data processing | Python geospatial pipeline; see `scripts/geospatial/requirements.txt` |
| Geographic formats | GeoJSON, GeoTIFF inputs, and gzip-compressed Mapbox Vector Tiles |
| Deployment assets | Versioned static files under `public/geospatial/tiles/` |

The repository does not currently configure a database, queue, hosted AI provider, or persistent run store.

## Getting started

### Requirements

- Node.js 22 or later.
- npm.
- Git.

### Install and run

```bash
git clone https://github.com/adam-sdn/CityZero.git
cd CityZero
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

The `predev` and `postinstall` hooks prepare the local MapLibre worker asset.

### Production build

```bash
npm run build
npm start -- -p 3000
```

### Verify changes

```bash
npm run typecheck
npm test
```

Playwright browser tests are available with:

```bash
npm run test:e2e
```

The browser test environment must have its required browser installed and available.

### Rebuild geospatial assets

The committed vector tiles are versioned static assets, so a clean application build does not need to download geographic data. To refresh the source datasets and regenerate the GIS outputs, follow the documented pipeline:

- [Geospatial pipeline](docs/geospatial/PIPELINE.md)
- [Dataset sources, licensing, and attribution](docs/geospatial/DATA_SOURCES.md)
- [Leeds delivery plan](docs/geospatial/LEEDS_PLAN.md)

The tile-generation command is:

```bash
npm run geo:tiles
```

The full source-data pipeline requires the Python dependencies documented in the repository. Large raw and intermediate GIS inputs are intentionally not stored in Git.

## API overview

The local simulation endpoint is `GET`/`POST /api/simulation`.

- `GET /api/simulation` creates a seeded simulation snapshot.
- `GET /api/simulation?runId=...` retrieves an existing in-process run.
- `POST /api/simulation` submits a validated simulation command.

The API applies request-size and content-type checks, validates command context, and returns structured outcomes. It is a prototype API backed by the server process's in-memory coordinator, not a durable multi-tenant service.

## Reproducibility and safety model

- City creation accepts a seed.
- Simulation progression uses logical ticks rather than browser wall-clock time.
- Commands carry run and revision context so stale actions can be rejected.
- Proposal structure is validated before an action is considered.
- The simulation engine checks current domain state, available resources, dependencies, and action constraints.
- Agent and action outcomes are included in the state presented to the user.
- Deterministic replay applies to the local simulation inputs and policies; it does not imply deterministic output from an external language model.

The default agent implementation is local and deterministic. It does **not** call the OpenAI API or another hosted LLM, and no API key is required to run the project.

## Geographic data and attribution

CITYZERO keeps mapped facts distinct from synthetic operational assumptions.

The geographic pipeline incorporates public datasets including:

- Office for National Statistics Leeds district boundary.
- OpenStreetMap regional features supplied through Geofabrik.
- Environment Agency terrain and flood-planning layers.
- Historic England listed-building points.

Source-specific licence, attribution, coverage, processing, and limitations are recorded in [DATA_SOURCES.md](docs/geospatial/DATA_SOURCES.md). OpenStreetMap-derived outputs retain their ODbL attribution; applicable Open Government Licence data retains its source attribution.

Mapped geography does not make the operational simulation real. Utility dependencies, response sectors, resource levels, hospital operating values, and mobility profiles are synthetic or modeled assumptions.

## Known limitations

CITYZERO is designed to demonstrate architecture and decision-validation workflows. It is not a production control system.

- Runtime agents are deterministic local policies, not autonomous LLM services.
- Simulation runs are stored in process memory and are lost when the server restarts.
- Flood, utility, healthcare, and resource behavior is synthetic, not a calibrated physical model.
- Mobility values are synthetic estimates, not observed traffic or pedestrian counts.
- The current corridor model is not a complete routable road and footway graph.
- Event focus areas and the Otley Run corridor are approximate.
- Transport suggestions are heuristics, not globally optimal urban plans.
- Terrain and building height coverage have documented resolution and source limitations.
- The application has not been designed as a safety-critical or emergency dispatch product.

## Project documentation

- [Product brief](docs/PRODUCT_BRIEF.md)
- [Architecture and boundaries](docs/ARCHITECTURE.md)
- [Shared simulation contract](docs/contracts/SIMULATION_V1.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Engineering backlog](docs/BACKLOG.md)
- [Technical decisions](docs/DECISIONS.md)
- [Team status](docs/TEAM_STATUS.md)
- [Geospatial data provenance](docs/geospatial/DATA_SOURCES.md)
- [Agent reports](docs/agent-reports/)

## Engineering quality

The current codebase includes unit and integration coverage for simulation transitions, deterministic scenarios, proposal validation, resource conflicts, infrastructure dependencies, mobility estimates, and map-data contracts.

At the mobility and map-delivery checkpoint, the recorded verification was:

- `npm run typecheck` — passed.
- `npm test` — 106 tests passed.
- `npm run build` — passed.

Browser and protected-deployment visual checks are environment-dependent and should be run against the target deployment before claiming production readiness.

## License

No project-level open-source license is declared in this repository. Geographic datasets remain subject to their own source licences and attribution requirements. Do not assume the application code is licensed for reuse without checking with the repository owner.
