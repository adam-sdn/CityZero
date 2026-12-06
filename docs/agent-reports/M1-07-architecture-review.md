# M1-07: Architecture and integration audit

Date: 2026-12-06
Reviewer: systems-architect
Scope: application, API, simulation and AI integration against the frozen contract
Status: bounded review complete; authorised retention correction completed as REV-FIX-01 for independent QA

## Outcome

The current local foundation preserves the intended authority boundary: offline AI
returns proposals, simulation enforces capabilities/targets/resources, and one queued
application writer serialises each run. No external provider is configured or called
by the default AI path. This is not a physical network forecast, durable service or
multi-process design. Milestone acceptance remains with the orchestrator.

This reviewer authored the shared contract; the audit independently inspected the
other owners' integration code. Independent QA remains responsible for verifying
the contract and this reviewer's subsequent correction.

## Defect found, reported and independently rechecked

The original `CityzeroCoordinator.create()` evicted the oldest run without checking
pending commands, contradicting its comment that active mutations remain addressable.
An injected deferred coordination request plus 64 newly created runs made the active
run disappear: `get(activeRun)` returned undefined and a pause request returned
`RUN_NOT_FOUND`. The original pending command later reinserted the run.

The application owner corrected this with pending-command tracking and idle-only
eviction across unique sessions/aliases. Independent replay of the same scenario now
keeps the active run addressable; the original coordinate request and a queued pause
both succeed, ending paused. No production file was changed by this reviewer during
the audit. Keep an explicit eviction regression in the test suite.

## Verified boundaries and evidence

- `src/simulation/engine.ts`: validates the full batch at one observed revision;
  sorts priority/agent/ID; rechecks current resource/domain constraints; reserves
  conflicting targets; records deterministic outcomes and commits one revision.
- Resource IDs are structurally unique. Capabilities distinguish the five agents;
  unavailable or incompatible units cannot be allocated. Release occurs on explicit
  logical ticks. Rejected-only batches do not recompute domain state.
- Exact action/command identity checks precede stale-context checks. Changed-content
  reuse is rejected; retry outcomes do not rewind canonical state. Reset establishes
  a fresh generation and rejects obsolete new work.
- `src/application/index.ts`: command queue survives rejection, snapshots are cloned,
  cached retry evidence is cloned, and failed coordination leaves the incident while
  emitting a visible warning. Application cache retention is reviewed in REV-ARCH.
- `src/ai/index.ts`: local policies only by default; injected providers receive frozen
  snapshots, bounded asynchronous timeouts and structural/run/agent checks. Domain
  validation remains in simulation. A timeout cannot preempt synchronous CPU work;
  arbitrary injected functions are not a security sandbox.
- `src/app/api/simulation/route.ts`: supplied mismatching origins are rejected against
  the public Host/protocol, fixing localhost-versus-127.0.0.1 browser mismatch. The
  current route allows an absent Origin header for nonbrowser callers; it is not
  authentication or evidence that every caller is same-origin. Proxy-header trust
  would need review before any different hosting arrangement.

Independent command:

```powershell
node --import tsx --test tests/application.test.ts tests/api.test.ts
```

Result: **8 passed, 0 failed**. Coverage includes real flood-to-five-agent outcomes,
malformed API/origin input, concurrent stale work, exact retry/current snapshots,
outward-mutation isolation, pending reset and recoverable coordination failure.
These are source-handler tests, not browser or production-server verification.

## Remaining limits and handoff

The audit found three medium local-maintenance proposals, recorded with source
evidence in `REV-ARCH.md`: compact retry retention, explicit allocation/lifecycle for
runs, and bounded body reading. The orchestrator authorised the compact retry
correction and a minimal validated-input snapshot subfix. Both are implemented;
eleven focused API/application/cache tests and the project typecheck passed. Independent
QA still verifies the reviewer-authored fix. The other proposals remain deferred. No provider, hosted service,
database, deployment or significant feature expansion is recommended for this fix.

The application owner handles browser-origin rebuilding/restart verification.
Independent QA gates integrated behaviour. This report does not accept the milestone.
