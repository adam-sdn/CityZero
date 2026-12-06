# REV-QA: Independent engineering review and correction verification

Date: 2026-12-06
Role: qa-engineer; independent of the production-fix authors
Status: review complete; recommend acceptance of the approved local-foundation corrections
Owned changes: `tests/review-independent.test.ts`, QA-owned coordination/browser regressions and this report

## Verdict and scope

No unresolved critical/high defect was found in the reviewed local Milestone 1
scope after the approved corrections. Recommend accepting REV-FIX-01 through
REV-FIX-05 on the evidence below. Only the orchestrator accepts the milestone.
This is not a production-readiness, real-world-fidelity or external-LLM verdict.

Reviewed actual contracts, simulation, policy/coordinator, application/API, frontend,
existing independent tests and REV-ARCH/REV-SIM/REV-AI findings. I changed no
production file, manifest, server configuration, historical report or another
reviewer's `tests/review-cache.test.ts`. No paid call or deployment occurred.

## Independent verification of approved corrections

| Correction | Independent challenge and result |
| --- | --- |
| REV-FIX-01: compact cache and admitted-command isolation | Read the state-free cached-response type and clone boundaries. Independently executed the architect's retention/error regressions and the unchanged QA outcome-mutation regression. Added a distinct queued-pause test: while an earlier decision is pending, mutate the caller-owned queued request into reset; the admitted pause still executes, the run/incident survive, and cached failure evidence remains original while retry returns fresh state. Passed. |
| REV-FIX-02: invalid providers cannot suppress valid peers | With one repair crew, injected transport requests separately attempt forbidden power repair and a nonexistent road. Both reach authoritative rejection while legitimate energy repair still applies using that crew. Final committed resource assignments are unique. Passed. |
| REV-FIX-03: event identity after failed coordination | A real application coordinator alternates failed/successful decision cycles across flood and twelve step commands, then pause. Numeric engine events and foreign-format failure events coexist without duplicate retained IDs. Passed. |
| REV-FIX-04: recurring flood waves | Added application-level recovery/recurrence preserving resolved history and distinct new wave IDs. Separately contain one neighbour while its source remains active for four ticks: the old wave cannot reinfect it, but a later wave does before global recovery. Passed. Existing replay tests also pass. |
| REV-FIX-05: deadlines and uncertain command reconciliation | Authored independent browser tests for hanging initial GET, hanging POST with released controls, dismissal that cannot resume mutations, and an actually committed flood whose response is lost. Refresh reconciles the committed state without replaying flood; autoplay resumes only after reconciliation. Root executed all three plus the existing user-flow/accessibility scenarios against the final production build: passed. |

The provider-completion regression previously assumed all requested resource IDs
were unique before admission. That assumption is obsolete after REV-FIX-02.
It now compares deterministic proposal output, actual engine outcomes, exclusive
**committed** units and idempotent retry. Safety assertions were retained at the
authoritative boundary rather than removed.

## Nine-step quality gate coverage

| Gate | Evidence |
| --- | --- |
| 1: Open command centre | Real browser load and bounded initial-fetch/reconnect tests |
| 2: Start simulation | Real same-origin Start control and authoritative running response |
| 3: Trigger selected flood | Browser Northbank selection and flood POST |
| 4: Infrastructure effects | Independent causal road/power/pump/hospital test plus map/table assertions |
| 5: Five agents inspect | Actual city orchestration returns all five contract identities and reports |
| 6: Structured explanations | Proposal reasons/expected impacts and browser report/dependency inspection |
| 7: Legal execution and rejection | Capability, target, malformed/stale/run/conflict/resource/idempotency regressions |
| 8: Truthful visible state | Applied roster outcomes, map/panel/resource values, failure/reconciliation and recovery/reset browser checks |
| 9: Reproduction | Seed plus recorded operator/proposal inputs replay identically; recurring-wave invariants also pass |

## Execution evidence and attribution

Independently executed:

```powershell
npm.cmd test
npm.cmd run typecheck
```

Result: **62/62 Node tests passed, zero failed/skipped/cancelled**. Typecheck exited
0, including a second check after the browser additions. Five new independent
review regressions supplement implementer and earlier QA tests.

The orchestrator executed the QA-authored six-scenario Playwright suite against
the reviewed production build: **6/6 passed in 15.4 seconds**. The orchestrator
also reported a successful production build; a sandbox `.next` mkdir denial was
resolved through proper escalation without code changes. I did not independently
restart/build the server or rerun browsers concurrently. Browser results are
explicitly root-executed evidence, not claimed as my own execution.

## Challenges to specialist conclusions

- Architecture's compact-cache correction removes redundant historical city
  snapshots, but does not establish globally bounded run/alias retention; see
  proposal 1. Origin checks are not authentication, and process memory is not durable.
- AI coordination expresses bounded heuristic choices and declared dependencies,
  not LLM reasoning or a peer-negotiation scheduler. Requested units are not allocations.
  The independent invalid-provider test confirms domain admission still protects peers.
- Simulation wave/event corrections work under the tested compositions. Graph
  reachability does not yet constrain ambulance/crew arrival, and threshold-based
  utilities are not calibrated flow/physical solvers. These are disclosed scope
  limitations, not reasons to relabel this educational foundation as production-ready.
- Frontend uncertainty handling is now more than hiding an error: dismissal cannot
  clear the reconciliation gate. The lost-response test verifies the important case
  where the server already changed state.

## Three ranked improvement proposals

### 1. Medium — Define reset-alias and retry-receipt lifetimes

**Problem:** An isolated probe performing fifteen resets retained sixteen session-map
keys pointing to one session, while the current canonical ledger had one record.
Reset adds a new run-ID alias; old aliases and cached receipts have no explicit
lifetime. This is a residual retention concern, not a recurrence of snapshot duplication.

**Solution:** Specify bounded alias/receipt retention and explicit expired-receipt
responses, preserving the agreed reset-retry guarantee before changing storage.
**Benefit:** Predictable long-lived local memory and clearer generation semantics.
**Complexity:** Medium. **Dependencies:** Application owner, architect contract and
QA lifecycle tests. **Risks:** Premature cleanup can break exact retries or permit
duplicate reset; policy agreement must precede implementation. Status: deferred proposal.

### 2. Medium — Tighten request media types and bounded body reading

**Problem:** A direct handler probe accepted `Content-Type: application/jsonp`
with HTTP 200 because matching uses a substring. The body limit is checked after
full text buffering and counts characters rather than incoming bytes, corroborating REV-ARCH.

**Solution:** Parse the actual media type, allow documented JSON parameters, enforce
a byte limit while streaming and return structured read/cancellation errors.
**Benefit:** Accurate API boundaries and predictable invalid-request handling.
**Complexity:** Low-to-medium. **Dependencies:** API owner and independent multibyte,
truncated-stream and media-type tests. **Risks:** Mishandling encodings or valid charset
parameters can reject legitimate clients. Status: deferred local hardening proposal.

### 3. Medium — Add a bounded scenario matrix and policy scorecard

**Problem:** Passing named regressions does not systematically measure policy benefit
or cover every district/seed/severity/recurrence/failure interaction.
**Solution:** Run a reproducible bounded matrix and compare policy versus no-action
outcomes, including exposed-resident/service-unavailability ticks and rejected work.
**Benefit:** Detect starvation, threshold regressions and ineffective cooperation.
**Complexity:** Medium. **Dependencies:** Simulation-defined units, AI adapter seams,
QA fixtures and orchestrator-agreed metrics. **Risks:** Synthetic scores can be gamed
and cannot establish real emergency effectiveness. Status: future evaluation proposal.

## Handoff

Approved fixes are supported by passing independent regressions and the attributed
final browser gate. Remaining medium proposals are disclosed for prioritisation;
they were not silently implemented. External services, durable/multi-user hosting,
synchronous untrusted-code isolation and real-device certification remain outside
this local milestone's verified scope.
