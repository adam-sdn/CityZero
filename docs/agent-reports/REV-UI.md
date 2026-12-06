# REV-UI: Command-centre engineering review

Date: 2026-12-06
Role: frontend-engineer
Scope: existing command centre, request lifecycle, accessibility and state semantics
Status: review complete; authorised REV-FIX-05 implemented, independent browser verification pending

## Independence and evidence

This reviewer authored the UI. This is an engineering self-review, not its sole
independent verifier or an acceptance verdict. Root/QA must independently confirm
important corrections. Initially read-only, the assignment was explicitly extended
by the orchestrator to permit the bounded REV-FIX-05 source correction below.

Inspected `src/components/command-centre.tsx`, `city-map.tsx`, page/layout/globals,
the API/application and shared contracts, `tests/browser.spec.ts`, M1 reports and
the two `docs/screenshots/milestone-1-*.png` images. Screenshots are earlier evidence,
including keyboard focus states, not a fresh browser test by this reviewer.

Existing safeguards are sound: server snapshots drive city values; commands carry
identity/run/revision; one client mutation runs at a time; severity 1 is critical;
map facilities use status independently of physical health; text/list alternatives,
keyboard activation, reduced motion and synthetic/offline disclosures are present.
The existing browser suite covers the happy path, JSON 503/refresh, origin rejection
and 390px keyboard use. It did not cover hanging requests or uncertain-result dismissal.

## Review changes and recommendations

| Before | After | Why |
| --- | --- | --- |
| Unbounded fetches; clearing error text could restart playback | Twelve-second request deadline and separate reconciliation gate | Recover controls without guessing whether a command committed |
| Expired GET silently creates another run | Explicit expired-session message and new-run acknowledgement | Make lost local history and changed run identity visible |
| Low-contrast small metadata; crisis controls deep in mobile flow | Readable labels and a reachable mobile control grouping | Preserve operational access and reduce navigation effort |
| Only latest activity and eight events shown | Optional detail using existing outcome/record IDs | Explain rejections and resource allocation without inventing outcomes |

## UI-P01: Bounded requests and explicit reconciliation

**Classification: high reliability defect. Status: implemented as REV-FIX-05; independent browser verification pending.**

**Problem:** Previously `send`/`refresh` held `busyRef` until an unbounded fetch/body
read settled. A hung request disabled Pause and other controls indefinitely. After
an uncertain POST failure, Dismiss cleared the same `error` value that suppressed
automatic steps, allowing playback before the prescribed refresh.

**Solution:** One request helper bounds fetch and JSON reading at 12 seconds and
aborts active requests on unmount. Unknown POST outcomes set a separate state/ref
gate checked by dispatch and playback. Dismiss does not clear it; a persistent
Refresh remains after timeout. Mutations stay blocked except Reset. A fresh
authoritative snapshot clears the gate. No mutating request is silently retried.

**Benefit:** Finite client waiting and truthful recovery without duplicate-command
guessing. **Complexity:** low-to-medium. **Dependencies:** frontend owner and QA's
independently authored timeout/body-read/dismiss/refresh regressions; existing API
snapshot/idempotency semantics. **Risks:** client abort is not server rollback;
late work may still commit. Reconciliation must read authoritative state, and a
timeout must never be presented as proof that nothing happened.

## UI-P02: Explain local-run expiration

**Classification: medium lifecycle usability defect. Status: proposed/deferred.**

**Problem:** Initialisation and refresh replace a missing remembered run after 404
with a fresh GET, then say only “City state refreshed.” The API explicitly reports
`RUN_NOT_FOUND`; process-local storage and idle eviction can explain expiration.
The new run can appear to have silently erased incidents/history.

**Solution:** Show a concise expiration/new-run notice and identify that a fresh
city was created; coordinate explicit creation semantics with REV-ARCH's lifecycle
proposal rather than independently changing the endpoint.

**Benefit:** Understandable reset/expiry boundaries. **Complexity:** low for notice,
medium with API migration. **Dependencies:** application/API, frontend and lifecycle
QA. **Risks:** breaking reload recovery or conflating a timeout with confirmed
expiration. Preserve current 404 recovery until a coordinated replacement is agreed.

## UI-P03: Improve compact-screen legibility and control access

**Classification: medium accessibility/usability improvement, including a measured contrast defect. Status: proposed.**

**Problem:** CSS unselected but enabled map-toggle text `#657d8a` on `#0e151a` measures 4.25:1,
below the [normal-text 4.5:1 criterion](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html);
coordinate metadata measures 3.86:1. Ratios were calculated from source colours,
not a full accessibility audit. Several
labels are 8–9px. The narrow screenshot places crisis controls after the map,
facility table and timeline. Selection details also appear below the facility table.

**Solution:** Raise text contrast, retain useful density with larger operational
labels, and group existing mobile crisis controls/selected-entity details nearer
their trigger. Preserve keyboard order and map/list access.

**Benefit:** Easier reading and less scrolling. **Complexity:** low-to-medium.
**Dependencies:** frontend and independent contrast, keyboard/zoom and real-phone
checks. **Risks:** visual clutter, sticky controls obscuring content, or CSS ordering
creating a different keyboard sequence. Do not infer physical-device quality from emulation.

## UI-P04: Explain existing action outcomes

**Classification: medium optional interaction improvement. Status: proposed/deferred.**

**Problem:** The UI displays latest activity/report summaries and only eight recent
events, despite contracts exposing outcome codes, action/resource IDs, reasons and
expected impacts. Older rejection/conflict evidence is difficult to inspect.

**Solution:** Add a bounded detail view linked to existing outcomes and selected
entities. Label applied versus proposed effects explicitly; no new simulation or
analytics service is needed.

**Benefit:** Traceable decisions and resource use. **Complexity:** medium.
**Dependencies:** AI/simulation semantics, frontend and QA correlation fixtures.
**Risks:** overwhelming operators or implying expected impact already occurred.
Facility health is physical condition, not service availability; current separate
metrics must retain that distinction. Likewise, district incidents are not necessarily
distinct initiating flood waves.

## Fix evidence and handoff

Only `src/components/command-centre.tsx` and this report were changed during the
authorised correction. `npm.cmd run typecheck` passed. Source is frozen for root's
production build/restart. QA owns new browser regressions; this reviewer did not
author or weaken them. No independent browser pass, production-readiness claim,
feature expansion, provider activation or deployment is asserted here.

No critical defect was confirmed. REV-FIX-05 resolves the reported high code paths
subject to independent verification. Other recommendations remain proposals.
