# V2-SIM — deterministic Cascade Mode

Date: 2026-12-06. Owner: simulation-engineer. Status: implementation complete;
independent integrated QA and milestone acceptance belong to the orchestrator.

## Assignment and boundaries

Implement a reproducible simultaneous multi-infrastructure crisis without changing
the original flood path. Owned files: `src/simulation/**` and this report. Root owns
the additive command contract, API/application coordination and contract documentation;
frontend owns controls and presentation; AI owns policy proposals; QA independently
verifies the complete scenario. No other owner's code was edited.

Read the role instructions, AGENTS, product brief, current architecture, accepted
decisions and canonical contracts. Applied the installed `ux-state-machine` skill
to observable lifecycle semantics; read its state template, canonical states and
output template. Root subsequently vendored the missing upstream edge-case checklist;
it was read before final handoff. Empty, error, loading, retry and stale semantics
are explicitly covered in the state inventory below.

## Delivered behaviour

- `CASCADE_SCENARIO` and `CASCADE_SOURCES` are exported from `src/simulation`.
  Scenario `dual-bank-cascade`, version `1.0`, fixes critical source floods at
  Northbank and East Market.
- The agreed additive `{ type: "cascade" }` operator command uses the normal
  identity/run/revision admission path. All sources are applied in one cloned state
  and one revision at the current logical tick. There is no partial source snapshot.
- Both substations fail immediately. Their dependent water works become offline,
  while hospitals retain degraded emergency backup; flood-exposed roads close.
  Water/hospital physical health stays intact until flood damage reaches them:
  upstream dependency failure is distinct from direct facility damage.
- A shared deterministic wave identity prevents colliding fronts from duplicating
  an incident or defeating same-wave containment. Spread still crosses at most one
  boundary per tick using the pre-tick flood snapshot.
- Existing proposals repair electricity and release dependent service constraints.
  Resources remain finite and engine validated. Existing containment, receding water,
  crew release and restoration converge. Reset restores the baseline flood scenario.
- Cascade metadata and events explain the synthetic stress test without claiming
  calibrated physical realism or road-aware medical dispatch.

## Evidence

`npx.cmd tsx --test src/simulation/*.test.ts`: **22/22 passed** after initial delivery.
The five new tests cover atomic cross-domain disruption, idempotent/stale/malformed
admission, one-step propagation and replay, valid repair dependencies, and full
recovery/reset. The final recovery test additionally commits an evacuation to
verify actual deployed resource release. Final rerun: **22/22 passed**.
`npm.cmd run typecheck`: **passed**. `git diff --check -- src/simulation`: **passed**.
The skill output linter could not run: Git Bash failed with NtCreateDirectoryObject
access denied (0xC0000022). Required headings/table were checked directly; that is not
a claimed successful execution of the upstream linter.

Tests distinguish input-state preservation, dependency failure without physical
damage, authoritative revision, fixed logical time, nonduplicated shared-wave
incidents and allocated resource counts. Existing flood regression tests remain.

## State Inventory

- **ready / empty**: no incident; entered on initial creation or reset. Cascade
  injection works without requiring a running clock, matching existing flood input.
- **active / success**: two sources and recomputed infrastructure are committed;
  entered on successful cascade admission. Events and `scenario` describe the result.
- **running / paused**: lifecycle status is preserved by injection. Explicit step
  advances logical time; presentation timers never mutate the engine state.
- **contained / recovering**: pumping or recovery contains a source; active flood
  spread for that wave cannot reopen it. Finite crew assignments finish after ticks.
- **resolved**: floodwater has receded to zero; entered on recovery ticks.
- **stale / error**: wrong revision, run, malformed payload or conflicting command
  identity is rejected without domain mutation. Read a fresh authoritative snapshot.
- **loading / disabled / retry**: owned by the application/frontend transport boundary;
  this pure engine has no async operation or permission prompt of its own.

## Transitions

| From | Trigger | To | Notes |
| --- | --- | --- | --- |
| ready, running or paused | Valid `cascade` command | active incidents, same lifecycle status | One revision; no implicit tick |
| active incidents | Explicit step | propagated/damaged infrastructure | Pre-tick sources; bounded spread |
| offline electricity | Valid energy repair proposal | recovering supply and available dependent services | Engine validates finite crews |
| active incidents | Pump proposal or operator recovery | contained incidents | Existing legality and wave rules |
| contained | Explicit recovery steps | resolved and restored | Crew releases follow logical time |
| any | Exact command retry | same state | No repeated source injection |
| any | Stale context / malformed payload | rejected, unchanged domain | Refresh before a new command |
| any | Valid reset | ready, no incidents | New run generation and baseline metadata |

## Gaps

- Root must integrate auto-coordination after the new command; frontend must expose
  the control. Independent end-to-end QA has not been performed by this author.
- Models are operational abstractions: no hydrodynamic flow, transport arrival
  scheduling, calibrated network load flow or real provider is claimed.

## Improvement proposals

| Priority | Problem | Proposed solution | Expected benefit | Complexity | Dependencies | Risks |
| --- | --- | --- | --- | --- | --- | --- |
| Medium | Hospital backup is a fixed availability reduction, not a finite reserve | Add an explicitly versioned backup-duration model only after agreeing synthetic units | Show meaningful time pressure before grid restoration | Medium | Architect contract; AI priorities; independent QA | Uncalibrated units may imply unwarranted realism; changes baseline outcomes |
| Medium | Traffic closure and resource movement do not model dispatch arrival | Separate dispatch reservation from route-aware arrival in a future bounded task | Explain transport-to-healthcare dependencies and delayed impacts | High | Simulation/AI action lifecycle contract; frontend pending states | More retained state and cancellation semantics; avoid inserting into this fixed scenario silently |
| Medium | One severe cascade does not characterize every policy weakness | Add a bounded seed/severity/no-action comparison matrix | Quantify coordinated versus unassisted recovery without changing mechanics | Low–medium | QA fixtures and agreed synthetic outcome metrics | Scores can reward unrealistic shortcuts unless metrics are explicit |

These are proposals, not silently implemented scope. No external deployment, paid
service, destructive operation, commit or push was performed by this specialist.
