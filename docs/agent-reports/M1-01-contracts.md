# M1-01: Shared simulation contracts

Date: 2026-12-06
Agent/role: systems_architect / systems-architect
Assigned scope: finalise the authorised simulation-foundation contracts
Owned files: `src/contracts/index.ts`, `docs/contracts/SIMULATION_V1.md`, this report
Status: complete for integration and independent QA

## Outcome

Created dependency-free TypeScript model/interfaces and runtime structural validators
for the synthetic city, five runtime agents, flood incidents, action proposals,
command requests, outcomes, snapshots and API errors. The orchestrator accepted the
frozen interface handoff for downstream M1 implementation. This is not milestone
acceptance; no simulation, AI, frontend or application service was implemented here.

## Changes and ownership

- `src/contracts/index.ts`: canonical shared types, constants, action/command validators
  and shared pure-engine result type.
- `docs/contracts/SIMULATION_V1.md`: field units, exact agent/action vocabulary,
  command/API shapes, structural/domain validation boundaries, same-revision batches,
  idempotency/reset rules and ownership.
- This task report records delivery, evidence and remaining integration work.

All five runtime kinds are exactly emergency, transport, energy, healthcare and water.
Facilities are hospitals, substations and pumps in one typed array. Resources are
indivisible units, with explicit availability/assignment/release ticks. Severity and
priority both order 1 critical/highest, 2 moderate, 3 minor/lowest.

## Interfaces and dependencies

The source was handed off before downstream implementation began. Direct messages
coordinated the final model with simulation, frontend and the orchestrator. Simulation
requested and received `SimulationResult`, `CommandRecord` and `ActionRecord` so pure
transitions can preserve idempotency without hidden mutable metadata.

Simulation owns `createCity`, `applyCommand`, `applyProposals`, domain legality,
capability checks, resource accounting and atomic transitions. AI consumes observations
and emits proposals/reports. Frontend consumes snapshots/agent activity and submits
typed commands. The orchestrator owns application/session/API composition and the
manifest; the earlier proposed architect integration assignment is superseded.

No other agent's files or global memory were edited.

## Verification evidence

Passed a dependency-free runtime check using the installed Node TypeScript stripping:

```powershell
# An inline ES module imports the actual contract module, then uses node:assert/strict.
node --experimental-strip-types --input-type=module
```

The executed inline check passed **33 assertions** covering a valid action, fourteen
malformed/adversarial action shapes, eight supported command shapes, eight invalid
command variants, the five exact agent identities and unchanged input resources.
Cases included null/arrays, custom prototypes, sparse arrays, unsupported tools/agents,
nonfinite/stale-shaped revisions, duplicate IDs, unknown fields, oversized text,
step limits, severity and unsigned seed bounds. The check imported
`src/contracts/index.ts` directly and installed no package.

Node emitted experimental type-stripping and module-type detection warnings; execution
exited 0. No package manifest was changed to silence these warnings.

Full TypeScript typechecking and application build were not run in this bounded
contract task. The orchestrator was installing the shared toolchain during the
validator check and has since reported it available. Runtime stripping is not a
replacement for typechecking. The orchestrator/QA owns the integrated project
typecheck/build and should request any contract corrections.

## Risks, blockers and required fixes

No interface blocker remains. The simulation, AI, UI and API must be checked together
against these exact exports; structural validators do not enforce domain capability
or resource rules. Idempotency and same-base conflict semantics require independent
engine tests. Record retention is deliberately run-scoped, with no production durability
claim. Arbitrary imported city snapshots have no runtime validator in this task.

## Improvement proposals

Keep one canonical model rather than independently written UI/AI mock interfaces.
Add meaningful independent domain/idempotency assertions during M1 QA. Any provider
schema adapter or durable persistence design remains separately scoped work.

## Handoff

The frozen contract is ready for simulation, offline AI, UI and application owners.
Independent QA and a full project compile/build must verify integrated behaviour.
The orchestrator alone decides milestone acceptance.
