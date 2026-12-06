# Milestone 1: CITYZERO simulation foundation

Date: 2026-12-06
Owner: Chief Engineering Orchestrator
Status: **verified and accepted for the local simulation-foundation scope**

## Delivered result

CITYZERO opens at [the local command centre](http://127.0.0.1:3000). A production
server was left running on loopback only. Start a city, select a district/severity,
trigger a flood, inspect the five specialist responses, advance recovery and reset.
The command centre uses actual server snapshots and validated outcomes.

The synthetic city contains six districts, fifteen roads, two hospitals, two
substations, two water facilities and twelve dispatchable resource units. Seeded
creation, logical time, ordered transitions and recorded operator/agent inputs
support deterministic reproduction. Flood propagation changes road access and
damages facilities; electricity dependencies affect water and healthcare services.

Five local deterministic policy agents cover emergency response, transport, energy,
healthcare and water. They report observations, dependencies, priorities, structured
proposals and expected impacts. They do not mutate the city. The engine checks
shape, identity, context, capability, targets, resources and conflicts before applying
actions. Invalid and stale actions are rejected; retries do not allocate resources twice.

## Tasks, agents and deliverables

The full priority/dependency/acceptance allocation is in [the implementation plan](MILESTONE_1_PLAN.md).

| Task | Owner | Delivered evidence |
| --- | --- | --- |
| M1-00 | Orchestrator | Next.js/React/TypeScript toolchain, lockfile, local scripts, layout and test configuration |
| M1-01 | Systems architect | Canonical contracts/validators and [contract report](agent-reports/M1-01-contracts.md); 33 initial validator assertions |
| M1-02 | Simulation engineer | Immutable seeded engine, topology, flood/cascade/recovery, resources and action validation; [report](agent-reports/M1-02-simulation.md), 14 implementer tests |
| M1-03 | AI engineer | Five policies, reservations, structured decisions and injectable timeout/failure seam; [report](agent-reports/M1-03-ai.md), 10 implementer tests |
| M1-04 | Frontend engineer | Interactive SVG map, inspections, infrastructure/resources, controls, activity, timeline and severity; [report](agent-reports/M1-04-frontend.md) |
| M1-05 | QA engineer | 19 independent Node tests and three browser scenarios under tests/; root executed and integrated the returned suite |
| M1-06 | Orchestrator | Per-run command queue/cache, local session API, lifecycle, automatic policy execution and authoritative snapshots |
| M1-07 | QA and architecture reviewers; orchestrator fixes/verification | Independent defects reproduced, fixes and three additional regression cases; browser gate passes |
| M1-08 | Orchestrator | This report, screenshots, run instructions and final memory/acceptance |

Contracts preceded domain implementation. Simulation, AI and frontend ran in separate
file areas within the host's three-worker capacity. QA subsequently authored
independent tests; architecture review examined lifecycle/integration. Shared manifests,
application/API files and project memory had one orchestrator writer.

## Verification evidence

| Check | Result |
| --- | --- |
| npm test | **46 passed**, zero failures/skips: 24 implementer, 19 independent QA, three integration regressions |
| npm run typecheck | Passed; final production build also typechecked the integrated sources |
| npm run build | Passed; static command-centre page and dynamic simulation API generated |
| npm run test:e2e | **3 passed** against the local production server using system Microsoft Edge, 10.3 seconds |
| Live local API | HTTP 200, valid snapshot, six districts |
| Manual browser interaction | City loaded, Start worked, critical flood changed roads/resources/services, five decisions and validated actions appeared |
| Configuration preservation | Existing six Codex TOMLs remain parseable; no model or permission override introduced |

Browser tests are in `tests/browser.spec.ts`; domain/API/application tests are under
`tests/`, with implementer tests under `src/ai/` and `src/simulation/`. Replay tests
consume recorded inputs rather than regenerating policy outputs.

## Nine-step acceptance gate

| Required behaviour | Verified evidence |
| --- | --- |
| 1. User opens CITYZERO | Production page renders with no browser page errors |
| 2. Simulation starts | Real Start POST succeeds and UI shows running |
| 3. User triggers flood | District/severity controls submit a real incident command |
| 4. Infrastructure updates | Engine tests verify road closures, power/water failures and healthcare dependency; UI matches returned states |
| 5. Agents inspect state | Response contains reports from all five domain agents |
| 6. Agents propose actions | Structured proposals include reasons, impacts, dependencies and priorities |
| 7. Engine validates/executes | Applied outcomes and resource assignments checked; independent invalid/conflict/stale tests pass |
| 8. Frontend displays changes | Browser assertions match map flood value, facility rows, available resources and Applied activity states |
| 9. QA reproduces scenario | Independent seeded replay and browser recovery/reset assertions pass |

The other browser scenarios verify that a failed request creates no optimistic
incident success, cross-origin commands remain rejected, refresh/retry recovers,
and a 390px viewport supports keyboard inspections, zoom and usable controls.

## Defects discovered and corrected

- **Origin check:** real Start was rejected when Next canonicalised Request.url to
  localhost. Compare the public request host/protocol while retaining cross-origin
  rejection; verified by real controls and the explicit forbidden-origin test.
- **Cached response isolation:** independent QA mutated a returned outcome and changed
  retry evidence. Cache cloned responses; the unchanged independent regression passes.
- **Pending-run eviction:** architecture review reproduced a busy run disappearing
  while new runs were created. Track pending work and evict idle sessions only;
  a capacity-pressure regression preserves addressability.
- **Activity ordering:** proposed activity appeared after committed activity and hid
  Applied status. Append new authoritative outcomes after observations/proposals;
  node and browser assertions check the final status.
- **Repeated repair:** policies kept renewing a healthy recovering facility's repair
  window. Allow sufficiently repaired recovering sites to settle; automatic-loop
  recovery now converges in a regression test.
- **Browser selector:** Next's route announcer created a second alert element.
  Narrow the failure-fixture assertion to the application's error banner; all three
  scenarios pass without weakening their behavioural assertions.
- **Framework-generated guidance:** disabled automatic framework edits to the
  hand-maintained AGENTS.md and explicitly scoped the bundler to this checkout.

## Screenshots

- [Flood response and Applied agent decisions](screenshots/milestone-1-flood.png).
- [Narrow viewport and keyboard inspection](screenshots/milestone-1-mobile.png).

## Limitations and remaining work

- AI is implemented as deterministic local policies. No external language model,
  paid API or live city dataset is connected. The UI states this explicitly.
- Floods and utilities are synthetic operational rules, not calibrated hydrology,
  electrical-flow or hydraulic solvers. Dispatch resources are pooled units;
  dispatch does not simulate physical vehicle travel/arrival.
- Runs and idempotency records are process-local memory. Restarting the host loses
  runs; multi-instance deployment, production authentication and durable storage
  require a separate design and authorisation.
- Responsive desktop/narrow browser behaviour was tested; real-phone hardware was
  not available. No physical-device claim is made.
- Independent QA authored and ran the initial suite and reproduced the cache defect;
  the architecture reviewer reproduced busy-run eviction. Their final worker turns
  hit the account usage limit before report/signoff completion. The orchestrator
  completed fixes, preserved independent assertions and ran the final 46-test and
  three-browser suites. No final post-fix human/agent reviewer verdict is fabricated.
- No external deployment, paid activation, commit or push was performed. Files are
  local working-tree changes and the supplied initial README was expanded with usage.

## Improvement evaluation

Accepted now: shared contracts, finite-resource arbitration, frozen observations,
idempotency, deterministic replay, visible failures, accessible map/list and the
integration corrections above. These directly support the authorised quality gate.

Deferred: real model-provider integration, durable run storage/export, calibrated
physical solvers, geographic mapping, travel-time resource arrival, richer traffic
optimisation, multi-user access and external hosting. They extend capability or
operating requirements and are not silently included in this milestone.

## Reproduce locally

From the repository root with Node 22 or newer:

```powershell
npm ci
npm test
npm run typecheck
npm run build
npm start -- -p 3000
```

In another terminal, run `npm run test:e2e`. The configured browser is installed
Microsoft Edge; no paid service is required. The browser fixture uses seed 42 and
Northbank flooding. Stop/restart resets in-memory runs. Use `npm run dev` for editing.

The orchestrator accepts the local simulation-foundation milestone on the evidence
above. Production readiness and external AI integration are not claimed.
