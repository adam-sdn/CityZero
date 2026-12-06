# CITYZERO final engineering review

Date: 2026-12-06. Owner: Chief Engineering Orchestrator.
Status: **complete; REV-FIX-01 through REV-FIX-05 accepted by the orchestrator after independent QA**.
Scope: stability and correctness of the local Milestone 1 simulation foundation.

## Result

Five specialist reviews were requested and collected. Three high-priority defects
and two medium corrections were assigned and implemented without adding services
or expanding the milestone. No critical defect was confirmed. Final checks pass:
**62 Node tests, six browser scenarios, typecheck and production build**. Independent
QA reports no remaining critical/high finding in the reviewed local foundation.
The original nine-step acceptance flow still passes.

The local application is available at http://127.0.0.1:3000. Runs remain process-local;
restarting the server resets them. No paid integration, deployment, commit or push occurred.

## Specialist assessments and reports

| Specialist | Assessment | Full proposals/evidence |
| --- | --- | --- |
| Systems architect | Module boundaries and central contracts are consistent for a local modular application; compacted retry retention removes redundant historical snapshots. Production scalability/durability is not established. | [REV-ARCH](agent-reports/REV-ARCH.md) |
| AI engineer | Five reactive policies have bounded state-dependent autonomy, not LLM deliberation. Communication is structured reports plus central arbitration, not peer negotiation. Invalid external candidates must not suppress valid local work. | [REV-AI](agent-reports/REV-AI.md) |
| Simulation engineer | Deterministic operational mechanics and electricity dependencies are coherent at declared synthetic fidelity. They are not physical flood/power/water solvers; pooled instant dispatch and finite-backup omission limit realism. | [REV-SIM](agent-reports/REV-SIM.md) |
| Frontend engineer | Map/list, authoritative outcomes, controls and keyboard access work; unknown request outcomes needed stronger reconciliation. Expiration notices, legibility and causal inspection remain useful improvements. | [REV-UI](agent-reports/REV-UI.md) |
| QA engineer | Challenged provider admission, mixed event producers, recurring waves, cache/isolation and frontend recovery. Independently verified corrected behaviour and identified medium request/lifecycle follow-ups. | [REV-QA](agent-reports/REV-QA.md) |

The domain specialists authored their original domains; their reports explicitly
identify self-review limits. Independent QA did not implement the production fixes.
Reports retain at least three proposals each, with problem, proposed solution,
expected benefit, complexity, dependencies and potential risks. There are seventeen
ranked proposals in total, including overlapping recommendations.

## Priority classification and disposition

Critical means a confirmed core integrity/acceptance failure requiring immediate
resolution. High means a substantial coordination/reliability defect. Medium covers
bounded hardening, maintainability, accessibility or capability gaps. Experimental
changes model depth or operating assumptions and needs separate scope agreement.
No unconfirmed concern is described as a production exploit.

| Source proposal | Classification | Disposition / follow-up |
| --- | --- | --- |
| ARCH-1: full snapshots retained per retry | Medium | Implemented REV-FIX-01; compact metadata and command admission isolation |
| ARCH-2: side effects in run-creation GET | Medium | Assigned REV-NEXT-01, coordinated explicit creation and expiration UX; deferred |
| ARCH-3: request limit after full buffering | Medium | Assigned REV-NEXT-02; bounded byte stream and read-error envelope; deferred |
| AI-1: invalid provider suppresses valid peer | High | Implemented REV-FIX-02; untrusted candidates await engine admission |
| AI-2: multi-hop route discovery gap | Medium | Assigned REV-NEXT-04; shared read-only route query before adding travel mechanics; deferred |
| AI-3: effectiveness measured only indirectly | Medium | Consolidated with QA-3 into REV-NEXT-07 offline scorecard; deferred |
| SIM-1: event identity collision | High | Implemented REV-FIX-03; numeric sequence survives mixed producers |
| SIM-2: permanent historical flood immunity | Medium | Implemented REV-FIX-04; deterministic wave identity and recurring incidents |
| SIM-3: instant dispatch ignores road reachability | Medium enhancement | Assigned REV-NEXT-08 for separate design/scope; not silently added to M1 |
| SIM-4: deeper layered infrastructure cascades | Experimental | EXP-01; evaluate one bounded dependency with causal evidence only after scope agreement |
| UI-1: hanging/uncertain requests | High | Implemented REV-FIX-05; request/body deadline and reconciliation gate |
| UI-2: silent local-run replacement on expiration | Medium | Consolidated with ARCH-2 into REV-NEXT-01; deferred |
| UI-3: compact-label contrast/control access | Medium | Assigned REV-NEXT-05, measured contrast/readability and keyboard-order review; deferred |
| UI-4: older outcome evidence difficult to inspect | Medium optional interaction | Assigned REV-NEXT-06 using existing records; deferred |
| QA-1: reset aliases/receipt lifetime unbounded | Medium | Assigned REV-NEXT-03 preserving retry/generation guarantees; deferred |
| QA-2: permissive media-type handling | Medium | Consolidated with ARCH-3 into REV-NEXT-02; deferred |
| QA-3: broaden acceptance/benefit coverage | Medium | Consolidated into REV-NEXT-07; deterministic scenario matrix and untreated baseline; deferred |

Three high, thirteen medium and one experimental proposals were evaluated. Five
approved correction tasks were executed. Deferred proposals are assigned planning
items, not authorised active implementation or promises of production readiness.

## Correction tasks, ownership and QA

| Task | Priority | Exclusive implementation owner | Acceptance and independent verification | Result |
| --- | --- | --- | --- | --- |
| REV-FIX-01 | Medium | Systems architect, application cache; own test file | Retain original outcome/error metadata with fresh retry state; no stored historical snapshots; caller mutation cannot change queued work | Passed QA public-boundary/isolation cases and focused retention tests |
| REV-FIX-02 | High | AI engineer, src/ai/ | Invalid capability or target requesting the last real crew cannot prevent valid energy work from reaching engine; deterministic conflicts/idempotency still enforced | Passed independent malicious-provider and actual-allocation tests |
| REV-FIX-03 | High | Simulation engineer, engine events | Failure event between engine events cannot duplicate timeline IDs across subsequent commands | Passed independent mixed-failure/event producer sequence |
| REV-FIX-04 | Medium | Simulation engineer, engine plus architect-coordinated optional Incident.waveId | Same-wave containment persists; later wave affects recovered districts; historical records and determinism preserved | Passed independent application recurrence and same-wave/new-wave tests |
| REV-FIX-05 | High | Frontend engineer, request lifecycle | Fetch and body reading bounded to 12 seconds; controls recover; dismissing uncertainty never resumes stepping before authoritative refresh; no mutating auto-retry | Passed three independent browser failure/reconciliation regressions |

Each correction had a unique task ID, assigned files, acceptance criteria and QA
handoff. Review reports began read-only; source ownership was explicitly reassigned
for approved corrections. No two agents edited the same production file concurrently.
The optional contract field was coordinated between simulation and architecture.

## Cross-agent challenges and decisions

- AI and QA distinguished requested units from committed allocations. Injected
  candidates can request the same unit; only the engine admits/allocates it. QA's
  previous uniqueness assertion was replaced with deterministic output, real outcome,
  exclusive allocation and idempotent retry checks, rather than deleting safety coverage.
- Simulation challenged the application's assumption that all timeline IDs came
  from one producer. Failure events now coexist without resetting engine sequence.
- The orchestrator challenged flood immunity across recurring incidents; simulation
  reproduced it and added wave-scoped containment. QA tested a still-active source
  and new-wave reopening, not only the implementer's happy-path fixture.
- Architecture and the orchestrator challenged command input/reference ownership.
  Immediate admission cloning protects queued intent; QA tested mutation and retries.
- Frontend challenged error dismissal as a state-recovery signal. It is now display
  state only; a separate gate protects playback. QA lost an actually committed
  response and verified refresh does not replay the flood.
- Capability checks alone would not solve invalid-target reservation interference;
  untrusted domain admission remains with simulation. Copying engine legality into
  the AI layer or adding a negotiation service was rejected as unnecessary coupling.

## Verification evidence

| Check | Final result | Attribution |
| --- | --- | --- |
| npm test | 62/62 pass, zero failures | Independent QA execution plus implementer regressions |
| npm run typecheck | Pass | Independent QA and build |
| npm run build | Pass | Orchestrator; sandbox mkdir restriction resolved through approved escalation |
| npm run test:e2e | 6/6 pass, 15.4 seconds, system Microsoft Edge against production build | Independently authored by QA, executed by orchestrator |
| Original user flow | Open/start/flood/infrastructure/observe/propose/validate/display/reproduce verified | First browser scenario plus domain/API/replay suites |

The six browser scenarios cover the full gate, origin/known-error recovery,
390px keyboard/zoom/overflow, hanging initial snapshot, hanging mutation with
Dismiss blocked from resuming autoplay, and lost response after actual commit.
No real-phone or external-provider integration test is claimed.

The first build attempt hit a generated-directory EPERM in the restricted sandbox;
a proper escalated rebuild passed. No security settings or sandbox restrictions
were bypassed and no automatic approval rejection remained unresolved.

## Stability and vision limits

Keep the local modular architecture, five honest deterministic policies, canonical
contracts and one authoritative simulation writer. AI decisions are operational
heuristics with structured reasons, not learned/emergent intelligence. Dependencies
are currently advisory/static reports plus engine rules, not a general task scheduler.

The model is appropriate for illustrating operational consequences, not forecasting
real floods or utility flows. More complex cascades should be introduced one reviewed
rule at a time, with explicit time/units, causal events, recovery hysteresis and
bounded work. Physical solvers, paid providers, persistence and hosting are not
required to close the current milestone and remain outside this correction round.

Medium findings remain explicit backlog items: buffered request reading, jsonp-like
media-type acceptance, implicit creation/expiration semantics, reset alias retention,
route discovery, compact-text legibility and causal inspection. No full security,
accessibility-compliance, performance benchmark or production-readiness claim is made.

## Achievement history and handoff

The historical 46-test/three-browser milestone result remains preserved. This review
adds verified corrections and the 62-test/six-browser result to
[ACHIEVEMENTS.md](ACHIEVEMENTS.md). Current ownership/priorities are in
[BACKLOG.md](BACKLOG.md), decisions in [DECISIONS.md](DECISIONS.md), and current activity
in [TEAM_STATUS.md](TEAM_STATUS.md).

Independent QA recommends acceptance in REV-QA. The orchestrator accepts all five
corrections on that evidence: no confirmed critical/high finding remains open in
the reviewed local scope, and all current milestone criteria are satisfied.
Deferred work remains visibly deferred.
