# INIT-01A: Systems architect investigation

Date: 2026-12-06
Role: `systems_architect` following configured `systems-architect`
Status: read-only investigation complete; recommendations proposed, not accepted
Changes by worker: none

Recorded by the orchestrator from the returned specialist report. Evidence refers
to the repository snapshot before INIT-02 memory updates. The worker read its role
file explicitly; native custom-agent name resolution was not tested.

## Product objective and evidence

CITYZERO intends to combine city infrastructure simulation, emergency-response AI
and an interactive command centre. Users, exact MVP, simulation fidelity, AI
autonomy and measurable product acceptance criteria remain unspecified.

Inspected `AGENTS.md`, `.codex/agents/systems-architect.toml`, product/architecture
memory, backlog and `docs/contracts/README.md`. Repository inventory using
`rg --files --hidden -g '!**/.git/**'` found configuration and documentation only.
No application source, dependency manifest, test suite, CI workflow, data fixtures
or runtime adapter exists. The repository is on `main` at `7318bcc`; setup assets
are untracked. `git ls-files` lists the original README only.

## Responsibilities and reusable components

Own architecture proposals, boundaries, shared contract/data-model coordination,
component dependencies and technical documentation. The orchestrator owns the
backlog and acceptance; specialist implementation remains with its assigned owner.

Reusable assets are the five role definitions, root instructions, shared memory,
contract checklist, report template and setup verification reports. There are no
reusable application components.

## Dependencies and ownership overlaps

| Collaborator | Required coordination |
| --- | --- |
| AI engineer | Observation/action vocabulary, structured proposals, failure semantics and provider boundaries |
| Simulation engineer | Authoritative state, units, clock, transition rules, resource invariants and scenarios |
| Frontend engineer | Read models, operator commands, geometry/IDs, ordering and error behaviour |
| QA engineer | Acceptance examples, invariants, invalid/stale actions and reproducibility |
| Orchestrator | MVP, priorities, exclusive file assignments, integration ownership and acceptance |

AI owns structural output checks; simulation owns domain legality; QA independently
verifies both. Simulation owns topology and resource behaviour, while frontend owns
map presentation. The architect coordinates contracts; domain owners supply semantics.

Application coordinator, API boundary, run lifecycle and persistence-adapter
implementation ownership are unassigned. Architecture coordination does not
automatically grant ownership of every backend file.

## Initial architecture recommendation

Start with a modular application rather than separately deployed services. Keep
domain logic independent of the UI framework:

```text
UI -> application coordinator -> authoritative simulation
AI observation -> policy adapter -> action proposal -> coordinator
Simulation -> events/snapshots -> UI and audit/replay consumers
```

Contracts cover identifiers, scenarios, observations, commands, proposals,
validation results and events. Simulation has one writer per run and explicit
time/random inputs. AI proposes without directly mutating state; start with an
offline deterministic adapter. The coordinator serialises commands, checks
version/idempotency context, commits transitions and publishes results. Storage
begins as an interface for snapshots and command/result records; durability
requirements should drive its eventual adapter.

TypeScript with a compatible Next.js/React shell is a candidate. Preserve server
and client boundaries if selected. [Next.js documentation](https://nextjs.org/docs/app/getting-started/server-and-client-components)
A multi-package workspace is optional; project references can support separation
if needed. A build orchestrator is not required merely because several agents
collaborate. [TypeScript documentation](https://www.typescriptlang.org/docs/handbook/project-references.html)

## Three improvement proposals

1. **Minimal contract-and-scenario pack.** Agree IDs, units, time, command outcomes
   and one synthetic scenario with success/failure examples. Enables independent
   UI, AI and simulation work. Cost/scope: small planning and fixture effort;
   proposed, with no additional user-facing feature.
2. **Reproducible, traceable state-changing actions.** Carry run/command IDs,
   observed revision and correlation information; define ordering and duplicate/
   stale-action behaviour. Cost/scope: moderate foundational effort; proposed.
3. **An externally independent first scenario.** Use an AI adapter with a scripted
   baseline, bounded calls and explicit failures. Cost/scope: small-to-moderate
   adapter/evaluation work; proposed, avoiding paid-provider dependency initially.

## Risks and recommended first tasks

Risks: undefined MVP/fidelity, inconsistent units/time, stale AI actions, duplicate
commands, schema drift, unassigned integration files and premature infrastructure.

After authorisation: agree the smallest scenario and contract examples; explicitly
assign coordinator/bootstrap ownership; develop simulation, offline AI, fixture-
driven UI and independent QA in separate files; integrate one complete observation
to proposal/manual command to validation to transition to visible outcome path.
