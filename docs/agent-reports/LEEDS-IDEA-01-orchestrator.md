# LEEDS-IDEA-01: Map dots for response-agent assignments

Date: 2026-12-09
Agent/role: Chief Engineering Orchestrator
Assigned scope: Implement the user-authorized map assignment markers without implying live agent tracking.
Owned files: src/geospatial/agent-markers.ts, src/components/leeds-map.tsx, src/app/globals.css, tests/leeds-agent-markers.test.ts
Status: Complete for review; screenshot/browser QA remains pending.

## Outcome

The Leeds map derives one current assignment per agent from the latest
AgentReport, resolving its target only through pinned Leeds geometry or a named
synthetic response-sector anchor. It reports the outcome status from
ActionRecord / ActionOutcome. It omits stale-run, future-tick and unresolved
targets. Coordinates describe task targets, not moving response units.

Markers use two-letter role labels and distinct proposed/applied/rejected badges.
Coincident coordinates share a single marker. Marker buttons work by keyboard and
touch; selecting one shows agent, action, status, target provenance and an explicit
no-GPS caveat. The map key explains role abbreviations and status symbols.

## Changes and ownership

- src/geospatial/agent-markers.ts: pure assignment and co-location derivation.
- src/components/leeds-map.tsx: dynamic MapLibre DOM markers and assignment details.
- src/app/globals.css: restrained teal/glass treatment, focus state and reduced motion.
- tests/leeds-agent-markers.test.ts: target, status, co-location, no-fabrication and real-cascade coverage.
- docs/BACKLOG.md, TEAM_STATUS.md, DECISIONS.md, ACHIEVEMENTS.md and CONTINUATION_PROMPT.md: task, rationale, status and handoff.

No shared simulation contract was changed.

## Verification evidence

- npm run typecheck: passed.
- npm test: 96/96 passed. Focused cases cover synthetic zone anchors,
  verified hospital coordinates, source-derived road midpoints, proposal outcomes,
  unmapped/stale targets, co-located agents and a real Leeds cascade.
- Web Interface Guidelines and React best-practice references were reviewed.
  Keyboard controls have accessible names, visible focus, touch-sized targets,
  semantic status text and reduced-motion styling.

## Risks, blockers and required fixes

- Production build passed after stopping the orchestrator-owned server session,
  then the server was restarted. Browser screenshot QA could not be completed:
  the in-app browser reports ERR_CONNECTION_REFUSED for localhost and this shell
  cannot access the server socket.
- Independent configured-agent review could not start because this host reported
  the agent model as unsupported. No model or permission override was attempted.
- Re-run visual QA in a browser/network session that can reach the local server
  before claiming visual acceptance. No deployment or GitHub push was requested.

## Handoff

Review marker placement with an active Leeds cascade at desktop and mobile widths.
Confirm focus order, overlapping-target grouping, status badges, panel placement
and alignment with current agent reports. The earlier L1 flood-overlay comparison
remains a separate pending task.
