# V2-AI: deterministic cascade coordination and feasible rerouting

Date: 2026-12-06
Agent/role: ai-engineer
Assigned scope: verify five runtime policies against simultaneous cascade failures; correct demonstrated routing blind spot without changing simulation authority.
Owned files: `src/ai/index.ts`, `src/ai/cascade.test.ts`, this report.
Status: complete for independent review; no milestone acceptance claimed.

## Outcome

All five policies independently inspect the same cascade observation, communicate
infrastructure dependencies and produce structured proposals. The coordinator
resolves local finite-unit reservations deterministically and returns proposals;
the simulation alone validates and executes them. Re-observing a committed upstream
power repair changes the next energy target to the other broken feed. This is
state-driven local heuristic autonomy; no language model/provider is configured.

A concrete gap was reproduced: the engine supports connected multi-hop reroutes,
but transport only discovered direct parallel roads. A two-hop spare-capacity test
failed before the fix. Transport now performs read-only connectivity discovery
excluding the disrupted road, blocked links and exhausted capacity. It does not
allocate a path, move traffic or import the simulation engine. The engine chooses
and revalidates the actual corridor at commit. Disconnected/full corridors remain
unproposed. This closes an existing functional gap rather than adding road realism.

## Changes and ownership

- `src/ai/index.ts`: bounded-by-graph BFS feasibility and truthful alternate-corridor
  reason text; no authoritative state mutation or new dependencies.
- `src/ai/cascade.test.ts`: four meaningful tests for connected/disconnected
  corridors, cascade deterministic exclusive proposals, engine acceptance, immutable
  observations and revision-aware target adaptation.
- Shared contracts, simulation, UI, API and project memory were not edited. Root
  coordinated additive `cascade` command; simulation supplies its versioned preset.

## Interfaces and dependencies

Consumes existing `CityState`, `Road`, proposal/report/activity contracts and the
simulation-owned dual-bank cascade fixture. Production module has no simulation
import. Tests deliberately use the real engine to challenge policy feasibility.
Contract shape is unchanged. Engine legality remains authoritative if policy and
simulation constraints ever diverge.

## Verification evidence

- Before fix: new two-hop corridor test failed because no proposal was discovered.
- After fix: `npx.cmd tsx --test src/ai/*.test.ts`: **19/19 passed**. This includes
  four new tests and existing priority, scarce crews, malformed/failed/timeout
  providers, immutable snapshots, identity poisoning and provider-isolation cases.
- Cascade selected proposals all passed `validateActionProposal` and were actually
  applied by the engine in the new test; selected resources were unique.
- `npm run typecheck`: passed (exit 0).
- `git diff --check -- src/ai docs/agent-reports/V2-AI.md`: passed.
- No browser/screenshot claim: presentation is frontend-owned and independent QA
  must inspect it. No external calls, paid service or deployment occurred.

## State Inventory

Skill used: read `.agents/skills/ux-state-machine/SKILL.md` and its state inventory,
canonical state list, output template and now-present upstream edge-case checklist.
This report maps existing user-visible AI activities; no new UI state introduced.

- **Observing**: five reports expose current observations/dependencies when a valid
  running cascade or explicit coordination cycle requests decisions.
- **Proposed**: structurally valid candidates selected for engine admission; the
  activity explicitly describes expected impact, never committed success.
- **Deferred / rejected**: resource/identity conflicts or provider failure emits a
  reason; later coordination can retry after a new observation.
- **Idle / empty**: no actionable candidate exists; a truthful monitoring report
  explains that condition instead of fabricating actions.
- **Applied / domain rejected**: simulation outcomes, not this module, determine
  the committed UI state. Stale/unknown transport outcomes remain application/UI
  concerns; no AI-side optimistic transition is added.
- Permission and disabled actions retain existing engineering/runtime boundaries;
  this work adds no user roles or elevated capabilities.

## Transitions

| From | Trigger | To | Notes |
| --- | --- | --- | --- |
| Idle / previous outcome | Running cascade, step or explicit coordination request | Observing | Fresh immutable snapshot and revision |
| Observing | Local policy/provider returns admissible candidate | Proposed | Structured action, reason and expected impact |
| Observing | Provider rejects, throws or reaches timeout | Rejected / retryable | Peers continue; no silent fallback success |
| Observing | No actionable target or available resources | Idle / deferred | Never allocate unavailable units |
| Proposed | Engine validates and commits | Applied | Engine owns actual impact and resource deployment |
| Proposed | Engine rejects capability, state, resource or conflict | Domain rejected | Outcome is authoritative |
| Applied / rejected / idle | New observation after repair/resource release | Observing | Targets/resources recomputed, not replayed blindly |

## Gaps

- No provider is connected: local deterministic policy behaviour is verified, not
  natural-language reasoning quality.
- Resource geographic reachability/travel time is not part of the existing engine
  resource contract. This change only discovers traffic reroute connectivity.
- Fixed agent tie order is deterministic; it is not a proof of fairness for every
  future topology or sustained crisis workload.

## Risks, blockers and required fixes

No blocking AI defect remains in the executed checks. Graph feasibility duplicates
only a small engine precondition; future road eligibility changes must update the
read-only check and its real-engine tests. Independent QA must review this change.
The state-report Bash linter is not claimed as run; Windows host verification is
being handled with the project TypeScript/Node checks and report structure review.

## Improvement proposals

| Priority | Problem | Proposed solution | Expected benefit | Complexity | Dependencies | Potential risks |
| --- | --- | --- | --- | --- | --- | --- |
| High, implemented | Multi-hop engine capacity was invisible to transport policy | Read-only connected-corridor feasibility plus real-engine test | Useful valid reroutes without extra resources | Low | Existing road/status/capacity contract | Future eligibility drift; engine revalidation remains final |
| Medium, proposed | Equal-priority fixed role ordering may delay dependent power repair in sustained competition | Measure bounded multi-seed cascade episodes and critical-service restoration latency before changing tie rules | Evidence-driven resource fairness rather than arbitrary priority churn | Medium | QA scenario scorecard; agreed service metrics | A weighted heuristic can starve another role or obscure determinism |
| Medium, proposed | Activity reports state expected impacts but comparisons require inspecting event/state history | Frontend outcome details correlate proposal ID with committed delta or rejection reason | Operators distinguish intended and actual effects | Medium | Existing action records/outcome IDs; frontend/QA ownership | Derived deltas could misattribute simultaneous effects; label uncertainty |
| Experimental | AI and engine independently express route eligibility | Introduce shared pure read-only graph query only if more consumers or rules justify it | Reduce future policy/engine drift | Medium | Architect-approved neutral utility boundary, simulation owner coordination | Premature abstraction or inadvertent engine-authority leakage |

## Handoff

QA should independently exercise two-hop reroutes, blocked/full corridors, cascade
competition, subsequent observations, and invalid/timeout providers. Frontend must
continue displaying heuristic autonomy truthfully and separate proposal intent from
committed outcomes. Only orchestrator may accept the integrated goal.
