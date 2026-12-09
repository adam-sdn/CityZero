# V2-UI: permanent visual identity implementation

Owner: frontend engineer. Date: 2026-12-06. Status: implementation delivered;
independent browser/visual acceptance pending orchestrator integration.

## Completed work

- Recorded the permanent map-centred Liquid Glass brief and reusable component,
  typography, spacing, material, navigation, motion and review conventions in
  `docs/DESIGN_SYSTEM.md`, including a pre-implementation plan and critique.
- Added `src/app/design-tokens.css` with the exact five user colours and semantic
  state/material/map tokens. Global CSS, map SVG and agent/network colours consume
  those tokens; no incidental component hex palettes remain.
- Enlarged the desktop map, replaced generic KPI cards with a quieter statistic
  strip, created a floating navigation rail, refined panel depth and increased
  operational text size. Retained map/controls and authoritative command behaviour.
- Added the contract-approved cascade control and truthful two-source description.
- Preserved compact navigation, safe-area handling, native control semantics,
  keyboard map selection and selected state, a labelled keyboard-focusable table
  scroll region, clear status labels and coarse-pointer 44px control targets.
- Added reduced-transparency/contrast fallbacks and retained reduced-motion guards.
  Live state colour transitions use 200ms; feedback uses 140ms; no moving crisis
  alert, fabricated metric animation or decorative ongoing glow was added.

## Actual skill use

Read `frontend-design` and `ui-ux-pro-max` instructions and relevant Apple Design,
Better Layout and Better Motion guidance. Ran:

```text
python .agents/skills/ui-ux-pro-max/scripts/search.py "emergency operations command centre" --design-system --density 8 -p CITYZERO
python .agents/skills/ui-ux-pro-max/scripts/search.py "interactive map client state" --stack nextjs
```

The first returned an emergency operations app shell with accessible interaction
guidance. The alert-red palette and marketing typography did not fit the explicit
user brief and were rejected. The second confirmed the existing server-page and
interactive client-leaf split. Read the installed Web Interface Guidelines and
React Best Practices for semantic controls, visible focus, token use, effects and
bounded rendering. No dependency, paid asset or remote font was introduced.

## Verification and integration

- `npm run typecheck` passed after cascade integration.
- Static token scan found no undefined CSS variable references and no remaining
  component hex colours. Corrected a legacy self-referencing faint alias.
- Contrast calculation: muted text on secondary surface 7.36:1, faint text 6.27:1,
  highlight 11.01:1 and primary text on background 16.09:1. Primary text on the teal
  fill was only 4.14:1, so primary controls use the white on-primary semantic variant
  while retaining all five required base colours. Final browser-composited contrast
  must be independently reviewed; these calculations are not full accessibility QA.
- Corrected a Windows default-encoding defect detected by the production build.
  All six owned source/document files now parse strictly as UTF-8 with LF endings.
- Screenshot review, compact/320px layout, 200% zoom, keyboard flow and slow-motion
  browser checks remain pending independent QA. This report does not claim them.

## Opportunities and remaining risks

1. **Compact control placement (medium):** the inherited DOM places infrastructure
   evidence before the crisis stack on compact screens. Splitting map details into
   a separate grid child could put controls directly after the map while preserving
   DOM/visual order. Benefit: shorter emergency interaction path. Complexity: low;
   dependency: browser QA; risk: desktop grid spacing regression. Proposed, not yet
   implemented pending screenshot feedback.
2. **Run navigation (medium):** map/entity selection and overlays remain transient.
   A narrow URL-state proposal could enable reproducible review links. Complexity:
   medium; dependencies: agreed run lifecycle, API owner and QA; risk: stale run or
   recovery ambiguity. Deferred rather than silently expanding this visual task.
3. **Composited material checks (high acceptance gate):** glass readability depends
   on actual composition. Verify screenshots plus effective text/background values
   in healthy and flood states. Benefit: reliable legibility. Complexity: low;
   dependency: production build/browser; risk: excessive opacity erasing depth if
   corrected indiscriminately. Await independent evidence.

No external deployment, GitHub push, cost or shared-contract change was performed
by this specialist. Orchestrator owns integration and milestone acceptance.


## V2-UI-02: approved decision evidence and compact ordering

Implemented the orchestrator-approved follow-up using existing contracts only:
expanded reports show up to three current proposals with action, target, priority,
reason and labelled expected impact. Results match authoritative action outcomes by
action ID and display status, message, tick and revision. Missing results remain
explicitly unconfirmed, with neutral styling; no numeric impact is fabricated.
No-proposal and truncated-list states are explicit. Existing summary/dependency
selectors remain intact and each disclosure has a connected controls/region ID.

Moved infrastructure evidence/timeline into a separate grid child. DOM and compact
visual order now both read map, crisis/agent/network stack, then detailed evidence;
desktop keeps the map and evidence left, controls right. This completes opportunity
1 above. Typecheck passed; strict UTF-8/LF preserved. Independent browser and fresh
screenshot retest remains required after the rebuild; prior screenshots predate
this follow-up.
