# INIT-01D: Frontend engineer investigation

Date: 2026-12-06
Role: `frontend_engineer` following configured `frontend-engineer`
Status: read-only investigation complete for orchestrator review
Changes by worker: none

Recorded by the orchestrator from the returned specialist report. Evidence refers
to the repository snapshot before INIT-02 memory updates.

## Availability, objective and evidence

The worker read and followed `.codex/agents/frontend-engineer.toml`. This verifies
role-scoped delegation, not automatic native discovery of the saved agent name.

Inspected root instructions, product brief, architecture, backlog, decisions,
contract conventions and inventory. Files are configuration and Markdown only;
no frontend source, manifest, library, assets, map renderer or test harness exists.

The intended UI is a command centre for infrastructure, emergency-response agents
and agreed crisis controls, potentially including a map, monitoring, activity feed
and analytics. Audience, first scenario, coordinate system, city scale, update rate,
control authority, device targets and usability/performance criteria need agreement.
Requested Next.js/React compatibility is not a selected stack.

## Responsibilities and reusable components

Own presentation, navigation, selection/filter state, interactions, accessibility,
responsive behaviour and adapters. Deliver assigned map, monitoring, feed, controls
and analytics with truthful loading/empty/rejected/stale/failure states.

Canonical city state, resource rules, simulation timing and action validity remain
outside the UI. Do not duplicate AI orchestration or authoritative validation.

Reusable assets are role and ownership rules, shared memory and report/contract
templates. There are no runtime UI components to reuse.

## Dependencies

| Owner | Required collaboration |
| --- | --- |
| Systems architect | Snapshot/event/command contracts, IDs, versioning, errors and transport |
| Simulation engineer | Topology/coordinates, units, clock, lifecycle, revisions and outcomes |
| AI engineer | Proposal/validation/application status, explanations and correlation |
| QA engineer | Shared fixtures, accessibility, stale/failure/ordering/interaction cases |
| Orchestrator | First journey, MVP, file allocation and acceptance criteria |

## Proposed frontend boundary

Use presentation components over a transport adapter and view-state layer. Keep
authoritative infrastructure/resources/time/outcomes separate from viewport,
selection, filters and expanded panels.

Next.js/React is a candidate. A small synthetic city could use a simple vector
renderer, chosen against scale and an interaction/performance budget. Real map
services or geographic datasets are unnecessary unless required by the MVP.

Display simulation-supplied time. Browser animation may interpolate presentation
but cannot advance canonical time. Commands need visible pending, applied, rejected
and failed results; sending a command must not imply a state change. Revision and
sequence semantics must prevent contradictory views after duplicates/reconnection.

Use coordinated entity IDs across map, details and activity. Colour alone must not
communicate critical conditions.

## Missing components and integration risks

- No accepted snapshot, event, command or coordinate model.
- No designated application coordinator/API owner or transport.
- Premature streaming infrastructure before real-time requirements exist.
- Mixed revisions or unordered events showing impossible resource combinations.
- Optimistic UI displaying rejected actions as success.
- Rapid updates overwhelming rendering or screen-reader announcements.
- Map-only workflows excluding keyboard and assistive-technology users.
- Independently invented fixtures concealing integration errors.
- Old setup-only memory requiring an update for the authorised proposal milestone.

## Three improvement proposals

1. **Shared, versioned frontend fixtures.** Cover normal, empty, stale, disconnected,
   rejected-action and cascade states with agreed IDs and units. Benefit: independent
   UI development and early contract mismatch detection. Cost/scope: small-to-medium
   with architecture, simulation and QA; proposed.
2. **Visible command/decision lifecycle.** Correlate requests, proposals, validation
   and outcomes with affected infrastructure and revision. Benefit: trust and
   debugging without assumed success. Cost/scope: medium cross-domain work; proposed,
   with first-MVP breadth still to agree.
3. **Accessible infrastructure list alongside the map.** Provide keyboard selection,
   text statuses, non-colour indicators and restrained announcements. Benefit:
   accessibility and a low-performance fallback. Cost/scope: small-to-medium
   presentation work; proposed.

## Recommended first tasks

After authorisation: agree one operator journey, synthetic scale and measurable UI
criteria; agree representative contracts/fixtures; build the shell, map/list selection
and statuses against fixtures; integrate authoritative outcomes and request independent QA.
