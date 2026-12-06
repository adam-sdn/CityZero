# Milestone 1: CITYZERO simulation foundation

Date: 2026-12-06. Authority: user authorisation of the first development milestone.
Owner and acceptance authority: Chief Engineering Orchestrator. Status: verified and accepted; see `MILESTONE_1_REPORT.md`.

## Objective and scope

Build an interactive synthetic urban digital twin with districts, roads, hospitals,
electricity, water, finite resources, incidents and a deterministic flood scenario.
Five runtime agents (emergency, transport, energy, healthcare and water) observe,
prioritise and issue structured proposals with dependencies and expected impacts.
The simulation validates and executes legal actions; the command centre displays
authoritative results. This supersedes the investigation's narrower one-domain proposal.

Adopt Next.js/React/TypeScript with framework-independent contracts, simulation and
AI modules. Local deterministic policy agents are the initial runtime AI; no external
LLM, paid API or deployment is required. The initial host is one local Node process,
with in-memory run state and explicit commands/logical ticks. This is a synthetic
operational model, not a calibrated physical flood or utility solver.

## Implementation tasks

| ID | Priority | Agent / exclusive ownership | Dependencies | Expected deliverable and acceptance criteria | Status |
| --- | --- | --- | --- | --- | --- |
| M1-00 | P0 | Orchestrator: manifest, lockfile, config, layout, project memory | User authorisation | Reproducible Next/TS/tooling scaffold; preserve agent configuration | Complete; evidence in milestone report |
| M1-01 | P0 | Systems architect: src/contracts/, docs/contracts/SIMULATION_V1.md | M1 scope | Shared typed contracts and structural validation; exact five domain agents; explicit units, revision, actions, outcomes and conflict semantics | Complete; evidence in milestone report |
| M1-02 | P0 | Simulation engineer: src/simulation/ | M1-01 | Seeded immutable city, roads/hospitals/power/water/resources/incidents; deterministic propagation/cascades/recovery; validated actions and resource invariants | Complete; evidence in milestone report |
| M1-03 | P0 | AI engineer: src/ai/ | M1-01 | Five specialist policies; structured observation/proposals, dependencies/priorities/impact; deterministic coordination and bounded failed-request handling | Complete; evidence in milestone report |
| M1-04 | P0 | Frontend engineer: src/components/, src/app/page.tsx, src/app/globals.css | M1-01, M1-00 | Real interactive map, infrastructure/resources, incident controls, activity/timeline/severity; truthful pending/error outcomes and responsive keyboard access | Complete; evidence in milestone report |
| M1-05 | P0 | QA engineer: tests/ | M1-01; M1-02/03 for execution | Independent flood/road/power/healthcare/conflict/invalid/failed-request/recovery/replay tests with reproducible evidence | Complete; evidence in milestone report |
| M1-06 | P0 | Orchestrator: src/application/, src/app/api/ | M1-01/02/03 | One run coordinator/API; serial mutation, expected revisions, proposal execution, run lifecycle and errors; all UI commands use shared contracts | Complete; evidence in milestone report |
| M1-07 | P0 | QA independently reviews; orchestrator browser verification | M1-04/05/06 | Typecheck, meaningful tests, production build and full nine-step user flow pass; defects assigned back to domain owners | Complete; evidence in milestone report |
| M1-08 | P0 | Orchestrator: milestone report/status/backlog/decisions | M1-07 and fixes | Evidence-based milestone acceptance only if all quality gates work; limitations and opportunities recorded | Complete; evidence in milestone report |

At most three specialists can run concurrently in the current host. Contracts are
finalised first; independent domain work is scheduled as capacity frees. Workers
do not edit shared manifests, memory or another domain's files. Reports include
completed work, test results, blockers, integration issues and opportunities.

## Quality gate

1. Open the local CITYZERO command centre.
2. Start a simulation.
3. Trigger a flood in a selected district.
4. Verify affected roads, power/water facilities and hospital service update.
5. Have five runtime agents inspect updated state.
6. Observe structured emergency proposals with reasons and expected impacts.
7. Verify the engine rejects invalid/conflicting/stale actions and executes legal ones.
8. Observe authoritative map, panels, resources, timeline and agent-feed changes.
9. Independently reproduce scenario and results with a seed and ordered commands.

Required checks: `npm test`, `npm run typecheck`, `npm run build`, local API checks
and browser interaction at desktop and narrow viewport. Real-phone behaviour is not
claimed without hardware. Restarting the local server resets in-memory runs.

## Approval boundary and improvement intake

Routine implementation, tests and corrections are authorised. Ask before paid
services, external deployment, destructive operations or major scope changes.
Improvements are evaluated by the orchestrator; fixes needed for this gate are
assigned now, while optional breadth is deferred with rationale in the milestone report.
