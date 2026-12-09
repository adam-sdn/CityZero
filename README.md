# CityZero

## CITYZERO simulation foundation

Interactive synthetic urban digital twin with six districts, roads, power, water,
hospitals, finite resources and five deterministic emergency-response policies.

### Run locally

Requires Node 22+ and npm. From this directory:

```powershell
npm ci
npm run build
npm start -- -p 3000
```

Open http://127.0.0.1:3000. Run the simulation, select a district/severity, trigger a
flood and inspect validated actions. Pause/step, recovery and reset are available.
`npm run dev` starts the editing server.

### Verify

```powershell
npm test
npm run typecheck
npm run test:e2e
```

Browser tests use installed Microsoft Edge and the running local server (or start
a development server if none exists). Seeds and ordered inputs make replay testable.

The agents are local deterministic policies; no external LLM is configured. Runs
are in-memory and disappear on server restart. This is a synthetic operational
model, not a calibrated physical forecast. No paid integration is needed.

See [milestone report](docs/MILESTONE_1_REPORT.md),
[task plan](docs/MILESTONE_1_PLAN.md) and
[shared contract](docs/contracts/SIMULATION_V1.md).

## Demonstration-ready command centre

CITYZERO uses the permanent teal/navy Liquid Glass identity defined in
[design system](docs/DESIGN_SYSTEM.md). The map remains the main instrument;
floating panels expose crisis controls, response agents and network health.
Typography, surfaces, spacing, controls and reduced-motion behaviour share tokens.

### Repeatable Cascade Mode demonstration

1. Start the local app and choose **Run simulation**.
2. Choose **Trigger cascade scenario**. The fixed Dual-bank cascade introduces
   simultaneous critical floods at Northbank and East Market, using one flood wave.
3. **Pause** to inspect committed state. Roads close, both electricity feeds fail,
   dependent water works lose service and hospital backup service is degraded.
4. Inspect each response agent for observations, dependencies and structured action
   proposals. Applied/rejected outcomes come from engine validation; scarce crews
   cannot be spent twice. These are local autonomous heuristic policies.
5. Use **Step** to observe changing conditions and new decisions. **Coordinate response**
   requests another round explicitly. **Advance recovery** mitigates the crisis;
   step until incidents, infrastructure and units recover.
6. **Reset city** restores the baseline with the same seed and a fresh run identity.

Use the same seed and ordered commands for reproducible synthetic results.
The model is intended for demonstrations, not real emergency decisions or calibrated
flood forecasting. Single-process in-memory runs reset when the server restarts;
no paid provider, external deployment or production durability is implied.

[Current task plan](docs/V2_PLAN.md) records acceptance criteria and ownership.

## Leeds 3D digital twin

The primary map now uses MapLibre GL JS with actual ONS/OSM geography and local
EA LiDAR-derived terrain. Its full district layers include source-derived building
footprints, roads, rail, water, parks and mapped facilities. Click a building or
use **Map layers and geographic features** for the keyboard-accessible bounded
catalogue. Rotate/zoom/tilt with the camera controls; **Leeds boundary** shows
administrative coverage. Toggle official EA planning flood zones separately from
synthetic simulated impacts; optional Historic England listing points remain a
separate source. Attribution and coverage are available below the map.

A new browser session creates a Leeds-context run. For a prior stored schematic
run, use **Enable Leeds context** explicitly. **Simulation schematic** retains the
synthetic laboratory view. Flood/Cascade controls and validated agent responses
continue to work; the six operational response sectors and utility/capacity models
are synthetic. Geographic source IDs, estimate labels and operational overlays
make this distinction visible. Leeds general hospital operating values are model
assumptions, not live NHS status. No real emergency advice is implied.

### Rebuild local spatial data

Follow [pipeline instructions](docs/geospatial/PIPELINE.md) to create the pinned
Python GIS environment and ingest the verified public data. Then run:

```powershell
.\.venv-geospatial\Scripts\python.exe scripts/geospatial/acquire_heritage.py
.\.venv-geospatial\Scripts\python.exe src/geospatial/generate-index.py
.\.venv-geospatial\Scripts\python.exe scripts/geospatial/build_overview.py
npm run geo:tiles
```

Large raw and intermediate GIS inputs remain ignored by Git. The reproducible,
versioned MVT outputs are published under `public/geospatial/tiles/` so clean
Git-based Vercel deployments include the map assets. `npm run geo:tiles` rebuilds
them from the processed borough inputs; the pipeline does not call a paid provider
or download tiles during normal operation. Native MVT
zoom14 is overzoomed at closer camera views. Height tagging is incomplete; source
heights are distinguished from levels/LiDAR/default estimates. Terrain comes from
a downsampled 2022 composite; centre-only sampling and synthetic operational
coverage must not be mistaken for a new full-city survey or photorealistic model.

[Source provenance and licences](docs/geospatial/DATA_SOURCES.md) ·
[Research and architecture](docs/geospatial/RESEARCH_ARCHITECTURE.md) ·
[Leeds delivery plan](docs/geospatial/LEEDS_PLAN.md).
