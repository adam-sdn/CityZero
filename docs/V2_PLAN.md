# CITYZERO demonstration-ready delivery plan

Authorised 2026-12-06. Chief Engineering Orchestrator owns integration and acceptance.
Prior Milestone 1 results remain history, not evidence for changed code.

| Task | Priority | Owner / exclusive files | Dependencies | Deliverables and acceptance |
| --- | --- | --- | --- | --- |
| V2-ARCH | P0 | systems-architect; report only initially | Existing contracts | Review boundaries and minimal cascade interface; expose concrete risks |
| V2-DESIGN | P0 | frontend-engineer; docs/DESIGN_SYSTEM.md, src/app/design-tokens.css | User identity | Exact palette, reusable type/spacing/surface/button/nav/motion tokens; plan and critique grounded in urban operations |
| V2-UI | P0 | frontend-engineer; src/components/**, globals.css, layout.tsx | V2-DESIGN, cascade contract | Map-centred floating glass command centre; crisis/cascade controls; keyboard/mobile/contrast/reduced motion; all previous behaviours retained |
| V2-SIM | P0 | simulation-engineer; src/simulation/** | Agreed additive cascade command | Fixed two-source crisis, road/power/water/healthcare disruptions, shared wave, reproducibility and recovery evidence |
| V2-INTEGRATE | P0 | orchestrator; src/contracts/index.ts, src/application/index.ts, src/app/api/simulation/route.ts | V2-ARCH, V2-SIM | Strict cascade admission and running auto-coordination; byte-bounded JSON and exact media type; no unrelated state mutation |
| V2-AI | P0 | ai-engineer; src/ai/** | V2-SIM | Verify/adapt five state-driven policies for multi-source competition; structured proposals, dependencies, priority arbitration, engine revalidation, invalid/timeout isolation |
| V2-QA | P0 | qa-engineer; tests/v2-*.test.ts, tests/v2-*.spec.ts, independent report | Integrated implementation | Independent cascade/replay/recovery, API stream, UI controls/accessibility/visual gates; challenge other agents |
| V2-ACCEPT | P0 | orchestrator; shared docs, README, screenshots | All above, corrections | Run tests/typecheck/build/e2e; inspect screenshots desktop/mobile; no unresolved critical/high defects; demo instructions and honest limitations |

## Quality gate

Start locally; run/pause/step/reset city; trigger flood and cascade; observe roads,
power, water, healthcare and finite resources; all five policies inspect updated
state and emit structured proposals; engine validates/applies/conflict-rejects;
UI matches committed state; recover reproducibly. Test failed/invalid decisions,
conflicts, stale requests, reset and unknown network outcomes. Verify reproducible
cascade and bounded API body errors. npm test, npm run typecheck, npm run build and
npm run test:e2e must pass; no lint script exists, report that explicitly.

Frontend must read frontend-design and ui-ux-pro-max; QA must read
web-design-guidelines and vercel-react-best-practices. Screenshot inspection of
both desktop and narrow layouts is required where browser is available. Confirm
all identity colours, legibility, restrained blur/motion, map prominence and no
obscured controls. Correct material findings and rerun affected checks.

No paid integration, external deployment, destructive change or GitHub push is
authorised. Synthetic model, heuristic AI and process-memory runs remain explicit.
