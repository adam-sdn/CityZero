# INIT-01C: Simulation engineer investigation

Date: 2026-12-06
Role: `simulation_engineer` following configured `simulation-engineer`
Status: read-only investigation complete; proposals await orchestrator review
Changes by worker: none

Recorded by the orchestrator from the returned specialist report. Evidence refers
to the repository snapshot before INIT-02 memory updates.

## Product objective and observed repository

CITYZERO intends a city simulation, emergency-response AI and command centre.
Users, MVP, fidelity, time scale and acceptance criteria remain unspecified.

The worker read its configured role, `AGENTS.md`, product/architecture memory,
backlog and report/contract conventions. Repository inventory found no application
source, manifest, simulation engine, fixtures or tests. `git ls-files` lists the
original README only; setup files remain untracked. An empty tracked diff does not
cover these untracked files.

Reusable assets are role/ownership instructions, architecture and product memory,
interface-first workflow, contract process and report template. There is no existing
runtime component to reuse.

## Responsibilities and ownership

Own authoritative city state, infrastructure behaviour, events, resource accounting,
state transitions and invariants. Deliver selected infrastructure models, emergency
scenarios, allocation rules and cascading-failure behaviour after authorisation.

Roads, electricity, water and healthcare are potential domains, not an implicit
first-MVP commitment. Do not redesign AI policy or frontend presentation. Coordinate
shared schemas, time semantics and validation outcomes.

## Dependencies

| Specialist | Required coordination |
| --- | --- |
| Systems architect | IDs, units, state/event/action contracts, boundaries and compatibility |
| AI engineer | Observations, proposals, preconditions, rejections and stale-state handling |
| Frontend engineer | Snapshots, events, coordinates, clock controls and acknowledgement states |
| QA engineer | Invariants, deterministic fixtures, failure cases and replay evidence |
| Orchestrator | First scenario/fidelity, exclusive files and milestone criteria |

UI rendering must not advance simulation time. AI proposes; simulation validates
and applies. QA independently verifies the agreed rules.

## Minimal simulation architecture recommendation

Start with one in-process module behind explicit interfaces; separate services
are not established requirements.

- Scenario definition: synthetic topology, initial resources, rules version and seed.
- Logical clock: ticks, pause/step and deterministic event ordering.
- Transition kernel: current state plus ordered inputs produces next state and events.
- Validation/application: check identity, revision, resources and preconditions before
  committing an atomic transition.
- Infrastructure models: only the first approved domain initially.
- Evidence: read-only snapshots, accepted/rejected records and reproducible inputs.

Define cascade ordering, quiescence and a processing bound; reaching the bound must
emit a diagnostic rather than silently dropping consequences. A seed alone cannot
reproduce a run when command ordering, external AI responses or rule versions differ.

## Missing components and implementation risks

- Graph connectivity is not a physical electricity or hydraulic model; fidelity needs agreement.
- Capacities, flows, stored resources, travel times and demand need units and constraints.
- Wall-clock rendering, logical ticks and asynchronous AI can create time ambiguity.
- Stale/duplicate commands can allocate a resource twice without identity/version checks.
- Cascades can oscillate or expand without explicit termination semantics.
- Unrecorded AI decisions or event ordering can break replay.
- Four networks at once would create coupling before validating a minimal scenario.

No behavioural test suite exists, so simulation correctness cannot yet be verified.

## Three improvement proposals

1. **Reproducible scenario harness.** Define a small synthetic scenario, logical
   clock, fixed seed, ordered commands and expected outcomes. Benefit: debugging
   and independent regression. Cost/scope: small-to-medium for one approved scenario,
   without external data services; proposed.
2. **Explicit resource and command invariants.** Specify units, capacity bounds,
   accounting/conservation where applicable, command IDs and expected revisions.
   Benefit: prevents invalid actions and interpretation errors. Cost/scope: small
   contract effort plus validation with architecture, AI and QA; proposed.
3. **Incremental coupling with causal evidence.** Begin with one network/emergency;
   add a bounded cross-domain dependency only with an agreed causal rule and
   acceptance evidence. Benefit: explainability and contained scope. Cost/scope:
   medium staged work; further domains remain separate proposals.

## Recommended first tasks

After authorisation: select one domain/scenario/fidelity and measurable outcomes;
draft state/clock/command/observation/rejection contracts; implement the deterministic
kernel and synthetic fixture; have QA verify replay, resources, capacities,
duplicates and cascade bounds before expansion.
