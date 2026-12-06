# INIT-01E: QA engineer investigation

Date: 2026-12-06
Role: `qa_engineer` following configured `qa-engineer`
Status: independent read-only investigation complete
Changes by worker: none; parent records this report

Recorded by the orchestrator from the returned specialist report. Evidence refers
to the repository snapshot before INIT-02 memory updates.

## Availability and configuration evidence

The worker independently read its role file and inspected the repository. This
verifies explicit role-scoped delegation, not native custom-agent name discovery.

Python 3.13 `tomllib` independently parsed all six TOMLs and checked:

- Exact project settings: `features.multi_agent = true`, `agents.enabled = true`,
  `agents.max_concurrent_threads_per_session = 5`.
- Five specialist files, each with nonempty `name`, `description` and instructions.
- Configured names match filenames; no role model, reasoning or permission overrides.
- User underscore task labels map to configured hyphen names.

The host permits four active agents including the primary. Five simultaneous
specialists cannot be supported or verified in this session.

## Product objective and repository evidence

CITYZERO intends infrastructure simulation, emergency-response AI and a command
centre. Users, MVP, fidelity, autonomy, data sources and measurable criteria are open.

Inspected product/architecture memory, contract conventions, QA role and root
independent-verification rules. Repository inventory has configuration and docs only;
no manifest, runtime, fixtures, runner or CI workflow. `git ls-files` lists the
original README only, so an empty tracked diff does not cover untracked setup assets.

The original README SHA-256 independently matched:

```text
8f12935d04765509c1548618038c138265e10b75b905085f420f8591de879cb3
```

## Responsibilities and reusable components

Own independent tests, fixtures, verification plans, defects and weakness analysis:
unit, integration, simulation, AI validation, regression, edge and adversarial checks.
Production fixes stay with their owner unless reassigned. QA recommends acceptance;
only the orchestrator accepts milestones.

Reuse ownership rules, contract checklist, report template, shared memory and
specialist configuration. They provide engineering structure, not executable behaviour.

## Dependencies

| Specialist | Required collaboration |
| --- | --- |
| Systems architect | Interfaces, validation boundaries, examples and integration ownership |
| Simulation engineer | Units, clock, resources, scenarios and cascade termination |
| AI engineer | Schemas, capability limits, adapter failures and reproducible evaluation |
| Frontend engineer | Observable states, stale behaviour, accessibility and stable interfaces |
| Orchestrator | Scope, priorities, exclusive files and independent review allocation |

## Feasibility, gaps and risks

A modular application with one authoritative simulation writer and offline AI is
a feasible proposal. Behavioural feasibility cannot yet be tested.

- Session lifecycle, coordinator/API bootstrap and persistence have no implementation owner.
- Structural AI checks, application authority/context and domain invariants need
  distinct ownership and shared rejection terms.
- Revision checks before asynchronous work are insufficient; validation and commit
  require a coordinated atomic boundary.
- Duplicate commands need explicit repeated-result behaviour to prevent double allocation.
- Replay requires ordered external inputs, recorded AI outcomes and scenario/rule versions.
- Resources require units, nonnegative quantities, capacities and applicable accounting rules.
- UI fixtures and fake AI could agree while violating the actual shared contract.
- UI must distinguish queued/accepted/rejected/applied; no success before confirmation.
- All infrastructure domains and multiple runtime agents must not become implicit MVP scope.
- Scope memory must acknowledge the new planning authority while prohibiting features.

## Three improvement proposals

1. **Acceptance-and-contract pack.** Agree one synthetic emergency, observable
   outcomes, interface examples and invalid cases. Benefit: common measurable target.
   Cost/scope: small planning effort; proposed.
2. **Deterministic action-safety harness.** Exercise stale/duplicate commands, invalid
   resources, bounded cascades and replay; rejected actions must not mutate state.
   Benefit: early cross-module defect detection. Cost/scope: medium foundation; proposed.
3. **Independent integration gates.** Validate adapters/UI fixtures against the same
   contracts, followed by scenario and end-to-end checks in CI. Keep paid-provider
   checks separately controlled. Benefit: limits drift and false success. Cost/scope:
   small-to-medium tooling and maintained fixtures; proposed.

## First independent verification tasks

After authorisation: review scenario and acceptance criteria before implementation;
define resource/time/ordering/outcome assertions; independently author invalid/stale/
duplicate cases; verify the full observation to proposal/manual command to validation
to transition to visible outcome path; require applied-outcome and reproducible
failure evidence before recommending acceptance.
