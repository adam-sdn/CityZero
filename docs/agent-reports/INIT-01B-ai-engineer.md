# INIT-01B: AI engineer investigation

Date: 2026-12-06
Role: `ai_engineer` following configured `ai-engineer`
Status: read-only investigation complete; proposals require orchestrator review
Changes by worker: none

Recorded by the orchestrator from the returned specialist report. Evidence refers
to the repository snapshot before INIT-02 memory updates.

## Availability, objective and evidence

Delegation succeeded through explicit reading of `.codex/agents/ai-engineer.toml`.
This demonstrates role-scoped delegation, not automatic resolution of the saved name.

Inspected the role, root instructions, README, project configuration, shared memory
and contract conventions. Repository inventory contains configuration and Markdown
only: no runtime AI, application source, dependency manifest, harness or concrete
contract. Product brief and architecture record intended simulation, emergency-
response AI and command-centre capabilities, with exact MVP and stack unagreed.

Open requirements include users, emergencies, autonomy limits, metrics, data sources,
runtime and paid-provider choices. Codex engineering specialists are separate from
the eventual emergency-response agents inside CITYZERO.

## Responsibilities and reusable components

Own runtime decision orchestration, observation adapters, structured proposals,
tool adapters, AI-specific validation interfaces, error handling and evaluations.
Simulation owns authoritative state, transition validity and resource enforcement.

Reusable assets are engineering instructions, product/architecture memory, backlog,
decisions, report/contract templates and delegation. There is no runtime AI component
to reuse; engineering agents do not supply product agent orchestration.

## Dependencies

| Specialist | Required collaboration |
| --- | --- |
| Systems architect | Observation/proposal/result/event boundaries, versioning and failures |
| Simulation engineer | Observations, allowed actions, resources, state revisions and atomic application |
| Frontend engineer | Proposal/decision states, explanations, rejected actions and confirmation flow |
| QA engineer | Independent scenarios, invalid actions, reproducibility and regression evidence |
| Orchestrator | Autonomy, scope, provider approval, priorities and exclusive files |

## Initial runtime AI recommendation

```text
simulation snapshot -> observation adapter -> decision policy -> structured proposal
  -> action gateway -> simulation validation/application -> outcome event
```

Begin with a deterministic offline decision adapter. Place any model-backed adapter
behind the same interface; no paid service is needed for initial verification.

The gateway checks structure, allowed actions and caller capabilities. Simulation
separately checks domain validity and atomically applies against current state.
Proposals need command identity and expected revision. Repeated delivery must not
allocate twice; stale proposals must be rejected or explicitly reconsidered.
Bound timeouts/retries and produce visible failures rather than invented success.

A single runtime coordinator is a candidate. Multiple autonomous runtime agents
should follow demonstrated need and an agreed MVP.

## Missing components and risks

- Unspecified advisory versus automatic intervention authority.
- Syntactically valid output violating resources, connectivity or other domain rules.
- Observations becoming stale during decision generation.
- Retries executing resource allocation more than once.
- Untrusted scenario text or output redefining tools or requesting unrestricted execution.
- Nondeterministic policies obscuring the cause of simulation failures.
- Provider-specific objects/secrets leaking into shared contracts or the UI.
- Mistaking five engineering roles for a requirement for five runtime agents.

## Three improvement proposals

1. **Offline decision evaluation harness.** Use a deterministic fake and fixed
   accepted/rejected/stale/failed fixtures. Benefit: parallel development without
   paid calls. Cost/scope: small-to-medium testing foundation; proposed.
2. **Transactional action protocol.** Agree command identity, expected revision,
   allowed actions, domain validation, atomic application and idempotent outcomes.
   Benefit: prevents duplicate allocation and validation/application races.
   Cost/scope: medium cross-domain contract work; proposed.
3. **Inspectable decision trail.** Correlate observations, proposals, validation and
   applied outcomes, with operator-facing explanations and redacted diagnostics.
   Benefit: debugging and user understanding. Cost/scope: small-to-medium shared
   event contract, without an external observability service; proposed.

## Recommended first tasks

After authorisation: agree one emergency and measurable criteria; draft boundary
contracts with architecture, simulation and QA; implement the offline policy and
evaluation fixtures in AI-owned files; integrate through simulation validation
before considering model-backed decisions.
