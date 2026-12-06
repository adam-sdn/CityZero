# REV-SIM: Simulation mechanics and cascade review

Date: 2026-12-06
Role: simulation_engineer
Status: review complete; two explicitly authorised corrections implemented; independent QA acceptance pending

## Scope and review independence

Reviewed the configured role, current simulation, shared contracts, runtime policies,
application coordinator and independent foundation/integration tests. Investigation
began read-only. After receiving reproducible findings, the orchestrator explicitly
assigned REV-FIX-03 and REV-FIX-04. No other production changes were made.

I authored the initial engine. This is a specialist self-review and cross-domain
integration challenge, not a replacement for independent QA or milestone acceptance.

## Assessment

The foundation is coherent for its stated synthetic scope: explicit units, finite
resource units, immutable transitions, stable action ordering, logical ticks and
recorded decisions. Flood spread reads a pre-tick snapshot, crossing at most one
district boundary per tick. Six districts and fixed dependency passes bound the
current cascades. Electricity failure affects pumps and hospital service; upstream
power is a prerequisite for water restoration.

The mechanics are operational rules, not physical solvers. Hospital backup is a
fixed availability reduction with no fuel horizon; power/water capacity does not
drive a network flow balance. Unit dispatch changes location immediately and does
not require a reachable road. Those are documented simplifications, not newly
discovered safety defects or evidence of geographic forecasting capability.

## Reproduced defects and corrections

### REV-FIX-03 — High: event identity collisions after coordination failure

Before correction: inject a throwing coordinator, then execute `start`, a moderate
Northbank `flood`, and `pause`. Returned event IDs ended:

```text
... event-7, coordination-failed-2, event-1
```

The duplicate `event-1` represented both Start and Pause. Engine `addEvent` parsed
only the final event; the application's differently named failure event reset its
numeric counter. This breaks reliable timeline identity and React list keys.

Correction: scan retained numeric `event-N` identifiers for their maximum, ignoring
foreign formats. The same real application probe now ends with `event-8`, and its
duplicate-ID set is empty. A focused regression exercises the foreign-event boundary.

### REV-FIX-04 — Medium: historical recovery granted permanent flood immunity

Before correction: Northbank critical flood → step → recover → ten ticks → another
Northbank critical flood → step. The first wave flooded `northbank`, `old-town` and
`west-end`; the second flooded only `northbank`. `stepTick` rejected every neighbour
with any historical resolved incident, without identifying the wave.

Correction: add backward-compatible optional `Incident.waveId`; all newly created
engine incidents populate it. Operator flood commands create deterministic wave IDs;
propagation inherits them. Contained/resolved districts resist that same wave, while
a later wave can affect them. A contained incident may reopen and acquire the new
wave; resolved history remains, with a fresh incident for the new wave. Already-active
districts receive no duplicate unresolved incident. Legacy incidents use their own
incident ID as a fallback wave identity. The architect approved this narrow shared
contract/documentation handoff.

## Improvement proposals and disposition

1. **High — robust event identities; actual defect, corrected.** Problem: an
   application-owned event format invalidated the engine's sequencing assumption.
   Solution: allocate above every retained numeric engine ID and test mixed producers.
   Benefit: truthful timeline correlation and stable UI keys. Complexity: low.
   Dependencies: application event producers, frontend and independent QA. Risks:
   broader distributed event ordering still requires an explicit storage/sequence
   contract; this fix provides local retained-history uniqueness only.

2. **Medium — wave-scoped containment; actual defect, corrected.** Problem: one
   recovered flood prevented later cascades. Solution: explicit deterministic wave
   identity with same-wave protection and new-wave reopening. Benefit: repeatable
   recurring-emergency scenarios without sacrificing stable recovery. Complexity:
   low-to-medium. Dependencies: architect contract, simulation and QA. Risks: merging
   simultaneous active waves remains a simplified single-active-district model;
   imported old snapshots cannot reconstruct historical wave relationships.

3. **Medium — route-aware response units; enhancement, not implemented.** Problem:
   blocked roads currently affect transport displays/rerouting but cannot prevent a
   remote ambulance or repair crew from acting instantly. Solution: use graph paths,
   reserve units at dispatch and apply arrival effects at deterministic future ticks;
   specify inaccessible-target outcomes. Benefit: transport decisions meaningfully
   constrain emergency response. Complexity: medium. Dependencies: simulation,
   action contracts, AI preconditions, UI pending states and QA. Risks: deadlocks,
   changing in-transit routes and scarce-unit starvation need explicit policies.

4. **Experimental — bounded layered infrastructure cascades; enhancement, deferred.**
   Problem: hardcoded service groups, unlimited hospital backup and threshold-only
   coupling limit scenario depth. Solution: introduce one reviewed dependency at a
   time, such as finite backup fuel or a pump-capacity threshold; evaluate in fixed
   stages with monotone degradation, explicit recovery hysteresis, a work budget
   and causal events. Benefit: richer explainable consequences without uncontrolled
   recursion. Complexity: medium-to-high. Dependencies: architect scenario/contracts,
   simulation, AI planning and independent scenario QA. Risks: calibration burden,
   oscillations and unsupported realism claims. Requires separately scoped approval.

## Verification and handoff

Passed after corrections:

```powershell
node_modules\.bin\tsx.cmd --test src\simulation\engine.test.ts
node_modules\.bin\tsc.cmd --noEmit --incremental false
```

Simulation tests: **17/17 pass**, including all fourteen earlier tests and new
event/wave regressions. TypeScript exit code: 0. The real application failure probe
also reports no duplicate event IDs. No account-limit failure or paid service arose.

Changed only `src/simulation/engine.ts`, its test, the coordinated optional field in
`src/contracts/index.ts`, its paragraph in `docs/contracts/SIMULATION_V1.md`, and
this report. No application/UI/AI implementation was edited.

Independent QA should challenge new-wave reopening before containment resolves,
same-wave immunity after resolution, deterministic replay, and mixed event producers.
The orchestrator owns final integration, backlog disposition and acceptance.
