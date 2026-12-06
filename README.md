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
