# V2-ARCH: Demonstration architecture and cascade contract review

Date: 2026-12-06
Agent/role: systems-architect
Assigned scope: read-only architecture/interface investigation for the authorised demonstration-ready goal and permanent CITYZERO visual identity.
Owned files: this report only.
Status: complete for orchestrator review; no implementation or milestone acceptance.

## Outcome

The existing modular Next.js/TypeScript architecture remains suitable for a local,
single-operator demonstration. Reuse the canonical contracts, deterministic engine,
five independently investigating policy agents, central resource arbitration,
single-writer coordinator, synthetic SVG map and independent test suites. A new
service, map vendor, paid provider or state-management framework is unnecessary.

The new request authorises a distinct demonstration/design iteration beyond the
already accepted foundation. Historical setup-only and one-domain restrictions
must not override that request. It does not authorise paid providers, deployment,
destructive changes or a GitHub push. The synthetic model and local deterministic
AI must remain labelled honestly.

## Evidence and current boundaries

Static inspection covered `AGENTS.md`, the systems-architect role, product brief,
architecture, decisions, `docs/contracts/SIMULATION_V1.md`, canonical contracts,
simulation engine/scenario, application coordinator, API route, AI arbitration,
command-centre request/lifecycle code and browser acceptance tests.

- `src/contracts/index.ts` defines shared commands, snapshots, proposals and outcomes;
  validators reject unknown fields, preserving a narrow interface.
- `src/simulation/engine.ts` has bounded one-boundary-per-tick propagation, logical
  ticks, wave-specific containment and authoritative capability/resource checks.
  Existing utility coupling already supports power failure causing an unflooded
  pump outage and downstream hospital degradation.
- `src/ai/index.ts:332` collects five investigations concurrently and centrally
  orders/reserves trusted local proposals. These are local deterministic policies,
  not a connected external language model. Providers remain untrusted requests.
- `src/application/index.ts:51` serialises commands per run, preserves failed-request
  isolation, stores compact retry receipts and publishes committed engine outcomes.
- `src/components/command-centre.tsx` bounds fetch/body waits, prevents overlapping
  mutations and requires reconciliation after uncertain outcomes.
- `tests/browser.spec.ts` exercises flood, all five agents, authoritative panels,
  recovery/reset, transport failure, keyboard map inspection and narrow viewports.
  Existing assertions do not verify the newly requested palette, material system,
  Cascade Mode, 320px/200% zoom or broad contrast compliance.

This investigation did not execute tests or launch a browser. Existing historical
pass counts are not presented as fresh verification. The report does not certify
the in-progress visual implementation.

Report validation: `git diff --check -- docs/agent-reports/V2-ARCH.md` emitted no
findings. The required UX output-lint script was attempted through Git Bash but
could not start: MSYS `NtCreateDirectoryObject` returned `0xC0000022` in this
environment. Its automated result is **not verified**; the required headings and
canonical four-column transition header are present for manual inspection.

## Missing acceptance items and risks

| Priority | Gap / evidence | Required acceptance or action |
| --- | --- | --- |
| High | No dedicated Cascade Mode variant in `SimulationCommand`; one-district flood is the only incident command | One operator action commits a documented simultaneous multi-district/utility disruption; replay, retries, resource conflicts, downstream healthcare/water and recovery verified independently |
| High | API `POST` accepts any content type containing `application/json`, buffers `request.text()` before checking 16,384 characters, and reads outside its error boundary | Parse exact media type, bound bytes during streaming, cancel oversize streams and return structured read/parse errors; prove no command execution on rejected input |
| High acceptance gap | Existing CSS uses many 8–11px operational labels and scattered literal colours; no fresh screenshot-based identity acceptance | Canonical design tokens and component/material rules; desktop/mobile/flood/cascade/error screenshots; measured contrast, keyboard and responsive review |
| Medium | `refreshInfrastructure` maps service catchments through fixed district sets and facility IDs, with two-level dependency ordering | Keep this explicit for the current fixed synthetic city; do not imply arbitrary network scalability. Generalise only when a second scenario needs it |
| Medium | Process-memory session aliases and command/action ledgers grow with repeated reset or long runs | Bound demonstration duration and document lifecycle limits now; future bounded retention must preserve exact retry/reset safety |
| Medium | Incident provenance is described through messages/entity IDs rather than a general causal graph | Reuse correlated existing events for this iteration; a general causal DAG is experimental until needed for a concrete inspection task |

## Minimal additive Cascade Mode contract proposal

Coordinate this proposal with simulation, AI, frontend, API and QA before edits.
It preserves `CityState` and the existing snapshot/outcome envelopes.

1. Add `SimulationCommand` variant `{ type: "cascade" }` using the existing required
   `id`, `runId`, `expectedRevision`; no caller-controlled arbitrary scenario payload.
   Validator permits only those four fields. Existing commands remain compatible.
2. Simulation owns a named, versioned synthetic preset and deterministic target IDs.
   For example, Northbank and East Market flood simultaneously, disabling both
   electrical catchments and disrupting connected roads, pumps and healthcare.
   Verify the final preset against resource/recovery behaviour before adoption.
3. Apply the preset atomically in one command revision. Create deterministic incident
   wave IDs from command identity/revision, seed every initiating disruption, then
   refresh dependent infrastructure once. Do not compose multiple API flood calls:
   intermediate coordination would undermine simultaneity and reproducibility.
4. Record a clear preset-start system event and normal incident/infrastructure events
   with existing `entityIds`. Existing incident, facility and resource types suffice;
   a new incident enum or broad dependency-graph API is unnecessary.
5. Treat a successful running `cascade` command like running `flood`/`step` for
   automatic observation/coordination in the application coordinator. Ready/paused
   semantics should match flood: update hazards, preserve lifecycle, allow explicit
   coordination. Frontend must explain whether autoplay/coordination is active.
6. Exact retries must return the original outcome without reseeding hazards or
   reallocating units; changed-content identity reuse, stale revision and wrong run
   reject without domain mutation. Reset clears active incidents and old proposals.
7. Independent QA compares identical seed + ordered commands + recorded proposals;
   asserts multiple simultaneous disruptions, downstream effects, no double resource
   allocations, adaptation on subsequent observations and bounded recovery.

The orchestrator remains the single integration writer for shared contracts unless
explicitly handing them to another owner. Simulation owns engine/preset files; AI
owns policies; frontend consumes the additive command; QA owns independent tests.

## State Inventory

Skill used: read `.agents/skills/ux-state-machine/SKILL.md`, its state inventory
template, canonical states and output template. Its upstream edge-case checklist is
absent from the installed package; that resource was not read or claimed verified.
Read `better-layout/SKILL.md` for interface review boundaries. No styling changes
were made by this architecture investigation.

- **ready / idle:** authoritative city shown with explicit run/incident actions;
  entered after initial load or reset.
- **loading / pending:** snapshot or command request outstanding; entered by mount,
  refresh or an operator command; conflicting mutations disabled.
- **running:** authoritative status is running; successful server responses schedule
  one subsequent logical step, never local domain mutation.
- **paused:** pause command confirmed; explicit steps/coordination remain possible.
- **empty:** incident/activity panels contain no records; entered on fresh city/reset,
  not confused with a failed fetch.
- **success:** committed flood/cascade/action outcome shown with actual state change;
  entered only when the server confirms, never on submission.
- **error:** authoritative validation or transport failure is visible with recovery.
- **stale / unknown:** a command outcome was not confirmed; entered on request/body
  timeout or transport failure; mutations wait for authoritative refresh or reset.
- **disabled:** pending or unreconciled state prevents conflicting actions.
- **retry:** explicit reconnect/refresh retries read authoritative state before a new
  mutation; an uncertain command is not blindly replayed with a new identity.
- **permission:** no user-role system exists in this local demonstration; API origin
  rejection is an error rather than a fictional privilege-elevation flow.

## Transitions

| From | Trigger | To | Notes |
| --- | --- | --- | --- |
| Initial | Mount requests stored run or fresh snapshot | Loading | Missing remembered run may create a fresh city with a visible local-session explanation |
| Loading | Valid snapshot resolves | Ready, running or paused | Use authoritative lifecycle and revision |
| Loading | Request/body timeout or read failure | Error / retry | Reconnect remains available |
| Ready or paused | Run command confirmed | Running | Autoplay follows confirmed state |
| Ready, running or paused | Flood or cascade button pressed | Pending | No optimistic hazard or resource claim |
| Pending | Incident command confirms | Prior lifecycle + success | Cascade seeds simultaneous disruptions; running mode coordinates automatically |
| Running | Pause command confirms | Paused | Stops future automatic steps |
| Pending | Validation rejection with fresh snapshot | Error + authoritative lifecycle | Explain reason; no false success |
| Pending | Timeout, lost response or network failure | Stale / unknown | Stop automatic mutations until reconciliation |
| Stale / unknown | Refresh resolves with authoritative snapshot | Ready, running or paused | Do not replay unknown mutation |
| Hazard active | Recovery command confirmed | Contained / recovering | Subsequent logical steps resolve incidents and repair facilities |
| Any loaded lifecycle | Reset confirmed | Ready / empty | New run, old decisions cannot apply |

## Gaps

- Cascade transition is proposed until the additive command is implemented and tested.
- The UX skill's upstream edge-case checklist is not bundled; do not claim its checks.
- New design-system screenshot, contrast, reduced-transparency and responsive checks
  are not verified by this read-only architecture report.

## Improvement proposals

| Proposal | Problem | Proposed solution | Expected benefit | Complexity | Dependencies | Potential risks |
| --- | --- | --- | --- | --- | --- | --- |
| ARCH-V2-1: atomic cascade preset | Sequential single-flood commands do not prove simultaneous multi-domain stress | Add the narrow `cascade` command and versioned deterministic preset above | Reproducible demonstration and meaningful coordinated resource contention | Medium | Contract agreement; simulation; coordinator; frontend; QA | An overly severe preset may hide adaptation behind permanent resource starvation; tune with replay evidence |
| ARCH-V2-2: bounded API ingress | Content-type substring match and post-buffer character check weaken input limits | Exact media type, incremental byte limit/cancellation and structured stream errors | Reliable rejection before parsing or engine mutation | Small–medium | API owner; independent stream/multibyte tests | Handling cancellation incorrectly can leak stream work or return ambiguous errors |
| ARCH-V2-3: canonical identity contract | Scattered colour/type/spacing rules permit drift and tiny operational text | Named semantic CSS tokens plus documented material, component, motion and acceptance rules | Coherent visual identity and repeatable future review | Medium | Frontend; orchestrator documentation; screenshot/contrast QA | Excessive transparency reduces legibility; tokens need opaque fallback and contrast-safe text colours |
| ARCH-V2-4: honest bounded session lifecycle | Long-running reset/receipt retention is unbounded despite bounded idle run count | Document supported local run lifetime now; later design compact tombstone/receipt retention before pruning | Honest demo limits and future predictable memory use | Small documentation; medium implementation | Coordinator owner; retry/reset invariants; QA | Naive eviction permits duplicate resets or loses exact retry guarantees |
| ARCH-V2-5: topology generalisation only when justified | District service catchments and dependency order are fixed IDs | Keep fixed topology explicit now; propose validated catchment graph/topological evaluation for a genuinely new scenario | Avoid unnecessary complexity while defining a safe expansion boundary | Experimental | New scenario requirement; simulation architecture; cycle/missing-ID QA | Generic graph design prematurely expands scope and can introduce cycle or order-dependent failures |

## Handoff and verification requested

The first three proposals fit the newly approved demonstration/design goal. Session
retention is a documented limitation/future improvement unless QA reproduces a
current acceptance failure. Topology generalisation remains experimental.

Request independent QA for engine/API changes, complete flood and cascade flows,
recovery/reset/replay and visual identity. Capture actual desktop and narrow-screen
screenshots, inspect them and correct material/legibility inconsistencies before
acceptance. Keep deployment, paid integrations and GitHub push gated by the user.
