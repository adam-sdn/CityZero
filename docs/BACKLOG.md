# CityZero global backlog

## Mobility scenarios and deployable Leeds map — 2026-12-09

| ID | Priority | Owner | Deliverable / acceptance | Dependencies | Status |
| --- | --- | --- | --- | --- | --- |
| MAP-DEPLOY-01 | P1 | Simulation engineer, integrated by orchestrator | Versioned public MVT package, clean checkout has all manifest tiles, static headers preserve protobuf/gzip/cache/ODbL attribution | Processed borough inputs and existing map manifest | Implemented; 2,034 files / 54,256,593 compressed bytes; geospatial QA and 106 Node checks pass; production build passes; deployed response pending protected preview access |
| MOB-SIM-01 | P1 | Simulation engineer | Deterministic seeded event phases and separate pedestrian/vehicle demand, served throughput and congestion; invalid/stale scenarios reject; reroutes persist and obey effective restricted-road capacity | Existing simulation contracts and logical tick | Implemented; restricted-service clamp regression fixed and independently reviewed; 106 Node checks pass |
| MOB-AI-01 | P1 | AI engineer | Transport report observes synthetic mode-separated scenario pressure; candidate vehicle reroute states heuristic limits/tradeoffs; restricted alternate feasibility matches engine | MOB-SIM-01 | Implemented; independent QA core re-review passed; vehicle actions do not reroute pedestrians |
| MOB-APP-01 | P1 | Orchestrator | Selecting a fixed scenario produces fresh read-only advice; explicit coordination is required before validated proposals may apply | MOB-SIM-01, MOB-AI-01 | Implemented and regression-tested |
| MOB-UI-01 | P1 | Frontend engineer | Command centre offers baseline, four scenarios, separate mode metrics/overlays, approximate event focus markers, map-centred presentation and explicit action side effect | MOB-SIM-01, MOB-AI-01, design system | Implemented; typecheck and Node suite pass; screenshot/browser acceptance pending |
| MOB-QA-01 | P1 | QA engineer, independent | Verify determinism, overloads, reroutes, invalid/stale commands, static MVT URLs/headers, responsive/keyboard UI and event scenario end-to-end | MAP-DEPLOY-01, MOB-SIM-01, MOB-AI-01, MOB-UI-01 | Independent core QA, typecheck, 106 Node checks and production build pass; screenshot and actual browser/deployed tile checks remain open |

### Acceptance limits and next actions

- Traffic/crowd values are deterministic synthetic scenario estimates, not live or
  measured Leeds counts. Event locations are approximate; Otley Run is an assumed
  corridor. The model has 15 synthetic district corridors, not routable OSM streets.
- The transport agent can recommend/apply validated vehicle reroutes only. Pedestrian
  congestion/over-capacity is visible but pedestrian route allocation is not modeled.
- Candidate routes are corridor-level heuristics, not globally optimal urban plans.
- Next verify a signed-in Vercel preview and capture a settled map screenshot.
  The browser currently redirects to Vercel sign-in, so deployed tile responses
  and visual acceptance remain unverified.

## Current accepted MVP and handoff — 2026-12-07

The orchestrator accepts the bounded local Leeds MVP after independent L1-QA:
91Node checks, typecheck/build,12browser scenarios and2focused final-production
checks passed. Actual GIS/source/geometry/terrain validation and production visual
inspection passed within documented scope. No confirmed critical/high defect is
open. Reports: geospatial/L1_REPORT.md and agent-reports/L1-QA.md.

The app runs locally at http://127.0.0.1:3000 with real Leeds geography and explicitly
synthetic centre-sector operations. Data/height/routing/physics/production limits
remain explicit. No costs or external deployment occurred. The user authorises
one GitHub snapshot push and requested docs/CONTINUATION_PROMPT.md; future pushes
still require approval. Raw GIS, virtual environment and large derived caches are
ignored; a fresh checkout needs documented pipeline steps for full map coverage.

Next task L1-QA-NEXT-01 (Medium, qa-engineer; frontend supports): settled-frame
flood on/off capture and alignment review after base tiles load. Current visual
pixel comparisons overlap tile loading; geometry/source intersections passed.
This is a documented verification follow-up, not a confirmed critical/high defect.

Latest resume attempt (2026-12-09): the saved flood on/off frames differ in
background vector-tile detail, so they do not establish settled-frame alignment.
The fresh browser check did not run: port 3000 was occupied, and this shell was
denied localhost socket access. L1-QA-NEXT-01 remains pending; do not count this
attempt as a pass.

## Improvement proposal intake — 2026-12-09

| ID | Priority | Owner | Problem / proposal | Benefit and acceptance evidence | Dependencies and risks | State |
| --- | --- | --- | --- | --- | --- | --- |
| LEEDS-IDEA-01 | P2 | Frontend engineer; orchestrator integrates | City-map users cannot see which synthetic response agent is assigned to a simulated incident. Add markers for agent type, current status and assignment, with a detail on selection. | Makes coordination legible; accept only when markers match authoritative agent reports and incident targets, remain usable by keyboard and at mobile widths, and are clearly labelled as simulated rather than live tracking. | Uses existing AgentReport/ActionOutcome plus pinned geographic links. Current policies do not track physical positions; invented coordinates could mislead. | Authorized by the user on 2026-12-09; implementation status below |

The user authorised implementation on 2026-12-09. The dots now follow current
agent proposals to source-linked roads/facilities or explicitly synthetic sector
anchors; they represent target locations, not agent GPS positions. Co-located tasks
share one dot, keyboard-operable markers expose assignment details, and status uses
both color and a visible badge. Acceptance is pending screenshot/browser QA.

| ID | Priority | Owner | Deliverable / acceptance | Dependencies | Status |
| --- | --- | --- | --- | --- | --- |
| LEEDS-IDEA-01 | P2 | Frontend engineer; orchestrator integration and verification | Assignment dots reflect current reports/outcomes, use valid target geometry, group coincident targets, explain provenance/status, and remain accessible at desktop/mobile | Existing AgentReport/ActionOutcome and pinned Leeds target links | Implemented; typecheck, 96 Node tests and production build pass. Browser screenshot QA remains pending: the in-app browser reports ERR_CONNECTION_REFUSED for localhost. Independent specialists could not start in this host. |

## Previous milestone and investigation record

## Current Leeds mission — 2026-12-07

Leeds public-geography integration is active under geospatial/LEEDS_PLAN.md.
Research of the eight source families is delivered; ONS boundary, OSM regional
extract and EA DTM/DSM have been acquired. Pipeline completion, 3D map, geographic
AI/action integration and independent QA are in progress. Centre detail and full
borough coverage are explicitly separate. Prior V2 has 78 Node / 9 browser tests,
build/typecheck evidence; its two medium visual fixes are folded into L1-MAP and
still need retest. No GitHub push, external deployment or cost is authorised.

## Historical delivery record


## Active demonstration-ready goal (supersedes historical status below)

The user authorised continued local development and permanent CITYZERO visual
identity on 2026-12-06. V2_PLAN.md is the current task/ownership/acceptance plan.
V2-ARCH, V2-DESIGN/V2-UI and V2-SIM are in progress in parallel; orchestrator owns
canonical integration and durable instructions. V2-AI and independent V2-QA follow
as worker slots free. Milestone 1 remains accepted history; this new work is not
yet accepted. No push or external deployment is authorised.

Updated: 2026-12-06. Owner and prioritisation authority: Chief Engineering Orchestrator.

**Current: engineering review complete.** All five approved corrections are accepted after independent QA. No confirmed critical/high local finding remains open. Evidence: 62 Node tests, six browser scenarios, typecheck and production build. See `ENGINEERING_REVIEW.md` and `ACHIEVEMENTS.md`.

**Milestone 1 â€” CITYZERO simulation foundation: verified and accepted.**
M1-00 through M1-08 are complete. Canonical task ownership/dependencies/acceptance
are in `MILESTONE_1_PLAN.md`; final evidence is in `MILESTONE_1_REPORT.md`.
46 automated tests, three browser scenarios, typecheck and production build passed.
No active follow-up is required for the local quality gate. Provider integration,
durability, calibrated models and deployment are deferred proposals.

The earlier setup/investigation tasks below are retained as historical context;
their one-domain and planning-only constraints are superseded by Milestone 1.

| ID | Priority | Task and deliverable | Owner | Dependencies | Status |
| --- | --- | --- | --- | --- | --- |
| SETUP-01 | P0 | Clone the supplied repository and establish its initial state | Orchestrator | None | Complete: clone on `main`, initial commit `7318bcc`; initial tree contained README only |
| SETUP-02 | P0 | Establish orchestrator instructions, specialist roles, ownership and permission rules | Orchestrator | SETUP-01 | Complete: root AGENTS.md and five bounded specialist definitions; independent QA passed |
| SETUP-03 | P0 | Configure five specialist roles within supported host limits | Orchestrator; config reviewer | SETUP-02 | Complete: six TOMLs parsed; current documented schema checked; strict startup validation passed; live discovery not smoke-tested |
| SETUP-04 | P0 | Create product, architecture, backlog, decisions, team status, reports and contracts memory | Documentation delegate; accountable owner: orchestrator | SETUP-01, requested operating model | Complete: seven shared-memory documents reviewed; report SETUP-04-documentation.md |
| SETUP-05 | P0 | Independently review setup instructions/configuration and resolve material findings | QA/review delegate; fixes assigned by orchestrator | SETUP-02, SETUP-03, SETUP-04 | Complete: independent static QA passed with no material findings; report SETUP-05-qa-engineer.md |
| SETUP-06 | P0 | Verify final setup and decide milestone acceptance | Orchestrator only | SETUP-05 and required fixes | Complete: setup accepted; integrated report SETUP-06-setup-report.md; product work remains unstarted |
| PRODUCT-01 | P1 | Agree foundation scope and quality gate | Orchestrator with user | User authorisation | Complete: full infrastructure/flood/five-runtime-agent milestone authorised |
| PRODUCT-02 | P1 | Adopt architecture for foundation | Orchestrator | PRODUCT-01 | Complete: Next.js/React/TypeScript, local process coordinator, deterministic engine and offline policies |
| PRODUCT-03 | P1 | Finalise shared contracts | systems-architect | PRODUCT-02 | Complete: M1-01 canonical typed interfaces and validators |
| PRODUCT-04 | P1 | Allocate implementation areas and gates | Orchestrator | PRODUCT-03 | Complete: M1 plan assigns exclusive implementation tasks |

Priority meanings: P0 current milestone; P1 prerequisite for future product work; P2 future execution after prerequisites. Proposed improvements must be evaluated and prioritised by the orchestrator before becoming work. Significant MVP expansion requires user approval.

Each implementation task must identify its scope, deliverables, file owner, contract dependencies, acceptance criteria, verification, and required report. An agent's completion report is evidence for review, not milestone acceptance.

## Team initialisation and review

| ID | Priority | Deliverable | Owner | Dependencies | Status / evidence |
| --- | --- | --- | --- | --- | --- |
| INIT-00 | P0 | Discover five role files, map user labels and check delegation limits | Orchestrator | Setup | Complete: hyphen TOML names mapped to underscore worker tasks; no native role selector in current tool |
| INIT-01A | P0 | Read-only systems architecture investigation and three improvements | systems_architect worker | INIT-00 | Complete: agent-reports/INIT-01A-systems-architect.md |
| INIT-01B | P0 | Read-only runtime AI investigation and three improvements | ai_engineer worker | INIT-00 | Complete: agent-reports/INIT-01B-ai-engineer.md |
| INIT-01C | P0 | Read-only simulation investigation and three improvements | simulation_engineer worker | INIT-00 | Complete: agent-reports/INIT-01C-simulation-engineer.md |
| INIT-01D | P0 | Read-only frontend investigation and three improvements | frontend_engineer worker | INIT-00; available worker slot | Complete: agent-reports/INIT-01D-frontend-engineer.md |
| INIT-01E | P0 | Independent read-only QA investigation and three improvements | qa_engineer worker | INIT-00; available worker slot | Complete: agent-reports/INIT-01E-qa-engineer.md |
| INIT-02 | P0 | Compare findings, resolve planning ownership, propose architecture/milestones and update memory | Orchestrator | All five reports | Complete: reviewed and accepted as proposal delivery, not design adoption; INIT-02 report and ARCHITECTURE.md |
| INIT-03 | P0 | Independent review of integrated proposal, role reporting, memory and preservation | qa_engineer worker; orchestrator integrates | INIT-02 | Complete: no material defects; two wording fixes independently rechecked; agent-reports/INIT-03-qa-review.md |
| INIT-04 | P2 | Verify native custom-agent discovery and five simultaneous specialists in a capable host | Orchestrator | Native role-selection capability and host with at least six total slots | Not verified; current host only four total slots; no bypass or global configuration change authorised |

INIT investigations used three concurrent workers at most, with remaining tasks
scheduled as capacity freed. All five reports were delivered; the request to run
all five simultaneously was not achievable. Explicit role-file delegation was
verified; underscore task labels are not new configured aliases.

## Proposed development milestones

These are candidate milestones, not permission to implement or an accepted MVP.

| Milestone | Outcome | Exit evidence | State |
| --- | --- | --- | --- |
| M0: Engineering setup | Team configuration and shared memory | Setup QA and SETUP-06 report | Accepted historical milestone |
| M1: Initialisation and proposal | Five investigations, comparison and architecture proposal | Reports INIT-01A through INIT-01E, INIT-02 and INIT-03 independent review | Investigation/proposal delivery accepted; five-way/native activation criterion remains unmet |
| M2: Scope and interfaces | Agreed first scenario, architecture choices and contract/acceptance pack | Named users, one domain/emergency, units/time, valid/invalid examples, file ownership and review by affected specialists | Proposed; awaits product agreement |
| M3: Offline vertical slice | Deterministic simulation, scripted policy, accessible UI and coordinator | Valid/rejected/stale/duplicate actions, lifecycle safety, replay and visible authoritative outcomes independently verified | Proposed; no code started |
| M4: Controlled expansion | A separately scoped provider integration or additional infrastructure coupling | Agreed added value, regression evidence and any required spend/deployment approvals | Deferred proposal; not silently part of M3 |

## Recommended first development tasks after authorisation

Paths are candidate ownership areas only and do not yet exist. The architect is
explicitly assigned the proposed coordinator integration task; this is not blanket
ownership of AI, simulation or UI. The orchestrator allocates shared manifests and
lockfiles to one writer.

If Next.js is adopted, DEV-07 also owns the thin API route entrypoint files even
when they are located under `src/app/api/`. Frontend owns UI routes/components and
excludes those API files. Assign exact files before work. Idempotency retention
and replay-versus-retry behaviour across reset/restart remain contract decisions.

| ID | Priority | Task / candidate file owner | Dependencies | Acceptance evidence | Status |
| --- | --- | --- | --- | --- | --- |
| DEV-01 | P1 | Architect coordinates shared contracts/examples; domain owners specify semantics; QA reviews | PRODUCT-01, PRODUCT-02 | One scenario; units, IDs, clock, commands/outcomes; valid, malformed, stale and duplicate examples; one canonical contract source | Proposed |
| DEV-02 | P1 | One integration writer scaffolds chosen toolchain, module boundaries, test commands and CI | PRODUCT-02 | Reproducible local checks; explicit long-lived run-state host; no secrets in client or paid-provider requirement | Proposed |
| DEV-03 | P1 | simulation-engineer: deterministic one-domain kernel and scenario under src/simulation/ | DEV-01, DEV-02 | Resource/capacity rules, ordered time/inputs, rejection without mutation, replay and bounded cascade semantics | Proposed |
| DEV-04 | P1 | ai-engineer: offline policy/adapter and failure evaluations under src/ai/ | DEV-01, DEV-02 | Contract-valid proposals plus malformed, stale, duplicate and failed cases; no direct city-state mutation or external calls | Proposed |
| DEV-05 | P1 | frontend-engineer: fixture-driven map/list, command status and activity views | DEV-01, DEV-02 | Consistent IDs/revisions, keyboard/text access and pending/applied/rejected/failed/stale states; no assumed success | Proposed |
| DEV-06 | P1 | qa-engineer: independent contract/invariant/scenario checks under tests/ | DEV-01, DEV-02 | Real adapter outputs and fixtures checked against common contract; independent stale/duplicate/resource/replay assertions | Proposed |
| DEV-07 | P1 | systems-architect: explicitly bounded application/session/API composition and run-record interface under src/application/ | DEV-03, DEV-04, DEV-05; coordinate DEV-06 | Single writer per run; atomic validation/commit and idempotent result; pause/reset rejects obsolete callbacks; coherent outcomes reach UI | Proposed |
| DEV-08 | P1 | qa-engineer independently verifies complete vertical slice; orchestrator assigns fixes | DEV-06, DEV-07 | Reproducible end-to-end valid and failure paths; no double allocation, stale application, false UI success or replay divergence | Proposed |

DEV-01 and DEV-02 can progress independently after architecture choices. After both,
DEV-03/04/05/06 are independent workstreams, subject to host scheduling and exclusive
files. DEV-07 integrates them; DEV-08 gates milestone acceptance.

## Improvement intake

All fifteen specialist improvements are recorded and evaluated in
`agent-reports/INIT-02-orchestrator-review.md`. Contract fixtures, traceable safe
actions, offline AI, replay and independent gates are recommended foundations for
M2/M3, still proposed. Additional infrastructure coupling, real-world maps, providers,
multiple runtime agents, production persistence and separate services remain
unapproved future scope. No proposal automatically creates an implementation task.

## Review correction acceptance

| Task | Priority | Owner | Acceptance evidence | Status |
| --- | --- | --- | --- | --- |
| REV-FIX-01 | Medium | systems-architect | Compact retry metadata, original result/fresh state and isolated queued intent; independent QA | Accepted |
| REV-FIX-02 | High | ai-engineer | Invalid provider cannot suppress valid local peer; engine allocations remain exclusive | Accepted |
| REV-FIX-03 | High | simulation-engineer | Unique event IDs after decision failures and later commands | Accepted |
| REV-FIX-04 | Medium | simulation-engineer | Same-wave protection and new-wave recurrence/replay both verified | Accepted |
| REV-FIX-05 | High | frontend-engineer | Bounded request/body wait; authoritative reconciliation before resumed mutations | Accepted |

All five specialist review tasks are complete. REV-QA independently recommends
acceptance; full evidence and seventeen proposal dispositions are in ENGINEERING_REVIEW.md.

## Assigned deferred review proposals

These are planning items, not active implementation. No critical/high task remains open.

| ID | Priority | Owner | Dependencies | Expected deliverable / future acceptance |
| --- | --- | --- | --- | --- |
| REV-NEXT-01 | Medium | systems-architect and frontend/API owners | ARCH-2, UI-2; contract coordination | Explicit creation/expiry semantics without broken reload/reset retries |
| REV-NEXT-02 | Medium | Orchestrator/API owner | ARCH-3, QA-2; stream fixtures | Exact JSON media type, byte-bound streaming and structured read failures |
| REV-NEXT-03 | Medium | systems-architect | QA-1; agreed lifecycle policy | Bounded reset aliases/receipts without duplicate resets |
| REV-NEXT-04 | Medium | simulation-engineer and ai-engineer | AI-2; shared read-only graph query | Existing multi-hop feasibility discoverable by policy, revalidated at commit |
| REV-NEXT-05 | Medium | frontend-engineer | UI-3; visual/keyboard QA | Measured legibility/contrast and compact-screen controls without keyboard regression |
| REV-NEXT-06 | Medium | frontend-engineer | UI-4; canonical outcome IDs | Bounded existing-outcome details, actual versus expected impact explicit |
| REV-NEXT-07 | Medium | qa-engineer | AI-3, QA-3; agreed synthetic units/metrics | Bounded scenario matrix and policy/no-action scorecard |
| REV-NEXT-08 | Medium enhancement | simulation-engineer | SIM-3; separately scoped cross-domain contract | Proposed route-aware arrival semantics, not silently part of M1 |
| EXP-01 | Experimental | systems-architect and simulation-engineer | SIM-4; separate scope agreement | One bounded causal infrastructure layer with hysteresis/replay evidence |
