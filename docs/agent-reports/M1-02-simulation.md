# M1-02: Deterministic simulation foundation

Date: 2026-12-06
Agent/role: simulation_engineer, following configured simulation-engineer
Assigned scope: deterministic synthetic city, infrastructure, flood events, validated actions and resource accounting
Status: complete for integration and independent QA; milestone acceptance belongs to the orchestrator

## Outcome

Implemented an immutable simulation engine with six seeded districts, fifteen road
corridors, two hospitals, two substations, two water facilities and twelve indivisible
dispatchable units. Floods propagate across district boundaries over logical ticks,
close roads, disable substations and visibly affect dependent water and healthcare.
Operator recovery contains flood sources and produces staged, stable restoration.

Runtime agent proposals pass shared structural validation, capability checks,
run/revision checks, legal-target preconditions and unit-resource admission before
application. Same-revision batches execute by priority and stable domain/identifier
ordering; conflicting targets and unavailable units are rejected. Command and action
ledgers prevent retries from applying twice. Reset creates a fresh run generation.

## Changes and ownership

Created only the assigned simulation files and this report:

- `src/simulation/index.ts`: public exports.
- `src/simulation/scenario.ts`: seeded city creation and coherent entity references.
- `src/simulation/scenario-data.ts`: synthetic topology and bounded flood adjacency.
- `src/simulation/determinism.ts`: seed, numeric and deterministic-random helpers.
- `src/simulation/engine.ts`: command admission, clock, cascades, recovery, actions and audit.
- `src/simulation/engine.test.ts`: fourteen focused implementation verification tests.
- `docs/agent-reports/M1-02-simulation.md`: this report.

No contract, application/API, UI, package, independent QA file or project configuration
was edited by this worker. No deployment, paid API, model call or Git commit was made.

## Interfaces and dependencies

The engine consumes the architect-owned `src/contracts/index.ts` without maintaining
duplicate shared types or schema validators. Exports:

```typescript
createCity(seed?: number, runId?: string): CityState
applyCommand(state: CityState, command: SimulationCommand): SimulationResult
applyProposals(state: CityState, proposals: unknown[]): SimulationResult
```

`SimulationResult` contains `state`, request `outcomes` and optional `error`.
Rejected operator commands return the exact original state. Rejected-only action
batches preserve all districts, roads, facilities, resources, incidents, tick and
status; they may append audit outcomes/activity and increment the audit revision.
Identical action retries return the original recorded outcome without changing state.

The application service owns request ordering and API responses. A fresh `coordinate`
command is admitted/recorded by the engine; the service then obtains policies for
the resulting snapshot and applies their proposals once. That policy/provider
boundary stays outside simulation. Coordination semantics were confirmed with the
orchestrator and action/resource semantics with the AI engineer.

| Runtime agent | Legal action / target / unit |
| --- | --- |
| emergency | evacuate / exposed district / response_team |
| transport | clear_road / restricted or blocked road below unsafe flood depth / repair_crew; reroute / congested or restricted road / no unit |
| energy | restore_power / damaged substation / repair_crew |
| healthcare | dispatch / available hospital with patient load / ambulance |
| water | deploy_pump / flooded district / pump_crew; restore_water / impaired pump with upstream electricity / pump_crew |

Units remain deployed for three logical ticks, then become available at their
destination. Different proposals cannot spend the same unit. Rerouting uses a
connected alternate path in the road graph and available corridor capacity.

## Verification evidence

Passed:

```powershell
node_modules\.bin\tsx.cmd --test src\simulation\engine.test.ts
node_modules\.bin\tsc.cmd --noEmit --incremental false
```

The implementation suite passed **14/14 tests**, zero failures/skips. TypeScript
returned exit code 0 at the integration snapshot tested. Covered:

- Seeded city determinism, topology/reference integrity and separate object ownership.
- Pause/start versus logical stepping and immutable transitions from frozen inputs.
- Immediate flood effects, district-to-district propagation and bounded 100-tick runs.
- Staged recovery convergence and continued stability after restoration.
- Valid same-revision batches and three-tick unit release.
- Stable priority conflicts, reversed input ordering and no double allocation.
- Stale context, wrong run, wrong capability, wrong unit and malformed/unknown fields.
- Proposal/command idempotency and identity reuse with altered content.
- Reset generation isolation and late-response rejection.
- Deterministic replay of the same recorded command/action sequence.
- Connected transport alternatives and disconnected-capacity rejection.
- Explicit reinjection into a contained district without competing recovery logic.

A direct smoke check also observed six districts, fifteen roads, six facilities and
a severity-1 Northbank flood at 78%: the north substation and north pump became
offline, Civic General Hospital became degraded and human-readable events explained
the resulting infrastructure dependencies.

These are implementer checks. Independent QA, application integration and browser
verification remain assigned to other owners and are not claimed by this report.

## Risks, blockers and required fixes

No known blocker remains for integration. The simulation is a synthetic educational
model, not an electrical, hydraulic, medical or traffic forecast. Capacity units and
service percentages follow the shared contract.

Transport rerouting checks graph connectivity. Response-unit dispatch uses a global
availability pool and does not yet calculate travel paths or travel-time arrival.
Operator `recover` is an explicit scenario intervention; runtime agents still use
accounted units and validated actions. No persistence or multi-process concurrency
guarantee is provided by these pure functions; the application boundary must enforce
its single-writer policy.

Timeline and agent-activity presentation histories retain the latest 300 entries.
Command/action ledgers retain this local run's identities for retry safety; long-run
retention/persistence policy remains future infrastructure work.

## Improvement proposals

- Add travel-time-aware unit dispatch as a separately scoped model extension after
  the current resource and route behaviour is independently verified.
- Add recorded-run export/import if users need cross-restart replay; preserve seed,
  run identity, rules version and ordered inputs rather than regenerating AI output.

Neither proposal was implemented or added to the MVP by this worker.

## Handoff

Orchestrator: integrate the pure exports into the single-writer application service,
attach coordinated agent reports/activity and preserve command retry semantics.
QA: independently verify action/domain rejection boundaries, resource conflicts,
recovery and reset through both pure functions and the API/UI. Only the orchestrator
may accept the milestone after those integration checks.
