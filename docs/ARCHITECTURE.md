# CityZero architecture and boundaries

Updated: 2026-12-06. Owner: systems-architect; integration authority: Chief Engineering Orchestrator.

## Current state

Milestone 1 development is authorised. Adopt the TypeScript/Next.js modular design,
canonical model in `src/contracts/index.ts` and specification in
`docs/contracts/SIMULATION_V1.md`. The full authorised infrastructure/flood scope
supersedes the earlier one-domain proposal below.

Implementation areas: `src/simulation/` for deterministic state transitions;
`src/ai/` for five local policy agents; `src/application/` and API routes for one
process-local run coordinator; `src/components/` for the command centre; `tests/`
for independent verification. The orchestrator owns application/API composition
for this milestone. Production durability, real model providers and deployment
are not introduced. Use `MILESTONE_1_PLAN.md` for the active quality gate.

## Reviewed stability refinements

The engineering review accepted compact retry metadata, command admission isolation,
engine-authoritative untrusted requests, wave-scoped containment and mixed event
identities. Frontend read/body waits are bounded to 12 seconds; unknown outcomes
block mutations until authoritative refresh. Command/snapshot envelopes remain
compatible; Incident.waveId is optional and additive. See ENGINEERING_REVIEW.md.

## Responsibility boundaries

| Owner | Responsibility | Coordination required |
| --- | --- | --- |
| Chief Engineering Orchestrator | Vision, global backlog, priorities, assignments, dependencies, integration, QA requests, fixes, milestone acceptance | Defines each task's deliverables and file ownership before work starts |
| systems-architect | Architecture, module boundaries, data models, API contracts, dependency planning, architecture documentation | Agrees interfaces with affected specialists before implementation |
| ai-engineer | Runtime AI, emergency-response agents, orchestration, structured outputs, tool calling, decision validation | Consumes agreed simulation and tool interfaces; does not redefine another domain unilaterally |
| simulation-engineer | City and infrastructure models, roads, power, water, healthcare, emergencies, resources, cascading failures | Agrees state, event, action, and validation boundaries with architecture and AI/frontend owners |
| frontend-engineer | Map, command centre, monitoring, event feed, crisis controls, analytics; Next.js/React compatibility | Uses agreed data and action contracts; coordinates cross-domain changes |
| qa-engineer | Unit, integration, simulation, AI validation, regression, edge and adversarial testing; weakness reports | Independently verifies important changes against accepted criteria |

These responsibility areas are assigned implementation modules for the authorised foundation; progress and acceptance remain evidence-based.

## Interface-first development

1. Orchestrator scopes a task, assigns an owner and files, and identifies dependencies.
2. systems-architect and affected owners agree the smallest necessary data/action/event contracts in `docs/contracts/`.
3. Record inputs, outputs, validation, errors, ownership, and compatibility expectations; link the contract from dependent tasks.
4. Begin dependent parallel implementation only after the relevant contract is agreed.
5. Coordinate changes with all consumers, update the contract and decision record, and verify integrations before acceptance.

The canonical V1 contract is agreed for implementation; shared changes require coordination and consumer verification.

## Collaboration and execution

Avoid concurrent edits to the same files. Specialists report achievements, evidence, blockers, dependencies, and improvement proposals using `docs/agent-reports/README.md`. The orchestrator integrates the result and asks QA to independently check important changes.

Specialists inherit the parent's model, permissions, and sandbox unless the user or applicable instructions explicitly authorise a supported override. This setup defines no overrides. Configuration cannot grant additional permissions. The project requests five concurrent subagents, excluding the primary; actual concurrency is constrained by the host. The setup chat exposed four total agent slots on 2026-12-06, allowing at most three specialists alongside the orchestrator in that session. This observation is not a permanent repository limit. Queue or reuse specialists within each session's actual capacity.

## Historical initial technical architecture proposal

Historical status: proposed before Milestone 1 authorisation. The current-state section and M1 decisions supersede narrower scope and unadopted stack text below. Basis: investigations INIT-01A through INIT-01E
and the orchestrator comparison in `agent-reports/INIT-02-orchestrator-review.md`.
All technical choices in this section are recommendations for the first agreed
scenario. They do not authorise implementation, deployment or paid services.

### Assumptions and first scenario

Recommend a local, single-operator, synthetic-city demonstration first. Select one
infrastructure domain and one emergency with measurable outcomes before coding.
For example, a small road graph with one closure and one emergency-response resource
could exercise a route/resource decision. This is a candidate scenario, not an
accepted MVP or a claim of real-world engineering fidelity.

Users, scale, fidelity, autonomy, durability, geographic accuracy, device targets
and performance budgets remain open. Adding power, water, healthcare coupling or
multiple runtime agents requires separately scoped work.

### Logical modules and data flow

Recommend one modular application with framework-independent domain logic and one
authoritative simulation writer per run. Do not introduce independently deployed
services or a multi-package build merely to mirror the engineering team.

```mermaid
flowchart LR
    UI["Command centre: map, list, controls, activity"] -->|"operator commands"| C["Run coordinator / application boundary"]
    C -->|"observation"| AI["Offline policy / future provider adapter"]
    AI -->|"action proposal"| C
    C -->|"ordered validated input"| S["Authoritative simulation kernel"]
    S -->|"next state and outcomes"| C
    C --> R["Run records and read models"]
    R -->|"versioned snapshot / command outcomes"| UI
```

| Module | Owns | Must not own |
| --- | --- | --- |
| Shared contracts | IDs, units, logical time, scenario/input/output vocabulary, errors and compatibility examples | Domain state changes or framework-specific objects |
| Simulation | Scenario state, topology, resource accounting, clock, deterministic transition rules and bounded cascades | Provider calls, browser timers or UI presentation |
| AI policy/adapters | Observations to proposals, structural output checks, bounded failures and evaluation inputs | Direct state mutation or final domain legality |
| Application coordinator | Run lifecycle, command admission/context, ordering, idempotency and commit/publication sequencing | Duplicated simulation rules or provider-specific policy |
| Run-record adapter | Snapshot and input/outcome records behind a storage interface | Treating an in-memory prototype as durable production storage |
| Frontend | Read-model adapters, map/list, selection/filter state, command states and accessible presentation | Authoritative resources, clock advancement or optimistic claims of application |
| QA | Independent contract, invariant, replay and observable-outcome verification | Accepting its own implementation without another verifier |

### Candidate stack and process boundary

Recommend TypeScript modules and a Next.js/React command-centre shell as the first
candidate, subject to scope agreement. Start with a single package and explicit
module imports; additional workspaces/project references are optional. No framework,
runtime version, package manager, map library or test runner is selected or installed.

If Next.js is adopted, interactive map/control code uses the client boundary while
provider credentials remain server-side. These boundaries are described by the
[Next.js documentation](https://nextjs.org/docs/app/getting-started/server-and-client-components).
The proposed module separation can use normal
[TypeScript modules](https://www.typescriptlang.org/docs/handbook/2/modules.html).

The deployment/process model is unresolved. A long-lived local session runner is
the proposed host for authoritative state; do not assume an ephemeral route handler
or browser component owns it safely. Decide how the UI reaches that runner during
scaffolding. If a different deployment model is chosen, agree state ownership and
durability before integration. A worker/process split is a measured performance
option, not an initial requirement. No external deployment is authorised.

### Contract topics before parallel implementation

These are design topics, not agreed payload schemas:

| Boundary | Topics and acceptance examples | Producer / consumers |
| --- | --- | --- |
| Scenario definition | Synthetic topology, coordinate convention, units, initial resources, rule/scenario version and seed | Simulation / all specialists |
| Snapshot or observation | Run identity, state revision, logical time, entity IDs and consistent resource/status values | Simulation via coordinator / UI and AI |
| Command or proposal | Identity, run context, expected revision, action kind, parameters and caller capability | Operator UI or AI / coordinator and simulation |
| Validation/outcome | Pending/rejected/applied/failed semantics, reasons, authoritative revision and repeat-delivery result | Coordinator and simulation / UI, AI and QA |
| Events/read models | Per-run ordering, causal/correlation IDs, snapshot alignment and gap/reconnect behaviour | Coordinator / UI, replay and QA |

Choose one machine-readable contract source plus examples, then derive/check
language types, runtime validators and fixtures from it. Do not maintain independent
UI, AI and simulation schema copies. JSON Schema is one candidate for runtime data
structure validation; business invariants remain separate.
[JSON Schema documentation](https://json-schema.org/understanding-json-schema/about)
Provider-specific schema restrictions need an adapter if a provider is later approved.

### Action safety and run lifecycle

1. Obtain an immutable observation and revision; external decision generation, if
   later introduced, occurs outside the simulation's commit boundary.
2. Validate output structure and allowed tool/action kinds. No scenario text or
   generated output can create arbitrary tools or unrestricted code execution.
3. Admit the command through the coordinator: validate run/generation context,
   capability, command identity and expected revision. A retry of the same identity
   returns the defined prior result; identity reuse with different content is rejected.
4. In the single-writer boundary, recheck current context and domain preconditions,
   compute the transition, and commit state plus command outcome/idempotency record
   together. Rejected commands do not mutate state. Resource/capacity rules belong
   to simulation. No lock spans a provider/network call.
5. Publish the committed outcome/read model. The UI marks a change applied only
   after authoritative confirmation. A stale proposal is rejected or re-observed,
   not silently applied to a different state.
6. Pause/reset/stop must define the fate of pending decisions; late responses from
   an obsolete run/generation cannot affect the current run.

For an in-memory local prototype, atomicity is process-local and does not establish
crash durability or cross-process concurrency guarantees. Stronger persistence and
multiple writers require a reviewed storage/transaction design before adoption.

### Time, reproducibility and cascading failures

Use logical simulation time, explicit random inputs and stable input/event ordering.
Rendering timers may animate presentation but never advance canonical state.
Record the scenario/rule version, seed, ordered commands/external inputs and the AI
outputs actually used. Replay consumes recorded decisions rather than regenerating
model output; deterministic simulation does not imply deterministic model responses.

Resource invariants include agreed units, nonnegative quantities, capacity bounds
and applicable accounting rules. Define cascade ordering, quiescence and a processing
limit; a limit breach emits a visible failure/diagnostic rather than disappearing.
Introduce cross-infrastructure coupling only after one-domain behaviour is verified.

### UI and transport

Use a synthetic vector map plus an accessible infrastructure list as the initial
candidate. Share entity IDs across map, details and activity; critical condition
must be understandable without colour or map interaction.

Start with explicit command requests and coherent snapshot reads if they meet the
agreed responsiveness target. Streaming is an option if measured needs justify it;
either transport must handle sequence gaps, stale revisions, duplicates and reconnects.
Keep viewport/filter state local and authoritative state in the read model. Define
pending, applied, rejected, failed and stale/disconnected states with shared fixtures.
No renderer, streaming library or map service has been chosen.

### Proposed ownership and file boundaries

The investigation exposed an unassigned application boundary. For planning, the
orchestrator assigns its design/integration accountability to `systems-architect`.
A narrow coordinator/bootstrap implementation task is proposed for that specialist
after development authorisation; this does not transfer simulation or AI ownership.

| Proposed area, if the candidate stack is adopted | Single writer for assigned tasks | Required review |
| --- | --- | --- |
| Shared contract definitions and examples | systems-architect | Affected domains and QA |
| `src/application/` session/API composition and run-record interface | systems-architect, explicitly assigned for the first integration task | Simulation, AI and QA |
| `src/simulation/` models, clock and state transitions | simulation-engineer | QA and architect for interface changes |
| `src/ai/` policy/provider adapters and evaluations | ai-engineer | Simulation and QA |
| `src/app/` UI routes and UI components/adapters, excluding API entrypoints below | frontend-engineer | QA and affected contract owners |
| `src/app/api/**/route.ts` entrypoints, if Next.js is selected | systems-architect as part of the explicitly bounded application task; thin adapters only | Frontend and QA; simulation/AI for affected interfaces |
| Independent scenario/contract/integration checks under `tests/` | qa-engineer | Relevant specialist; another verifier for QA-authored implementation |
| Package manifest, lockfile, common configuration and CI | One orchestrator-assigned integration writer | Architect and QA |

These paths do not exist yet. Contract fixtures have one coordinated source;
specialists must not each invent a different mock protocol. File allocations will
be made per task, with explicit sequential handoffs for shared files.

### Verification and milestones

Recommend an acceptance/contract pack, a deterministic kernel, offline policy,
fixture-driven UI and independent safety checks before adding providers or domains.
After contracts and scaffolding, simulation, AI, frontend and QA are independent
workstreams. The current host schedules at most three workers at once.

Milestones and bounded candidate tasks are in `BACKLOG.md`. A first integrated
slice should demonstrate a valid action, rejection without mutation, duplicate and
stale handling, pause/reset safety, visible authoritative outcomes and reproducible
replay. QA authors independent assertions and verifies actual adapter outputs against
the shared contract. No application test or CI job can pass until implemented.

### Open decisions and proposal limits

- Users, first emergency, one-domain MVP, fidelity and measurable success.
- Advisory versus automatic action authority and operator confirmation.
- Runtime/hosting, durability, multi-user needs, scale and performance budget.
- Coordinate system and whether geographic data is actually required.
- Canonical schema toolchain, transports, test tools and contract compatibility policy.
- Idempotency-record retention and replay-versus-retry semantics across reset/restart.
- Any model-backed provider, budget and external infrastructure; approvals still apply.

No database, queue, cloud account, paid map service, provider or deployment has been
created. Physical network solvers, complete multi-network cascades and multiple
autonomous runtime agents remain later scope proposals.


## Active demonstration-ready extension

The user now authorises the V2_PLAN.md scope beyond accepted Milestone 1. Reuse
the same modular boundaries and canonical V1 shapes. A no-payload `cascade`
command seeds the fixed versioned Dual-bank cascade preset in one admission,
using simultaneous Northbank/East Market sources and a shared flood wave.
Running cascades automatically invoke the same five policies; the engine remains
final action validator. Request ingress bounds streamed UTF-8 bytes and accepts
an exact application/json media type with optional parameters.

The visual architecture is canonical semantic CSS tokens in
`src/app/design-tokens.css`, consumed by command-centre components and SVG map,
with the persistent `DESIGN_SYSTEM.md` specification. Presentation transitions
never advance simulation time. Independent guideline/screenshot review gates
visual acceptance. No external provider, database or production service is added.


## Leeds source-geography architecture

Source-separated ingestion in scripts/geospatial fetches a verified ONS Leeds mask,
regional OSM, bounded EA DTM/DSM and planning risk; a separate HE importer preserves
listing provenance. Source IDs, geometry validation, CRS and estimate flags survive
processing. Raw/large intermediates and source/recipe-versioned MVT caches remain
local and ignored. public/geospatial metadata and bounded catalogue feed the UI;
the tile API validates named layer/version/XYZ and returns decoded protobuf bytes.
The HTTP framework owns compression. Same-origin version-matched MapLibre workers
are prepared at install/build time, not loaded from a third-party CDN.

The source-derived src/geospatial index is small and pinned by input/recipe hashes.
Optional CityState.geography carries synthetic response sectors and genuine source
links; it is not the complete GIS or real utility network. AI observes this context
before proposing. Engine revalidates exact source IDs, coverage and synthetic access;
map effects consume the same intersections. Hypothetical river-buffer footprints
are separate from official planning risk. New sessions choose Leeds; explicit
migration preserves legacy runs, reset preserves mode and the schematic is labelled.
The permanent token/design specification and independent screenshot/browser gate
apply to this map and every future interface.
