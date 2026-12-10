# CityZero decision log

Owner: Chief Engineering Orchestrator. Updated: 2026-12-06.

Historical setup decisions and accepted investigation-process decisions are recorded here. Product architecture options are listed separately as proposals; they require adoption for an agreed MVP and must not be inferred from role descriptions or planning activity.

| ID | Date | Decision | Reason and consequence |
| --- | --- | --- | --- |
| SETUP-D01 | 2026-12-06 | Limit the current milestone to engineering environment setup | No product implementation is authorised. Exact MVP, stack, contracts and acceptance criteria remain open. |
| SETUP-D02 | 2026-12-06 | Use a Chief Engineering Orchestrator and five specialist roles | Orchestrator owns the global backlog, delegation, dependencies, integration, QA requests and milestone acceptance. Specialists have explicit domain and file ownership. |
| SETUP-D03 | 2026-12-06 | Agree interfaces before dependent parallel implementation | Record contracts in `docs/contracts/`; coordinate changes across owners and avoid overlapping file edits. No contracts have yet been approved. |
| SETUP-D04 | 2026-12-06 | Require evidence and independent QA for important changes | Specialist reports support review. Only the orchestrator accepts milestones and assigns required fixes. |
| SETUP-D05 | 2026-12-06 | Inherit parent model, permissions and sandbox; respect actual host concurrency | Project requests five concurrent subagents, excluding the primary, with no model or permission overrides. The setup chat exposed four total slots on this date; this observation is session-specific. Queue or reuse roles within actual capacity. No configuration bypass is permitted. |
| SETUP-D06 | 2026-12-06 | Keep shared memory and operating rules in the repository | Product brief, architecture, backlog, decisions and team status provide continuity; task reports and agreed contracts provide traceable evidence. |
| SETUP-D07 | 2026-12-06 | Keep autonomy inside authorised scope and explicit approval boundaries | Ordinary inspection, planning, assigned code changes, tests, fixes and improvement evaluation may proceed within scope. External deployment, spending/paid services, important-data deletion, production infrastructure changes, destructive repository changes and significant MVP expansion require user approval. |
| SETUP-D08 | 2026-12-06 | Use current standalone Codex custom-agent TOMLs | Each `.codex/agents/*.toml` defines `name`, `description` and `developer_instructions`. Project configuration sets `features.multi_agent = true`, `agents.enabled = true` and `agents.max_concurrent_threads_per_session = 5`; legacy role registries and hardcoded models are unnecessary. |
| SETUP-D09 | 2026-12-06 | Accept the engineering setup milestone after independent QA | Six TOMLs parsed, required fields and directories checked, strict CLI startup configuration validation passed, original README preserved and independent static QA found no material defect. This accepts repository setup only; it does not claim live five-role activation or authorise product features. |

Configuration references: [Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) and [configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference), checked on 2026-12-06. Validation evidence and runtime limitations are recorded in `agent-reports/SETUP-06-setup-report.md`.

## Accepted initialisation process decisions

| ID | Date | Decision | Rationale and evidence |
| --- | --- | --- | --- |
| INIT-D01 | 2026-12-06 | Treat the latest user instruction as authorisation for investigation, proposal and memory updates only | Supersedes old setup-only scope for planning, while retaining the explicit prohibition on application implementation. Root instructions/product memory updated consistently. |
| INIT-D02 | 2026-12-06 | Preserve configured hyphen names and map underscore worker task labels | All five role files exist. Workers explicitly read their assigned TOML. The available delegation tool has no custom-role selector; success demonstrates role-scoped delegation, not native automatic discovery. |
| INIT-D03 | 2026-12-06 | Respect the live four-total-agent host limit and schedule at most three workers | Five reports collected through a rolling schedule, beginning with three parallel investigations. Five simultaneous specialists are not achievable here; configuration and security controls were not changed. |
| INIT-D04 | 2026-12-06 | Keep investigations strictly read-only; orchestrator records reports afterward | All 18 initial files matched their SHA-256 baseline after the five investigations and before report/memory writes. Specialists returned findings without creating files. |
| INIT-D05 | 2026-12-06 | Assign coordinator/API/run-record boundary planning accountability to systems-architect, with orchestrator integration control | All relevant reports exposed missing implementation ownership. A narrow future DEV-07 assignment is proposed; simulation keeps state transitions, AI keeps policy and frontend keeps presentation. No code work is authorised. |
| INIT-D06 | 2026-12-06 | Separate investigation delivery from runtime activation and product-design acceptance | All five role investigations completed. Native discovery/five-way concurrency remain unverified; architecture/MVP choices below remain proposed. Milestone acceptance must state these limits. |
| INIT-D07 | 2026-12-06 | Accept the five-report investigation and architecture-proposal delivery after independent QA | INIT-03 found no material defects; two minor wording fixes were independently rechecked. Acceptance covers reports, comparison and memory/proposal delivery only. Native discovery, five simultaneous specialists, architecture adoption and product implementation are excluded. |

## Product architecture proposals awaiting adoption

These are recommendations from INIT-02, not accepted technical commitments. No
package, service, schema, provider or application module has been created.

| ID | Candidate decision | Rationale / alternative or unresolved issue | State |
| --- | --- | --- | --- |
| ARCH-P01 | One modular application with TypeScript and a Next.js/React UI candidate | Shared types and clear boundaries; avoid service/workspace overhead initially. Framework/runtime and deployment mode await scope agreement. | Proposed |
| ARCH-P02 | One canonical contract/example source for runtime validators, types and fixtures | Prevent mock/schema drift. JSON Schema is one candidate; exact toolchain/provider compatibility unresolved. | Proposed |
| ARCH-P03 | One authoritative simulation writer per run with atomic validation/commit and idempotent outcomes | Prevent stale/duplicate allocation and validation races. In-memory atomicity is not production durability. | Proposed |
| ARCH-P04 | Explicit logical time, seed, rule/scenario version and ordered recorded external/AI inputs | Reproduce outcomes without regenerating model output; a seed alone is insufficient. Exact replay retention policy open. | Proposed |
| ARCH-P05 | Start with one synthetic domain/emergency and offline AI adapter | Test the full action boundary without provider cost/nondeterminism. Exact scenario and advisory/automatic authority await user agreement. | Proposed |
| ARCH-P06 | Synthetic map plus accessible list; commands and coherent snapshots first | Truthful outcomes and low initial transport complexity. Geographic data/streaming follow actual requirements. | Proposed |
| ARCH-P07 | Explicit session runner and run-record adapter boundary | Avoid hidden ephemeral state. Local in-memory versus durable hosting depends on lifecycle, persistence and user requirements. | Proposed |

See `ARCHITECTURE.md` for the proposal and
`agent-reports/INIT-02-orchestrator-review.md` for conflicts, ownership and all fifteen
improvement dispositions. Additional domains, real providers and production hosting
remain future scope; existing approval requirements apply.

## Open decisions

- Product users, exact MVP, success measures and acceptance criteria.
- Application stack, runtime and dependencies, including how to satisfy Next.js/React compatibility.
- Simulation rules and models, AI autonomy and decision validation, and command-centre interactions.
- Data models, API/tool/event contracts, persistence and deployment design.

The prior investigation was planning-only. The latest user authorisation supersedes that restriction for the Milestone 1 foundation below.

## Accepted Milestone 1 decisions

| ID | Date | Decision | Rationale / scope |
| --- | --- | --- | --- |
| M1-D01 | 2026-12-06 | Implement full authorised infrastructure/flood/agent/command-centre foundation | User explicitly authorised development and the nine-step gate; supersedes earlier one-domain planning proposal |
| M1-D02 | 2026-12-06 | Adopt Next.js/React/TypeScript with canonical dependency-free contracts | Fits the agreed modular architecture; one schema vocabulary across simulation, AI, API and UI |
| M1-D03 | 2026-12-06 | Use five deterministic local runtime policies with an injectable decision interface | Reproducible working coordination without paid services; failed/invalid/timeout requests can be tested; no external LLM claimed |
| M1-D04 | 2026-12-06 | Host runs in one local Node process with serial per-run command queues and request idempotency | Explicit authoritative state ownership; server restart loses runs; production durability and multi-instance hosting remain future work |
| M1-D05 | 2026-12-06 | Use logical ticks, seeded topology and ordered action validation | Reproducible flood propagation, resource/cascade behaviour and recovery; synthetic operational fidelity only |
| M1-D06 | 2026-12-06 | Auto-observe/coordinate after successful running flood and step commands; manual coordinate also available | Demonstrates the complete inspect/propose/validate/execute/display loop without invisible client simulation rules |
| M1-D07 | 2026-12-06 | Root owns application/API integration; specialists own assigned domains; independent QA gates acceptance | Supersedes the earlier proposed DEV-07 architect implementation allocation; no overlapping file writes |

Tasks, acceptance criteria and evidence are in `MILESTONE_1_PLAN.md` and the M1 task
reports. No external deployment, paid service or destructive repository action is authorised.

## Milestone 1 verification and acceptance

- M1-D08: preserve cloned response/cache isolation, protect pending runs from idle
  eviction, display committed activity after proposals and allow repaired facilities
  to finish recovery. Each integration defect has passing regression evidence.
- M1-D09: the orchestrator accepts local foundation delivery after 46 automated
  tests, three browser scenarios and production build/typecheck pass. Independent
  QA assertions were preserved; final reviewer turns stopped at account usage limits,
  so acceptance uses executed evidence rather than a fabricated final signoff.
- M1-D10: retain local deterministic policies and process-memory runs. External AI,
  persistence, real-world physical fidelity and deployment remain future scope.

See `MILESTONE_1_REPORT.md` for complete results, limitations and improvement triage.

## Accepted engineering-review decisions

| ID | Decision | Rationale / evidence |
| --- | --- | --- |
| REV-D01 | Prioritise current-foundation reliability and defer optional breadth | Seventeen proposals: three high, thirteen medium, one experimental; no critical defect confirmed |
| REV-D02 | Keep untrusted requests separate from trusted local reservations | Invalid target/capability must not suppress valid peers; QA verifies actual engine allocations |
| REV-D03 | Track flood waves and mixed-producer event IDs deterministically | Same-wave protection must not imply lifetime immunity; failure entries must not reset event sequence |
| REV-D04 | Retain retry metadata and isolate admitted intent | Historical snapshots are redundant; caller mutation cannot alter queued commands |
| REV-D05 | Reconcile unknown transport outcomes before mutation resumes | Client timeout is not rollback; error dismissal is not state confirmation |
| REV-D06 | Accept all five approved corrections after independent QA | REV-QA: Node62/62 and typecheck; root executed QA browser suite6/6 against successful production build |
| REV-D07 | Preserve history and explicit limits | Current evidence appended; no production, calibrated-model, full-accessibility or external-LLM claim |

ENGINEERING_REVIEW.md records tradeoffs, risks and all proposal dispositions.
Existing user approval boundaries remain unchanged.

## Milestone 2 decisions (2026-12-10)

| ID | Decision | Rationale / consequence |
| --- | --- | --- |
| M2-D01 | Expand to a Leeds digital twin on the user's explicit approval | The user asked for a Leeds planning simulation with a 3D city, event-driven heat maps, routing agents and other showcase features ("add all these features") |
| M2-D02 | Keep a deterministic, stateless engine; every request sends the full scenario | Reproducible numbers, no server state to corrupt, simple to test and demo; no persistence |
| M2-D03 | Agents use an OpenAI-compatible Chat Completions tool loop, defaulting to GitHub Models' free tier | The user chose OpenAI-family agents with no paid spend; OpenAI can be swapped in by environment variables |
| M2-D04 | Agents act only through eight validated tools; replies without a model are built from engine results | Prevents invented figures and unvalidated state; the offline rule-based agents keep the demo working without a key |
| M2-D05 | deck.gl for the 3D map without a basemap service | No tokens or paid tiles; the city is drawn from OpenStreetMap data or the built-in model |
| M2-D06 | OpenStreetMap data from a Geofabrik extract converted offline; schematic model with procedural buildings and approximate landmarks as fallback | Overpass refused this environment; the fallback keeps the product usable and is labelled "Leeds street model" in the UI |
| M2-D07 | The Milestone 1 command centre moves to `/operations`; the Leeds twin becomes `/` | Keeps all Milestone 1 behaviour and tests while making the twin the product's front door |
| M2-D08 | The dashboard probes the model and shows "built-in rules" when it is unreachable | Honest status. In this environment, GitHub Models requests return a placeholder from the network layer |

