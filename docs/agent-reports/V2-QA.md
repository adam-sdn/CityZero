# V2-QA: Independent demonstration and visual review

Date: 2026-12-06. Role: QA engineer. Acceptance authority: orchestrator.
Status: Independent Node and final browser gates passed; one medium visual-spacing finding reported for disposition.
Owned files: tests/v2-foundation.test.ts, tests/v2-visual.spec.ts and this report.
No production files edited.

## Skill use and review basis

Read configured QA role, root AGENTS.md, V2_PLAN, product brief and DESIGN_SYSTEM.
Actively read web-design-guidelines/SKILL.md and bundled references/command.md,
vercel-react-best-practices at react-best-practices/SKILL.md, and detailed rules
async-parallel, rerender-functional-setstate and client-localstorage-schema.
Read frontend-design for brief-specific identity review, UI UX Pro Max for
accessibility priority/contrast/query rules, and UX State Machine with its state
template, canonical state list and now-vendored coding edge-case checklist.
User palette, established product behaviour and accessibility override conflicting
stylistic defaults. No network rules substituted for bundled Web guidelines.

## Independent executed evidence

Seven new Node tests pass in tests/v2-foundation.test.ts:

- Exact JSON type rejects substring/lookalike media types without state mutation;
  case-insensitive application/json and optional charset are accepted.
- Streaming UTF-8 overflow is bounded by bytes rather than JavaScript character
  count; reader cancellation occurs before draining unbounded chunks or parsing.
- Stream failure and malformed UTF-8 yield structured 400 BODY_READ_FAILED.
- A valid command delivered one byte per chunk is accepted once.
- A simultaneous two-source cascade preserves road, power, dependent water and
  hospital failures, immutable observations, all five agent reports, exclusive
  local resource reservations and deterministic complete replay.
- Running cascade triggers coordination; duplicate/stale safety, convergent
  recovery, released resources and fresh clean reset are independently checked.
- Injected decision failure leaves the crisis committed with zero unvalidated
  actions; retry coordinates safely and causal event IDs remain unique.

Full npm test passed77/77 before the seventh QA test was added; isolated final QA
suite passed7/7. Root executed the final full suite78/78 and successful typecheck
and production build; root owns those final command artifacts. Final browser9/9
was independently executed by QA. No critical/high Node defect found.

## Browser and visual evidence

Full production browser suite passed9/9 in46.5s after final UI02 rebuild, including
all6 existing regression scenarios and3 independent V2 scenarios. The earlier
responsive build also passed9/9 in44.7s before UI02. Root owns production build
and host server; QA ran npm run test:e2e with approved host execution. Initial
sandbox-bound server attempts were nonresponsive and produced no assertion
results; root corrected host binding and verified HTTP200. No unrelated service
was killed.

Final independent checks cover exact five identity tokens; primary text contrast;
alpha-composited text contrast>=4.5 for footer, event source, agent role, panel
note, field label, asset button and primary control; desktop map width>1.7 times
side-column width and height>=500px; authoritative cascade facilities/resources,
all5 agent reports and reset; reason/expectedImpact plus matching canonical
outcome message/status; explicit expected-versus-measured disclaimer; compact DOM
and visual ordering map→crisis/agents→infrastructure/timeline; no document overflow
at960/720/390/320px; keyboard district inspection and reduced-motion styles.

720px viewport checks approximate reflow of a1440px screen at200% scaling; actual
browser zoom was not exercised. Colour tests use CSS alpha composition, not an
exhaustive image/pixel contrast audit of every rendered element or gradient.

Explicitly opened and visually inspected final screenshots using view_image:

- test-results/v2-visual-V2-independent-p-22691-s-and-desktop-map-hierarchy/v2-desktop-healthy.png
- test-results/v2-visual-V2-independent-c-5f1ed-ain-state-and-reset-cleanly/v2-desktop-cascade.png
- test-results/v2-visual-V2-independent-c-5b591-spection-and-reduced-motion/v2-reflow-320.png
- test-results/v2-visual-V2-independent-c-5b591-spection-and-reduced-motion/v2-reflow-720.png

The same reflow directory also holds390px and960px screenshots. Desktop map
hierarchy, navy/teal identity, restrained materials, disruption hatch/road labels,
readable operation panels and mobile control access are coherent. Small-map text
has keyboard/table alternatives. Initial scrolled full-page captures painted
fixed/sticky elements at misleading document offsets; final captures explicitly
scroll to top, correcting capture artifacts without production changes.

One medium layout finding is assigned by the orchestrator for correction in the
next frontend handoff: expanded agent
report increases the two-row-spanning side column, and automatic desktop grid row
sizing adds about400px blank space between map and infrastructure details.
At720px, grid stretch also stretches Response agents to the crisis panel height.
Suggested bounded fix: explicit desktop first-row sizing and compact side-grid
align-items:start. Root also assigned a transparent background for the native gray
rail help button. No critical/high functional or visual defect confirmed. These
medium visual corrections are not yet verified and must be retested after change.

Preserved screenshots (orchestrator-authorised copy outside initial QA file list):
`docs/screenshots/v2-desktop-healthy.png`,
`docs/screenshots/v2-desktop-cascade.png`,
`docs/screenshots/v2-mobile-320.png`.

## State Inventory

- Idle/ready: baseline city, enabled run/crisis controls; initial snapshot success.
- Loading: bringing city online or command pending; async request starts.
- Success: committed snapshot and polite announcement; server confirms mutation.
- Empty: no active incident/report; baseline or reset response.
- Error: connection/command banner; explicit API failure or transport failure.
- Disabled: pending or uncertain outcome prevents unsafe mutations.
- Stale: revision mismatch returns authoritative state; no optimistic success.
- Retry: refresh/reconnect reconciles before another mutation.
- Permission: origin-mismatch error rejects cross-origin commands; no app role model.

## Transitions

| From | Trigger | To | Notes |
| --- | --- | --- | --- |
| Ready | Run simulation click and authoritative response | Running | Logical steps remain validated server commands |
| Ready/running | Cascade click and authoritative response | Crisis | Two-source state and outcomes displayed, no optimistic incident |
| Running | Decision-provider failure | Crisis with warning | No unvalidated actions; explicit coordinate retry available |
| Pending | Transport failure/timeout | Unknown outcome | Mutations blocked until refresh/reset reconciliation |
| Unknown outcome | Refresh authoritative response | Ready/running/crisis | Dismissal alone cannot restore mutation authority |
| Crisis | Recover/step committed responses | Recovered | Resource/dependency invariants still hold |
| Any run | Reset committed response | Ready | Fresh identity and empty incident/action state |

## Gaps

- Medium automatic-grid spacing/native rail-button findings are assigned for
  correction; retest remains outstanding.
- Physical focused-element occlusion was sampled through keyboard interaction,
  not exhaustively audited for every scroll position.
- Do not claim full WCAG compliance from selected contrast/keyboard tests.
- Physical device/screen-reader and real browser zoom checks are not performed.

## Improvement proposals

| Priority | Problem | Proposed solution | Benefit | Complexity | Dependencies | Risks |
| --- | --- | --- | --- | --- | --- | --- |
| High acceptance gap | Visual identity cannot be certified by source tokens alone | Execute desktop/mobile screenshots and measured contrast/reflow/keyboard gate on current production build | Evidence for visual acceptance, catches clipping and compositing errors | Small | Responsive production server, final frontend | A few automated checks do not establish broad accessibility compliance |
| Medium, assigned by root | Compact-screen controls can be separated from map by evidence tables | Reorder compact DOM map then crisis controls then evidence, preserve desktop hierarchy | Faster operator response and logical keyboard order | Small-medium | Frontend writer, screenshot review | CSS order alone would mismatch keyboard reading order |
| Medium, assigned by root | Agent summary does not expose structured proposal versus actual committed effect | Expand reason/expectedImpact/resource/action fields beside authoritative outcome | Explainable decisions without confusing expected and applied effects | Small-medium | Canonical action IDs and existing reports/outcomes | Long text must wrap; rejected actions must never read as completed |
| Medium future | Immediate reset can discard an in-memory demo trace | Consider explicit reset confirmation or small trace export before reset in a later bounded task | Less accidental loss during presentation | Small | Lifecycle UX agreement | Added confirmation can slow deliberate repeat demonstrations; avoid deployment/persistence scope creep |

## Recommendation

Final Node and browser evidence supports local functional acceptance. No critical/high
defect remains in reviewed scope. Complete and retest the assigned medium grid
spacing/native rail-button corrections before visual acceptance. This recommendation does not accept the
milestone; only the orchestrator can do so. It does not verify later Leeds/map work.
