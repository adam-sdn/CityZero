# CITYZERO simulation contract v1

Task: M1-01. Date: 2026-12-06. Canonical definitions:
`src/contracts/index.ts`. Owner: systems architect. Consumers: simulation, runtime
AI, frontend, application/API and independent QA. Status: coordinated M1 interface;
milestone acceptance remains with the orchestrator.

The latest user-authorised simulation-foundation milestone supersedes the earlier
one-domain planning proposal. It includes a synthetic city, roads, hospitals,
electricity and water facilities, flood incidents and five offline runtime agents.
This contract adds no external provider, paid service or deployment.

## Shared model and units

`CityState` is a JSON-compatible snapshot with `schemaVersion: "1.0"`, `runId`,
`seed`, logical `tick`, monotonically increasing `revision`, lifecycle `status`
(`ready`, `running`, `paused`) and scenario metadata. It contains arrays of districts,
roads, facilities, resources, incidents, events, agent activity/reports, action
outcomes and idempotency records. No wall-clock timestamp is required for replay.

| Entity | Shared fields and units |
| --- | --- |
| District | Stable ID/name, position/polygon, people (`population`, `evacuated`), flood level and power/water/healthcare service availability in 0..100 percent |
| Road | Stable ID/name, endpoint district IDs and polyline; `open`, `restricted` or `blocked`; capacity/load in vehicles per logical tick, travel time in ticks, congestion in percent |
| Facility | `hospital`, `substation` or `pump`; district/position; condition `operational`, `degraded`, `offline` or `recovering`; health in percent; capacity/load in beds, MW or ML/day respectively; upstream facility `dependencyIds` |
| Resource | One indivisible ambulance, response team, repair crew or pump crew; district, `available`/`deployed`, target assignment and logical release tick (nullable) |
| Incident | Flood, district, affected entity IDs, logical start tick, severity and `active`/`contained`/`resolved` lifecycle |
| Event | Deterministic ID/tick/type/severity/message, entity IDs and optional action/agent correlation |
| Agent report | Agent identity, tick, observations, dependency reasons, proposals and summary |
| Agent activity | Observation/proposal/application/rejection/idle status, message, dependency agents, priority and optional action correlation |

Coordinates are synthetic units in the scenario's map view box (initial convention
1000 by 700), never latitude/longitude. IDs must resolve to the same run. A resource
unit cannot be assigned twice; available units have no active assignment/release
tick. Simulation owns these domain invariants and all actual transitions.

**Priority and flood severity ordering:** 1 = highest/critical, 2 = moderate,
3 = lowest/minor. `Priority` and `FloodSeverity` are distinct semantic aliases of
the same numeric range. UI labels must preserve this ordering.

**Flood-wave identity (REV-FIX-04):** engine-created incidents carry `waveId`; the
field is optional only for compatibility with older snapshots/fixtures. Every new
operator flood command starts a deterministic wave, and propagated incidents inherit
that identity. A contained/resolved district is protected from reinfection by the
same wave, but a later wave may flood it again. There is at most one unresolved
incident per district: a new wave can reopen/retag a contained incident, while an
already-active district does not receive a second active incident. Historical
resolved incidents remain in the snapshot and do not grant permanent immunity.

## Runtime agents and action proposals

Exactly five runtime agent kinds are defined: `emergency`, `transport`, `energy`,
`healthcare`, `water`. They are product agents, distinct from Codex engineering roles.
Each reports observations, proposals and dependencies through the shared model.

An `ActionProposal` carries `id`, `runId`, `expectedRevision`, `agentId`, `kind`,
`targetId`, unique `resourceIds`, `priority`, `reason` and `expectedImpact`.
The last two fields explain an intended decision, not proof of its application.

Allowed action vocabulary: `dispatch`, `reroute`, `restore_power`, `restore_water`,
`clear_road`, `evacuate`, `deploy_pump`. Empty `resourceIds` is structurally valid;
the simulation enforces action-specific requirements and agent capabilities.

Suggested domain mapping is emergency/evacuate, transport/reroute or clear-road,
energy/restore-power, healthcare/dispatch, water/restore-water or deploy-pump.
The engine's capability table is authoritative and independently tested. Structural
acceptance alone never authorises a known agent to perform every known action.

`validateActionProposal(unknown)` returns `{ valid: true, value }` or
`{ valid: false, issues }`. It rejects unknown fields, unsupported identities/actions,
invalid/missing IDs, negative or nonfinite revisions, invalid priority, duplicate or
malformed resource IDs, more than 20 resource IDs, and empty/overlong explanations.
It performs no mutation and makes no infrastructure, ownership or resource claims.

## Commands and API boundary

All `SimulationCommand` variants require `id`, `runId` and `expectedRevision`:

| `type` | Additional fields |
| --- | --- |
| `start`, `pause`, `coordinate`, `recover` | None |
| `step` | Optional `ticks`, integer 1..100; engine defaults to one |
| `flood` | `districtId`, `severity` (1 critical, 2 moderate, 3 minor) |
| `reset` | `seed`, unsigned 32-bit integer |

`validateSimulationCommand(unknown)` rejects malformed variants and unknown fields.
Domain/lifecycle/context checks remain in the simulation/application boundary.

The pure engine returns `SimulationResult`:
`{ state, outcomes, error?: { code, message, issues? } }`.
Shared integration signatures are:

```typescript
createCity(seed?: number, runId?: string): CityState;
applyCommand(state: CityState, command: SimulationCommand): SimulationResult;
applyProposals(state: CityState, proposals: unknown[]): SimulationResult;
```

These functions are implemented by the simulation owner, not by the contract file.
The application owner composes the engine and offline agents and turns results into
the API union:

```typescript
type SimulationApiResponse =
  | { ok: true; state: CityState; outcomes: ActionOutcome[] }
  | { ok: false; error: { code: string; message: string; issues?: string[] }; state?: CityState };
```

For snapshot reads, outcomes is empty. For command responses it contains results
from the current request, while `state.actionOutcomes` contains retained action history.
Error snapshots may help clients refresh stale context. HTTP status/transport and
session storage are owned by the application boundary; they do not alter these types.

## Atomic batches, retries and rejection

Every proposal in a coordination batch observes the same base revision. Validate
against that base, then order by priority, stable runtime-agent order and proposal
ID. Recheck domain/resource availability after earlier accepted actions in the same
transaction. Commit the final transition and new outcome records at one revision.
Do not hold a commit boundary across external calls; this milestone uses offline AI.

`ActionOutcome` distinguishes `applied` from `rejected`, with a typed code/message,
authoritative tick/revision, agent/target and resource IDs. Rejected proposals never
alter districts, roads, facilities, resources or incidents. New rejection audit records
may still advance the revision; a rejected command instead returns its exact input
state and an error. The UI must not equate submitted/proposed with applied.

Idempotency records are part of `CityState`:

- `commandRecords`: original command ID, canonical fingerprint, committed revision
  and outcomes.
- `actionRecords`: original proposal and its outcome.

Look up an existing identity before treating its original revision as stale. Exact
retries return prior outcomes and leave the current state unchanged. Reusing an ID
with changed content is rejected. Retain records for the run lifetime; reset creates
a fresh run and retains the reset command's record so its retry cannot reset again.
Old-run proposals cannot mutate a new run. Never rewind state to a cached old snapshot.

The initial guarantee is deterministic, process-local single-writer execution, not
crash durability or safe multi-process storage. API/session storage must preserve
this boundary. Real provider integration and durable/multi-user hosting require
separately reviewed work.

## Verification and change coordination

Independent QA should verify malformed/unknown inputs, forbidden agent/action pairs,
unknown targets, resource shortage/duplicates, same-base conflicts, stale context,
exact retries, changed-content identity reuse, reset safety and deterministic replay.
Replay uses the same seed and ordered commands/proposals, not regenerated AI output.

The contract module has no runtime library dependencies. It provides structural
validators only; it does not validate imported arbitrary city snapshots or replace
domain checks. A full simulation/AI/API/UI integration check remains required.

Coordinate any field/enum change with every consumer before editing this source.
The orchestrator owns integration and approval; only one writer edits shared contracts.


## Additive Cascade Mode command (V2)

`{ id, runId, expectedRevision, type: "cascade" }` uses the same strict context,
unknown-field rejection, idempotency and stale-revision rules as existing commands.
No caller-provided topology, severity or effect payload is accepted. Simulation
owns a versioned fixed simultaneous critical flood preset (Northbank and East
Market), one shared wave and one command admission; facilities, resources,
incidents and events retain existing shapes. Existing flood behaviour is preserved.
Application auto-coordinates all five policies after a running cascade command;
paused/ready runs can be explicitly coordinated. Engine remains final action
validator and sole authoritative state writer. UI displays committed results only.


## Optional Leeds geographic context

GET creation accepts geography=leeds or schematic; omitted retains the schematic
API default for existing callers. The UI explicitly requests Leeds for new runs.
An existing run may enable geography with the context/idempotency-validated
`enable_leeds` command. Reset preserves the selected geographic context; enabling
cannot silently transform a schematic flood that lies outside mapped river scope.

CityState.geography contains a bounded source-pinned index of six synthetic
response sectors, at most16real source segments per synthetic road aggregate and
source-matched hospital IDs. It is not a full GIS snapshot or a verified navigable
road network. Optional action.sourceFeatureIds accepts at most16unique bounded
source IDs. Transport/medical proposals must supply exactly the current allowed
IDs; the engine rechecks geometry/coverage/access and fingerprints the IDs for
retry identity. Unknown coverage is not assumed safe. Other synthetic actions
cannot impersonate verified assets using arbitrary source IDs.

The operational flood footprint is a documented hypothetical350m buffer around
actual named river/canal geometry clipped to synthetic sectors. Rendering and
eligibility use the same source-linked geometry; footprint-empty sectors cannot
receive river flood propagation or direct river-flood commands. This is distinct
from official EA planning-risk geometry, and neither indicates live flooding.
Actual hospital positions are sourced; capacities, resource routes, outages and
response outcomes remain synthetic model behaviour. Provider output remains
untrusted and cannot mutate the geographical source data or canonical city state.
