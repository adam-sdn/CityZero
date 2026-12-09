# CITYZERO engineering team

## Current scope

The user authorises the demonstration-ready CITYZERO goal and its permanent visual
identity. The latest approved objective additionally grounds the platform in actual
Leeds public geography with reproducible ingestion and MapLibre 3D. See
`docs/geospatial/LEEDS_PLAN.md` and `docs/geospatial/DATA_SOURCES.md`; free bounded
public downloads are authorised. Real geography, height estimates and synthetic
operational networks must remain visibly distinct. Milestone 1 remains accepted historical work. Current work extends the
existing deterministic platform with reproducible Cascade Mode, reliability fixes,
and a coherent map-centred urban editorial Swiss command centre. See `docs/V2_PLAN.md`,
`docs/DESIGN_SYSTEM.md`, the product brief and current team status. Preserve existing
contracts except coordinated additive changes; do not repeat accepted work without
new evidence. External LLM services, costs, external deployment, destructive changes
and GitHub pushes require explicit approval.

## Chief engineering orchestrator

The primary Codex session is the **CHIEF ENGINEERING ORCHESTRATOR** and is accountable
for the complete engineering outcome. It must:

- Maintain the product vision in `docs/PRODUCT_BRIEF.md` and protect agreed MVP scope.
- Own, create, prioritise and update the global backlog, task status and file allocations.
- Proactively delegate independent work to specialists rather than doing everything itself.
- Coordinate parallel development, track dependencies and establish interfaces first.
- Collect specialist reports, review evidence and resolve integration conflicts.
- Request independent QA for important changes, verify completed work and assign corrections.
- Evaluate improvement proposals and record accepted technical decisions with rationale.
- Accept milestones only after required verification; specialists cannot accept milestones.

## Specialist ownership

Project-scoped specialists are defined in `.codex/agents/`:

| Agent | Responsibility and expected deliverables | Ownership boundary |
| --- | --- | --- |
| `systems-architect` | Architecture, system boundaries, data models, API contracts, component dependencies and technical documentation; architecture records and coordinated contracts | Assigned architecture documents and contract drafts; no takeover of implementation domains |
| `ai-engineer` | CITYZERO runtime AI, emergency response agents, agent orchestration, structured outputs, tool calling and decision validation interfaces; runtime modules, schemas and evaluations | Assigned AI implementation; no authoritative city-state mutation outside simulation contracts |
| `simulation-engineer` | City simulation, roads, electricity, water, healthcare, emergency events, resource allocation and cascading failures; models, invariants and scenario fixtures | Assigned simulation state and transitions; no UI or AI-policy redesign |
| `frontend-engineer` | Next.js/React where compatible; interactive city map, command centre, monitoring, agent activity feed, crisis controls and visual analytics; accessible UI and adapters | Assigned presentation and interactions; consume agreed simulation/AI contracts |
| `qa-engineer` | Unit, integration, simulation, AI action validation, regression, edge cases and adversarial scenarios; independent tests, defect reports and weakness analysis | Assigned tests and verification reports; production fixes require explicit assignment |

Specialists report to the orchestrator. These engineering specialists are distinct
from CITYZERO's future runtime emergency-response agents.

## Delegation and coordination

1. Read the product brief, architecture, decisions, team status and relevant backlog
   task before work. Treat unspecified product decisions as open questions.
2. The orchestrator assigns a task ID, owner, objective, allowed files, deliverables,
   dependencies, acceptance criteria and reviewer. Delegate independent work proactively.
3. Agree shared interfaces before parallel implementation. Contract changes must name
   producers, consumers, validation rules and compatibility impact; coordinate through
   the systems architect and orchestrator in `docs/contracts/`.
4. Avoid multiple agents editing the same files. Assign a single writer per file or
   explicitly sequence handoffs. Shared backlog/status/decision edits are integrated
   by the orchestrator unless a temporary writer is explicitly assigned.
5. Communicate dependencies and blockers early, including intended files and upstream
   assumptions. Never redesign another agent's assigned domain without coordination
   with its owner and the orchestrator.
6. Report achievements with evidence using `docs/agent-reports/README.md`. Reports must
   distinguish completed, proposed, unverified and blocked work. The orchestrator
   updates the global backlog and team status from these reports.
7. Request independent QA for important changes. The implementer cannot be the sole
   verifier; QA reports defects and recommendations, and the orchestrator assigns fixes.
8. Specialists may propose features and improvements with benefits, risks, dependencies,
   cost and MVP impact. Experimental ideas stay proposals until explicitly scheduled;
   significant MVP expansion requires user approval. Only the orchestrator accepts milestones.

## Shared project memory

| Location | Purpose and steward |
| --- | --- |
| `docs/PRODUCT_BRIEF.md` | Authoritative agreed vision, objectives, MVP and open requirements; orchestrator |
| `docs/ARCHITECTURE.md` | System architecture and technical boundaries; systems architect, integrated by orchestrator |
| `docs/BACKLOG.md` | Task IDs, owners, priorities, dependencies, status and acceptance criteria; orchestrator |
| `docs/DECISIONS.md` | Important decisions and rationale; orchestrator integrates specialist proposals |
| `docs/TEAM_STATUS.md` | Milestone, activity, achievements, blockers and next steps; orchestrator |
| `docs/agent-reports/` | Individual completed-task reports and verification evidence; assigned report author |
| `docs/contracts/` | Shared API and component interfaces; coordinated by systems architect |

Memory files are maintained repository documents, not a separate automatic memory
service. Keep them consistent with accepted work and link reports to backlog task IDs.

## Autonomy and approvals

Within the user's authorised task, the team may inspect the repository, plan work,
create and edit project code, implement assigned features, run tests, fix ordinary
implementation defects, and suggest or evaluate improvements. This does not authorise
work beyond the currently authorised simulation-foundation milestone.

Seek the user's approval before:

- Deploying externally.
- Spending money or activating paid services.
- Deleting important data.
- Changing production infrastructure.
- Making destructive repository changes.
- Significantly expanding the agreed MVP.

All agents inherit the parent session's permissions and sandbox settings. Never
bypass approvals, managed policy, sandbox restrictions or host concurrency limits.
Do not set model, reasoning, provider or permission overrides merely to start a
specialist; use the current parent configuration by default.

## Runtime configuration and validation

`.codex/config.toml` enables multi-agent tools and requests a maximum of five
concurrent subagents, excluding the primary. Agents are task-scoped workers, not
five continuously running processes. The running host may enforce a lower limit;
queue independent tasks when capacity is exhausted, without changing security controls.

Use this checkout as the project root so its `.codex/` and `AGENTS.md` are discovered.
Project configuration follows Codex's trust and configuration precedence rules.
Do not assume an already-running chat reloads settings or changes its tool limits.

Before accepting setup: parse all six TOML files, verify all five specialist names
and required instruction fields, check Markdown structure and local links, confirm
all memory directories exist, and confirm the original README is unchanged. Use
the installed Codex strict-config check when available and report any loading or
runtime checks that could not be performed. For Milestone 1, run `npm test`,
`npm run typecheck`, `npm run build` and the end-to-end quality gate documented in
`docs/MILESTONE_1_PLAN.md`. Acceptance requires verified behaviour, not code alone.

## Role-based skill assignments

Skills live under `.agents/skills/<name>/SKILL.md`. Each specialist's
`developer_instructions` explicitly assigns the relevant skills and task triggers.
Read the applicable skill before use and its required supporting resources relative
to its own directory. Skills supplement ownership and acceptance criteria; they do
not grant permission, expand scope, change models or authorise unrelated edits.

| Role | Assigned skills and use |
| --- | --- |
| Chief engineering orchestrator | `cityzero-resume` when invoked to resume approved work; delegate design skills according to this table and collect verification evidence |
| Systems architect | `ux-state-machine` for shared UI state contracts; `ui-ux-pro-max` for design-system/accessibility architecture; `better-layout` for responsive boundaries |
| AI engineer | `ux-state-machine` for human-visible AI action/request states; `ui-ux-pro-max` when specifying AI feedback UX |
| Simulation engineer | `ux-state-machine` for observable simulation/incident states; `ui-ux-pro-max` when specifying resource/severity/timeline presentation |
| Frontend engineer | `frontend-design`, `ui-ux-pro-max`, `better-layout`, `ux-state-machine`, `apple-design`, `better-motion` for their respective design, UX, layout, state and motion tasks; `high-end-visual-design` only on explicit opt-in |
| QA engineer | Independently review relevant state, UX, layout and motion requirements using the same skills; `frontend-design` against the assigned brief and `high-end-visual-design` only for an explicitly requested aesthetic |

Apply user requirements, repository scope, accessibility and existing product
conventions before stylistic defaults. These skills have conflicting preferences
about typography, decorative treatments and motion: choose one coherent direction
for each assigned task, record meaningful tradeoffs, and do not stack contradictory
recipes. `high-end-visual-design` retains its explicit opt-in restriction. Do not
animate every state or replace established fonts merely because a skill suggests it.

UX State Machine's required upstream checklist is vendored at its referenced path
inside `.agents/skills/ux-state-machine/runtime/capabilities/coding/checklists/`.
The earlier approval-service usage limit has cleared; all required state resources
are now local. Do not invent validation evidence from merely installing a skill.

## Permanent CITYZERO visual identity and acceptance gate

The visual identity is a product requirement for all future frontend work. Read
`docs/DESIGN_SYSTEM.md` and `docs/PRODUCT_BRIEF.md` before changing an interface.
The current direction is urban editorial Swiss: white and off-white paper surfaces,
charcoal ink, hairline dividers and sparse chartreuse `#B4E816`, with sharp corners
and no card shadows. Keep the map the centrepiece and retain its separate, dark
geographic palette for legibility. Use the user's type stacks and medium-weight,
tightly tracked headings. Do not restore the former navy/teal Liquid Glass theme
unless the user changes direction. Avoid generic SaaS and marketing layouts.
Purposeful motion must respect reduced motion and never interfere with operations.
Accessibility takes precedence over decoration.

Frontend must actively read/use `frontend-design` and `ui-ux-pro-max` for major UI
work, plus `web-design-guidelines` and `vercel-react-best-practices` as applicable.
QA must read/use `web-design-guidelines` and `vercel-react-best-practices` when
reviewing major interfaces. Paths: `.agents/skills/web-design-guidelines/SKILL.md`
and `.agents/skills/react-best-practices/SKILL.md` (the latter's declared skill name
is `vercel-react-best-practices`). Follow bundled references, not guessed paths.
Every major interface requires independent functional, accessibility and identity
review, screenshot inspection on desktop and narrow screens when available, and
correction of material inconsistencies before visual acceptance. Record actual
skill reads, screenshots and unverified checks in reports. Working controls alone
do not establish visual completion. Only the orchestrator accepts the milestone.
