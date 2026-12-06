# INIT-02: Team initialisation and orchestrator review

Date: 2026-12-06
Role: Chief Engineering Orchestrator
Scope: discovery, read-only investigations, comparison, architecture proposal and memory
Status: investigation/proposal delivery accepted by the orchestrator after independent QA

## Task 1: Agent discovery and availability

All six TOMLs parse, with five exact configured role files. Names use hyphens;
the user-requested underscore identifiers were used as worker task names:

| Requested task | Configured role | Worker | Result |
| --- | --- | --- | --- |
| systems_architect | systems-architect | /root/systems_architect | Read-only report received |
| ai_engineer | ai-engineer | /root/ai_engineer | Read-only report received |
| simulation_engineer | simulation-engineer | /root/simulation_engineer | Read-only report received |
| frontend_engineer | frontend-engineer | /root/frontend_engineer | Read-only report received |
| qa_engineer | qa-engineer | /root/qa_engineer | Independent read-only report received |

The available `collaboration.spawn_agent` tool has no custom-role selector. Each
worker was explicitly instructed to read and follow its configured TOML and did so.
This verifies delegation using configured responsibilities; it does not prove native
automatic discovery or registration of underscore aliases. No model/reasoning or
permission override was supplied, and configuration was preserved.

## Task 2: Parallel read-only investigation

The project requests five concurrent subagents, but this host permits four active
agents total, including the primary. The requested five simultaneous specialists
could not run here. The first three workers investigated in parallel; frontend
started after AI finished, and QA followed when capacity was free. No host limit
or security control was bypassed. Five-way execution remains unmet in this session.

All workers inspected the repository, objective, responsibilities, reusable assets,
dependencies and risks and returned exactly three improvement proposals. They made
no file changes. Before any orchestrator report/memory write, SHA-256 comparison of
all 18 pre-investigation files found **zero changes**. The orchestrator then recorded
the reports and made the authorised documentation updates.

## Individual reports

| Report | Main finding |
| --- | --- |
| [Systems architect](INIT-01A-systems-architect.md) | No product foundations exist; coordinator/API/run-record ownership is missing |
| [AI engineer](INIT-01B-ai-engineer.md) | Structured proposals need distinct structural, authority/context and domain validation |
| [Simulation engineer](INIT-01C-simulation-engineer.md) | Logical time, explicit units/invariants and recorded input order are required for reproducibility |
| [Frontend engineer](INIT-01D-frontend-engineer.md) | Shared fixtures and coherent outcomes must prevent stale or falsely successful UI |
| [QA engineer](INIT-01E-qa-engineer.md) | Independent contract/action-safety checks are missing; empty tracked diffs do not cover untracked setup assets |

Reports are faithful structured records of returned findings. They refer to the
pre-integration snapshot; later documentation edits do not change their provenance.
All agree that reusable assets are engineering instructions and templates, not
application components. Only the original README is tracked at the current commit;
configuration/docs are present as untracked local files.

## Task 3: Findings comparison

### Conflicting recommendations and open alternatives

No direct contradictory recommendation was found. The reports agree on a modular
application, explicit contracts, one state writer, offline AI and independent QA.
The following alternatives must not become accidental commitments:

| Design choice | Reconciliation / recommendation | Remaining question |
| --- | --- | --- |
| Single application versus separate runtime services | Begin with logical modules; separate processes/services only for measured need | Hosting and authoritative state lifetime |
| Complete replay/event-sourcing system versus minimal trace | Record enough ordered inputs, versions and outcomes for the agreed scenario; avoid a general event platform | Durability, retention and crash recovery |
| Structured-output validation versus action legality | AI checks structure; coordinator checks authority/context/order; simulation validates and commits domain changes | Exact rejection vocabulary and atomic boundary |
| Synthetic vector map versus geographic renderer | Recommend synthetic map/list for first slice | Scale, coordinates and real geography requirement |
| Snapshot requests versus streaming updates | Start with coherent snapshots if responsiveness criteria permit; preserve ordering semantics either way | Required update rate and reconnect behaviour |
| Advisory versus automatically applied AI | Keep proposals separate from application; do not assume autonomous authority | User-approved control/confirmation policy |
| TypeScript/Next.js versus another stack | Candidate supported by requested compatibility; no existing implementation constrains it | Final adoption, versions and deployment model |

These are unresolved design choices and tradeoffs, not fabricated disagreements
between specialists. Architecture choices remain proposals.

### Overlapping responsibilities and allocation

- Shared contracts: architect coordinates; producers/consumers own domain meaning;
  QA reviews independently. One writer per schema/example source.
- Action validation: AI owns output structure; application boundary owns caller/run
  context, ordering and idempotency; simulation owns resource/domain legality and
  atomic transitions; QA tests all boundaries independently.
- Topology/coordinates: simulation owns semantic entities, units and connectivity;
  frontend owns rendering and interaction. Shared identifiers connect them.
- Decision evidence: AI supplies proposal summaries, simulation supplies outcomes,
  coordinator correlates/publishes, frontend presents, QA checks correspondence.
- Coordinator/API/run lifecycle/storage interface: the orchestrator explicitly
  assigns design accountability to systems-architect. Proposed DEV-07 is a bounded
  future composition task, not reassignment of all backend domains.
- Manifest/lockfile/common configuration: one integration writer assigned by the
  orchestrator; workers must not concurrently modify them.

### Missing technical components

There is no source code or chosen stack. Required future foundations include an
agreed scenario/MVP, contract and fixture pack, toolchain/test/CI configuration,
simulation kernel and logical clock, coordinator/API and state-lifecycle host,
offline policy and evaluation harness, UI/map/list/read-model adapter, run-record
interface and independent integration tests. Production auth, multi-user isolation,
durability and deployment are requirement questions, not implicitly included MVP work.

### Integration risks

| Risk | Proposed control / owner |
| --- | --- |
| Stale or duplicate commands allocate resources incorrectly | Expected revision, identity and atomic validation/commit; coordinator + simulation, independently tested by QA |
| Async AI affects a reset or stopped run | Run/generation context and late-result rejection; AI + coordinator |
| Schema copies and hand-invented mocks drift | One contract/example source and actual-output checks; architect + all consumers + QA |
| Simulation/replay diverges | Explicit clock, rule version, seed, input order and recorded AI outputs; simulation + QA |
| UI displays impossible mixtures or false success | Coherent revisions, gap recovery and authoritative applied outcomes; frontend + coordinator |
| Unbounded cascades or unrealistic physical claims | Domain/fidelity agreement, processing bound and diagnostics; simulation + QA |
| In-memory state is lost or misrepresented as durable | Explicit runner/storage boundary and documented prototype limits; architect |
| Paid/provider dependency blocks basic evaluation | Offline baseline and separately controlled provider checks; AI + QA |
| Premature all-network or multi-agent MVP | One agreed scenario; proposals remain separate scope; orchestrator + user |
| Configuration is mistaken for live activation | Explicit role-file delegation evidence and stated host/native-discovery limits; orchestrator |

### Opportunities for parallel development

After scope and architecture agreement, contracts/examples and scaffold/tooling
planning can proceed in separate files. Once interfaces and scaffold are available,
simulation kernel, offline AI, fixture-driven frontend and independent QA harness
are independent workstreams. They use the same examples rather than different mocks.
Schedule at most three simultaneous workers on the current host; integrate through
the bounded coordinator task, then request independent end-to-end QA.

## Evaluation of all fifteen improvement proposals

All remain proposed; grouping them does not authorise execution or expand the MVP.

| Source | Improvement | Orchestrator disposition |
| --- | --- | --- |
| Architect 1 | Minimal contract/scenario pack | Recommend M2 / DEV-01, shared with QA 1 |
| Architect 2 | Reproducible and traceable state-changing actions | Recommend minimal safety/replay fields for M3; avoid broad event infrastructure |
| Architect 3 | Provider-independent first scenario | Recommend M3 offline baseline / DEV-04 |
| AI 1 | Offline decision evaluation harness | Recommend DEV-04 with independent DEV-06 verification |
| AI 2 | Transactional action protocol | Recommend DEV-01 design and DEV-07 composition; simulation owns domain atomicity |
| AI 3 | Inspectable decision trail | Recommend correlated proposal/validation/outcome evidence; external observability deferred |
| Simulation 1 | Reproducible scenario harness | Recommend DEV-03 and independent replay checks in DEV-06 |
| Simulation 2 | Explicit resource/command invariants | Recommend DEV-01 domain definitions and DEV-03/06 verification |
| Simulation 3 | Incremental coupling with causal evidence | Recommend one-domain-first scope; additional coupling deferred to separately agreed M4 |
| Frontend 1 | Shared versioned UI fixtures | Recommend DEV-01/05; check against canonical contract in DEV-06 |
| Frontend 2 | Visible command/decision lifecycle | Recommend minimal truthful pending/applied/rejected/failed states in M3 |
| Frontend 3 | Accessible infrastructure list | Recommend alongside map in DEV-05; exact usability criteria agreed in M2 |
| QA 1 | Acceptance-and-contract pack | Consolidate with Architect 1 in DEV-01; QA independently reviews |
| QA 2 | Deterministic action-safety harness | Recommend DEV-06 stale/duplicate/resource/cascade/replay checks |
| QA 3 | Independent integration gates | Recommend scaffold CI and DEV-06/08; paid-provider checks remain separately controlled |

## Task 4: Architecture proposal and memory

Updated `docs/TEAM_STATUS.md`, `docs/BACKLOG.md` and `docs/DECISIONS.md`. Added the
initial proposal to [ARCHITECTURE.md](../ARCHITECTURE.md), and aligned root guidance
and the product brief with the latest authorised planning scope. Config files,
original README and historical setup reports remain unchanged.

The proposed design is a modular TypeScript application with a compatible
Next.js/React UI candidate, authoritative simulation, coordinator, offline policy,
contract examples and run-record boundary. Candidate choices are documented, not
adopted; see the architecture's cited official framework/schema references.

## Milestones and first implementation tasks

1. M2: agree one user journey/emergency/domain, fidelity, autonomy and measurable
   criteria; adopt/refine architecture and contract examples.
2. M3: scaffold chosen tooling, then build simulation, offline AI, fixture-driven
   accessible UI and independent QA in parallel; integrate one complete vertical slice.
3. M4: consider a separately scoped provider or extra infrastructure coupling only
   after offline evidence and any required user approvals.

The detailed dependencies, owners and acceptance evidence for DEV-01 through
DEV-08 are in [BACKLOG.md](../BACKLOG.md). These are recommended future tasks,
not active implementation assignments. No features have been implemented.

## Verification and acceptance boundary

Independent investigation QA parsed all six TOMLs and verified the unchanged README.
The orchestrator verified all 18 initial files were unchanged across investigation.
Final document consistency, local links and preservation are reviewed in INIT-03.

The deliverable is five investigations plus a reviewable proposal and updated
memory. Five simultaneously active native custom specialists were not verified
and cannot be claimed in this session. Product design acceptance and implementation
remain pending user scope agreement and authorisation.

## Final independent review and delivery acceptance

[INIT-03 independent QA](INIT-03-qa-review.md) found no material defects. Two minor
stale-scope phrases were corrected by the orchestrator and independently rechecked.
Six TOMLs, the original README and historical reports/templates remain unchanged;
only the six authorised guidance/memory documents were edited, and seven INIT
reports were added by the orchestrator after the read-only investigation phase.

The orchestrator accepts the investigation reports, findings comparison, initial
proposal and project-memory delivery. This does not adopt the proposed product
design, authorise implementation or accept native discovery/five-way activation.
Those limitations remain visible in the backlog and team status.

The systems architect independently reviewed the integrated proposal and found no
material coherence defect. It accepted planning accountability for coordinator/API/
run-record boundaries while preserving specialist domains. Its final clarifications
are recorded in the proposal/backlog: architect-owned thin API entrypoint files
are excluded from frontend ownership even if a framework places them under the UI
route tree; idempotency retention and replay-versus-retry behaviour across resets/
restarts remain open contract decisions. Signoff concerns proposal coherence only.

Final orchestrator integration checks passed for all 25 files: 19 Markdown documents
have valid heading/fence structure and 15 local links resolve. The final change set
contains six authorised guidance/memory edits and seven new reports. All twelve
other baseline files remain unchanged, including all TOMLs, the original README,
historical setup reports and templates. All five specialist reports retain exactly
three improvement proposals each. No source code or runtime configuration was added.
