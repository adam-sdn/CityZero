# REV-AI: Runtime autonomy, coordination and failure review

Date: 2026-12-06
Role: ai-engineer; reporting to Chief Engineering Orchestrator
Status: scoped review complete; authorised REV-FIX-02 implemented; independent QA pending
Owned changes: `src/ai/` and this report only

## Assessment

The five runtime agents have genuine, bounded **heuristic autonomy**: each inspects
the current city, selects a domain-specific response, explains its intended impact
and can remain idle. They are not LLMs, learned policies or the Codex engineering
team. `COORDINATION_MODE`, summaries and provider defaults describe this truthfully.
State-dependent choices include exposure-based evacuation, safe road clearance,
damaged-substation repair, hospital-pressure dispatch and flood pumping.

Communication is structured observation/dependency reporting and central arbitration,
not peer-to-peer negotiation. Dependency reasons are mostly fixed declarations;
they do not constitute a dependency scheduler. This is adequate for the local M1
foundation if described accurately. Unit reservations, ordering, schema/context
checks and an authoritative engine boundary provide real coordination.

The default coordinator does not mutate city state or import the engine. Provider
snapshots are isolated/frozen. Malformed output, impersonation, stale context, throws
and asynchronous timeouts produce visible recoverable rejection activity. No paid
provider is configured. Timeouts cannot interrupt synchronous CPU-blocking callbacks;
that remains an integration limitation, not a default network failure path.

This is a responsibility-scoped review by the original AI implementer, with fresh
reproduction probes. It does not replace another reviewer's independent QA.

## Evidence and recovery check

Inspected role instructions, `src/ai/index.ts`, both coordinator test files,
`src/simulation/engine.ts`, `src/application/index.ts`, independent coordination tests
and `tests/integration-regressions.test.ts`.

The root recovery correction now excludes adequately repaired recovering substations
and pumps from repeated restoration. Fresh seed-42 critical floods in Northbank and
Southbank, followed by 30 automatic steps **without manual recover**, both reached
zero district flooding and all six facilities operational at health 100. Each run
recorded one utility-repair action. The previous recovery-window renewal defect did
not reproduce.

## Ranked proposals and findings

### 1. HIGH — Admit untrusted actions before allowing them to suppress valid peers

**Problem:** Reproduced a fault-isolation defect. In a Northbank moderate flood, an
injected transport provider requested `restore_power` on `substation-north` at
priority 1. Structural validation passed; its coordinator reservation removed the
legitimate energy proposal. The engine then correctly rejected transport's forbidden
capability, leaving the valid repair unsubmitted. An invalid target could similarly
request another agent's crew. State authority remained safe, but recovery was suppressed.

**Solution/status:** Orchestrator authorised REV-FIX-02. Implemented separation of
trusted local reservations from injected requests. Local candidates retain distinct
unit assignment; injected candidates await engine domain admission and conflict
resolution. Injected IDs colliding with local IDs are rejected before engine records
can be poisoned, regardless of candidate priority. Ambiguous IDs shared by injected
agents are quarantined. No engine import or contract change was introduced.

**Benefit:** Invalid provider actions no longer remove valid local work before
authoritative validation. Legal higher-priority injected actions can still win an
actual engine resource conflict, preserving priority semantics.

**Complexity:** Medium; correction and five focused regressions completed.

**Dependencies:** Application/QA consumers must distinguish requested units from
committed allocations. Engine capability, target and resource admission stays final.

**Risks:** Injected proposal arrays can now request the same unit; they are not
committed reservations. The engine must continue enforcing single allocation. Existing
tests asserting uniqueness before engine admission require a meaningful assertion
change, not removal of conflict verification. Independent QA is still required.

### 2. MEDIUM — Reuse actual route feasibility instead of only parallel links

**Problem:** Reproduced a default-policy capability gap. Set valid synthetic
`road-13` load to capacity and congestion to 100, leaving other roads nominal.
Transport returns no proposal and reports waiting for an alternate route because
its predicate requires a direct parallel road. The engine accepts a `reroute` for
that same target through West Connector and Market Road using its multi-hop search.

**Solution:** Agree a read-only route-feasibility interface or shared graph utility
with simulation/architecture; use it for candidate discovery without importing
mutation logic. Keep engine revalidation at commit.

**Benefit:** Use already-supported network alternatives without consuming repair
crews or incorrectly describing an available route as unavailable.

**Complexity:** Low-to-medium; a bounded coverage correction, not a new routing platform.

**Dependencies:** Simulation owns topology/feasibility; architecture coordinates the
query boundary; QA adds parallel-link and multi-hop fixtures.

**Risks:** Duplicated routing logic can drift; a route feasible at observation can
lose capacity before application. Final engine checks remain essential.

**Status:** Open recommendation; no route production code changed by this review.

### 3. MEDIUM — Measure policy effectiveness, not only valid activity

**Problem:** Current tests establish deterministic legality and illustrative recovery,
but do not compare decisions with an untreated baseline. Static dependency text and
busy activity feeds can imply useful cooperation without measuring its effect.

**Solution:** Add an offline fixed-scenario scorecard comparing local-policy runs with
no-action runs: exposed-resident ticks, service-unavailability ticks, flood duration,
resource occupancy and rejected/wasted requests. Record explicit objectives and
interpret dependency messages as advisory until measured scheduling is warranted.

**Benefit:** Demonstrate where autonomous decisions help and expose starvation or
threshold regressions before adding complex negotiation or model integrations.

**Complexity:** Medium test/evaluation work; optional subsequent improvement.

**Dependencies:** QA supplies independent scenarios; simulation defines units;
orchestrator agrees success criteria and scope.

**Risks:** Synthetic-model scores can be gamed and do not establish real emergency,
medical or physical-network validity. Metrics need multiple seeds/severities and
must not substitute for domain validation.

**Status:** Proposed future evaluation work; no new feature/service authorised here.

## Correction verification and handoff

- `node --import tsx --test src/ai/coordinator.test.ts src/ai/provider-isolation.test.ts tests/integration-regressions.test.ts`: **18 passed**.
- `npm run typecheck`: **passed**.
- Regressions prove forbidden transport repair and unknown-road requests cannot
  suppress a legitimate energy repair, including an actual shared requested crew.
  Cross-agent identity poisoning and valid priority-winning resource contention are covered.
- `node --import tsx --test tests/coordination.test.ts`: **3 passed, 1 expected
  assertion failure** in QA-owned line 77: it requires provider-requested units to be
  unique before engine admission. Deterministic output comparison passes. QA should
  instead verify final engine outcomes and single committed allocation. This file
  was deliberately not edited; the full gate is pending that independent update.

Only the orchestrator may accept this correction/milestone after independent QA and
integration. No paid integration, external service, deployment or scope expansion occurred.
