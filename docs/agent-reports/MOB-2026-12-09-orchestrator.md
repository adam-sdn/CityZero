# Mobility and map delivery report — 2026-12-09

## Outcome

Integrated the authorized mobility scenario layer and fixed the map's clean
deployment asset path. Independent core QA, the full automated suite, typecheck,
and a production build pass. The protected Vercel preview could not be inspected
without sign-in, so deployed tile responses and screenshot-based acceptance are
still pending.

## Specialist reports

- **Simulation engineer:** Added four deterministic event profiles and a baseline,
  mode-separated pedestrian/vehicle demand, served throughput, capacity and
  congestion. Vehicle reroutes persist across ticks. Flood-restricted roads use
  effective capacity consistently, including a final served-load clamp and
  regression coverage.
- **AI engineer:** Transport advice inspects the active synthetic scenario and
  reports demand, phase, capacity and tradeoffs. Reroute feasibility follows the
  simulation's restricted capacity. Vehicle actions do not pretend to redirect
  pedestrians.
- **Frontend engineer:** Added scenario selection, mode controls, resource and
  congestion metrics, approximate event focus markers, and map pressure overlays.
  Interface labels identify synthetic estimates and approximate locations.
- **QA engineer:** Independently reviewed capacity, conflicts, invalid proposals,
  scenario side effects and action application. Found and verified fixes for
  restricted-road feasibility and served-flow caps. No critical/high defect
  remains in the tested core paths.
- **Map delivery investigation:** The previous manifest targeted an API backed by
  ignored local tiles, making a clean deployment serve empty tile responses. The
  pipeline now emits versioned static gzip MVT assets in `public/`, with matching
  content, cache and attribution headers.

## Verification

- `npm run typecheck` — passed.
- `npm test` — passed, 106/106.
- `npm run build` — passed.
- `git diff --check` — passed.
- Geospatial package: 2,034 tile files, 54,256,593 compressed bytes, six layers.
- Geospatial provenance and package QA — passed in the specialist pipeline report.
- Vercel browser check and settled screenshot — not run; preview redirects to
  sign-in. End-to-end browser startup also could not be verified in this host.

## Accepted limits and next step

The scenario profiles are deterministic synthetic estimates, not measured live
traffic or crowd counts. They describe 15 corridor-level synthetic model areas,
not a complete routable street and footway graph. Otley Run's corridor and event
focus points are approximate. Agent recommendations are heuristics, not globally
optimal plans; pedestrian route allocation is outside this increment.

Next: push the reviewed code snapshot to the authorized branch, redeploy through
the user's Vercel workflow, then verify the protected preview while signed in and
capture a settled map screenshot before declaring visual/deployed acceptance.
