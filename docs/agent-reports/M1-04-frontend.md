# M1-04: CITYZERO command centre

Date: 2026-12-06
Agent/role: frontend-engineer
Assigned scope: responsive command centre, real API integration and synthetic city map
Status: implementation complete for independent integration/visual review

## Outcome

Built the command centre using the frozen shared contract. The interface consumes
authoritative snapshots and outcomes rather than maintaining a separate simulation
or inventing mock schemas. The map uses actual district polygons, road paths,
facility positions/status and district flood levels from the response.

## Changes and ownership

- `src/app/page.tsx`: command-centre entrypoint.
- `src/app/globals.css`: dark operations design system, responsive layout, mobile
  touch/viewport support, focus states and reduced motion.
- `src/components/command-centre.tsx`: snapshot loading, controls, metrics,
  infrastructure table/details, agent reports/dependencies and event timeline.
- `src/components/city-map.tsx`: interactive SVG map, infrastructure symbols,
  flood overlay, selection, keyboard activation and view zoom controls.
- This report only. No manifest, layout, API, application, contract, simulation
  or AI implementation was edited by this agent.

## Interfaces and dependencies

Imports `CityState`, `SimulationCommand`, `SimulationApiResponse` and runtime agent
identities from `src/contracts/index.ts`; command inputs are derived from the shared
union. `GET /api/simulation` initializes a ready run, with optional remembered run
identity in session storage. `POST /api/simulation` carries command identity, run
identity and expected revision. Requests use `cache: no-store`.

Controls support start/pause, a single step, flood, coordinate, recovery and reset.
Running mode sends serial step requests after each authoritative response. A ref
guard prevents overlapping mutations; errors stop automatic stepping. An uncertain
network outcome tells the operator to refresh before retrying. Error responses
with a fresh snapshot replace stale client state.

The application owner confirmed automatic coordination after a flood or running
step. The UI exposes manual coordination as well. Flood severity follows the
contract: 1 critical, 2 moderate, 3 minor. Agent status/report text comes from the
snapshot; deterministic offline policies are explicitly labelled.

Root owns viewport metadata, API composition and server lifecycle. The root layout
owner confirmed viewport-fit cover and no zoom restriction. Root/QA own functional
and browser integration verification after all producers are present.

## Verification evidence

- `npm.cmd run typecheck` passed with exit code 0 after all producer modules landed.
- Before producers landed, the same command reported only the expected missing
  simulation/AI imports in `src/application/index.ts`; no frontend errors occurred.
- Code inspection confirms no paid-provider calls, independently duplicated data
  schemas, optimistic city-state mutations or uncontrolled command intervals.
- Keyboard selection is supported for map districts, roads and facilities; the
  infrastructure table supplies an alternative facility-selection workflow.
- Focus indicators, error alerts, concise live announcements, text condition labels,
  capability-gated hover, safe-area padding, minimum mobile input font size,
  reduced-motion support and touch targets are included.
- No browser screenshot, API interaction, accessibility audit or real-phone test
  was completed by this agent before handoff. These remain independent review work.

## Risks and required integration checks

- Verify the real API flood/coordinate/step/recovery/reset lifecycle and rejected
  commands in the browser; source integration and type safety alone do not prove
  functional behaviour.
- Verify desktop/mobile geometry against actual scenario topology. The river and
  decorative buildings are visual landmarks; flood coverage and infrastructure
  condition derive from real state.
- Session storage preserves a tab's run where available; server restart can discard
  process-local runs. A 404 read falls back to a fresh run. Storage is optional.
- Real hardware is still needed for safe areas, browser chrome, touch feel and
  pinch zoom. Device emulation cannot establish those behaviours.
- The map zoom is centre-based. Its infrastructure list and fit control remain
  available; drag/pan was intentionally not added to this first implementation.

## Improvement opportunities

- After measured need, add selected-entity-centred pan/zoom with keyboard support.
- Add visible resource deployment details once the first lifecycle is verified.
- Add a snapshot/event accessibility and contrast audit to the independent QA pass.

## Handoff

Root and independent QA should run the application and inspect desktop/mobile
rendering, actual snapshot updates, serial playback, action outcomes and recovery.
Return any frontend defects to this agent for coordinated corrections. Milestone
acceptance remains with the orchestrator.
