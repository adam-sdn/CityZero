# L1-CONTEXT: source-linked Leeds simulation and AI context

Date: 2026-12-07
Agent/role: AI engineer
Assigned scope: geographic simulation linkage, bounded context, eligible proposals and map adapter.
Owned files: `src/geospatial/**`, `src/ai/index.ts`, `src/ai/geography.test.ts`, this report.
Status: complete for independent integrated review; not acceptance of the Leeds mission.

## Outcome

The simulation now has an explicit optional Leeds context derived from acquired
ONS/OSM assets, rather than only a real map behind an unchanged fictional model.
A generated 78,922-byte operational index contains six clearly synthetic response
sectors, 240 actual source road lines (16 per modelled corridor), two exact named
mapped hospital matches, and four labelled synthetic utility demonstration sites.
The default schematic model remains unchanged when geography is absent.

AI observations include bounded source identities, real hospital names, coverage
and uncertainty before deciding. Leeds candidates carry exact current road or
hospital source IDs. Unknown road coverage and unresolved hospital matches cannot
be advertised as valid responses. Dispatch requires a same-sector unit or open
mapped **synthetic aggregate** access path. The engine invokes the same helper to
reject forged/mismatched source links and impossible access. This is not a claim
that the aggregate is an operational road-routing graph.

## Changes and ownership

- `generate-index.py`: repeatable local generation from separate acquired assets;
  requires the existing geospatial Python environment, no network or paid service.
- `leeds-index.json`: bounded output with actual OSM IDs/coordinates and ONS-clipped
  sector polygons. No whole 9 MB road layer enters every snapshot or AI request.
- `index-provenance.json`: SHA-256 of each input and explicit model/matching rules.
- `index.ts`: attach context, full segment/polygon intersection, geographic action
  eligibility, source-ID derivation and shared map overlay adapter.
- `src/ai/index.ts`: source-informed observations/decisions and geographically
  admissible reservations; common geographic observations computed once per cycle.
- `src/ai/geography.test.ts`: five real-data and adversarial tests.

Root coordinated canonical optional context and source-ID contracts, engine
prechecks/fingerprints, application mode and reset integration. No simulation,
application, contract, frontend, raw GIS or shared-memory files were edited by me.

## Interfaces and dependencies

Exports from `src/geospatial/index.ts`:

- `attachLeedsGeography(state): CityState` clones the pinned context and labels
  sectors, synthetic corridors/utilities and actual hospitals' simulated operations.
- `geographicSourceFeatureIds(state, kind, targetId): string[]` supplies exact
  current target links, capped at 16.
- `validateGeographicAction(state, proposal)` returns a structured precondition
  rejection or undefined. The simulation remains final commit authority.
- `buildGeographicContext(state, roads?, facilities?, boundary?)` returns
  `responseZones` (active synthetic hazard polygons), `affectedRoads`,
  `affectedFacilities`, `syntheticUtilities` FeatureCollections and observations.
  Optional raw layers are not competing sources of eligibility: regenerate the
  pinned index after source updates. Map and engine use the same source IDs/rings.

The generated sectors are centre-detail modelling areas, not official Leeds wards
or the entire district. Legacy IDs are retained only for backwards-compatible
synthetic topology. Sector labels describe their geographic positions. The official
borough boundary remains the source for clipping and whole-district coverage.

## Geographic facts, estimates and synthetic behaviour

| Category | Implemented data | Limits |
| --- | --- | --- |
| Source geography | ONS boundary, selected actual OSM roads, mapped hospitals and river/canal geometry | OSM crowdsourced mapping is not surveying or a live operational register |
| Genuine hospital match | Leeds General Infirmary `osm/way/23196317`; St. James's University Hospital `osm/way/147096365` | Exact imported name/type and same-sector spatial membership, no nearest arbitrary replacement; beds/availability remain simulated |
| Synthetic sectors | Six grid cells intersected with actual borough | Not wards; only acquired detail bounds `[-1.58,53.775,-1.50,53.825]` |
| Synthetic inundation | A fixed hypothetical 350 m lateral buffer of named acquired Aire/canal geometry in EPSG:27700, intersected with sectors | Not EA flood risk, observed flooding, return period, depth or hydraulic prediction |
| Synthetic operations | Corridor aggregates, source-overlay restrictions, utility sites, resources, capacities and effects | Not current road closures or verified utility topology; not a navigable real-world emergency routing system |

Source linework and source IDs are preserved; centre-detail uncovered geography is
unknown, not a confirmed absence. Source-separated assets/licence attribution and
provenance must be retained when distributing the derived index.

## Verification evidence

- `npx.cmd tsx --test src/ai/*.test.ts`: **24/24 passed**, including five new Leeds
  tests plus existing cascade, multi-hop, malformed/failed/timeout provider and
  resource/identity isolation tests.
- After adding integrated engine rejection and blocked-access assertions:
  `npx.cmd tsx --test src/ai/geography.test.ts`: **5/5 passed**.
- Actual source checks compare every pinned selected line's coordinates/ID with
  `public/geospatial/roads.geojson`, both hospital coordinates/names with source
  facilities, and all four input hashes against current bytes.
- Full segment intersection catches a road crossing a hazard even when both
  endpoints lie outside; a nearby nonintersecting line remains excluded.
- Moving the active model flood between Northwest and Southeast sectors changes
  the actual affected source IDs. Rendered affected roads are the same IDs accepted
  by geographic eligibility.
- Forged IDs rejected by actual engine without consuming resources; unknown
  coverage, unresolved hospital and blocked remote access rejected by helper.
- AI reads source hospital/road identities before proposing, does not mutate input,
  and suppresses transport candidates under unknown mapping coverage.
- `npm run typecheck`: passed. Owned `git diff --check`: passed.
- Deterministic regeneration passed: identical input bytes regenerated byte-identical
  output SHA-256 `50acec3029941a70a3ee7c2d4b2c6252b8c216afca9bdf5900c67d4a2ecbd8e0`.
- Browser/3D/terrain/visual acceptance remains independent QA/frontend work; none
  is claimed in this report.

## Risks and integration corrections

The Northeast sector containing St James's has no intersection with this specific
river/canal buffer. It must not be shown as river-flooded merely because the old
synthetic neighbour graph would propagate there. Root was notified to exclude
footprint-empty geographic targets from direct river-flood commands and propagation.
Hospital power-dependency disruption remains valid synthetic behaviour there.

Road aggregate links are a bounded demonstration subset, not every road in each
sector. Presenting these as complete routing/traffic data would be a high-severity
misrepresentation. The same applies to synthetic utility positions and capacity.
Detailed context covers the centre AOI, while borough context is separately drawn.

## Improvement proposals

| Priority | Problem | Proposed solution | Benefit | Complexity / dependencies | Risks |
| --- | --- | --- | --- | --- | --- |
| High, implemented | Real basemap could hide purely fictional action targeting | Shared actual source-link/segment-intersection context rechecked by engine | Genuine spatial relevance and observable source identities | Medium; contracts, engine, UI, source pipeline | Small index is intentionally partial, not full routing coverage |
| High, root handoff | Old flood neighbour graph can inundate a sector outside modelled river footprint | Reject/skip footprint-empty geographic river-flood targets, preserving schematic mode | Incidents and visible hazard geometry remain consistent | Low; simulation command/propagation owner | Must not imply no pluvial flood risk outside the chosen river model |
| Medium, proposed | Six aggregate sectors are coarse | Progressively replace aggregate access with bounded actual OSM topology and explicit access restrictions | More realistic route feasibility | High; dedicated graph ingestion, transport contract and QA | Incomplete turn/access/emergency data can imply dangerous false precision |
| Medium, proposed | Static context source refresh can drift from map assets | Pipeline-run index generation plus manifest hash gate and dataset-specific QA | Reproducible, coherent map/action IDs after refresh | Low-medium; pipeline owner, build tooling | Refresh failures must block acceptance instead of silently keeping mixed versions |
| Experimental | Fixed lateral buffer ignores terrain and hydrology | Separately validate a terrain-aware scenario model using surveyed DTM and calibrated assumptions | Better educational flood behaviour | High; domain expertise, hydrology data and scenario agreement | Must not market an uncalibrated model as a flood prediction system |

## Handoff

Independent QA should verify source attribution, actual coordinates, partial
coverage, flood-to-road intersection, hospital identity, false-ID rejection,
synthetic-utility labels and consistent map/engine overlays. Frontend should use
all returned truth/coverage labels. Root owns final documentation and acceptance.
No paid service, external deployment, destructive change or GitHub push occurred.
