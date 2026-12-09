# L1-MAP: Leeds geographic interface

Owner: frontend engineer. Updated: 2026-12-07. Status: implementation delivered;
independent geographic/browser/visual acceptance pending orchestrator integration.

## Delivered

- Added a client-only, dynamically imported MapLibre GL JS Leeds renderer and made
  it the default map. The prior synthetic SVG is an explicit `Simulation schematic`
  option; it is not hidden in the DOM as a false test substitute.
- Reads local borough vector-tile metadata, full ONS boundary, terrain manifest and
  bounded searchable catalog. Six actual OSM sources have independent layers:
  buildings, roads, railway, water, parks and facilities. Each MVT source uses its
  own source layer and promotes the preserved `source_id` for selection.
- Retained a clearly labelled centre-only GeoJSON fallback when vector-tile metadata
  is absent. This mode does not claim full-borough detailed geometry.
- Supports pitched building extrusions, zoom, compass/rotation, top-down/3D tilt,
  centre-detail and full-boundary framing. Local EA DTM tiles supply 1× terrain;
  the camera-centre ground readout queries renderer terrain elevation rather than
  inventing a ground value.
- Building inspection exposes source ID/name/kind, height, height-source/estimate
  badge, levels and ground/surface elevations. Missing elevation is unavailable,
  not zero. Tagged OSM heights are not described as independently surveyed.
- Added native layer controls, named keyboard-operable map, HTML feature search,
  bounded result list, selection/details, camera readout, loading/retry/WebGL/data
  failure feedback and reduced-motion camera durations.
- Official EA planning zones load lazily behind a distinct toggle; they are not
  confused with the simulated inundation layer. Historic England listing points
  are optional and explicitly not footprints/curtilage. These large optional
  sources do not block the initial map.
- Imported the AI engineer's `buildGeographicContext` adapter. Shared authoritative
  simulation links produce hypothetical flood footprints, actual OSM restricted
  road linework, source-matched hospital operational status and explicitly synthetic
  utility points. Unsurveyed utilities are off by default. No new simulation state
  mutation or competing geography rules were introduced in the renderer.
- Fresh sessions request `geography=leeds`; remembered lab sessions are preserved
  and offer the explicit canonical `enable_leeds` command. Synthetic population,
  resources and operational conditions are labelled independently of real geometry.
- Applied the existing design-system tokens to WebGL paint values and HTML panels.
  Added normal-flow attribution and exact manifest credits. Corrected the accepted
  desktop row-distribution gap and native grey rail-help background.

## Skill use and technical references

Read and applied installed `frontend-design` and `ui-ux-pro-max` instructions,
existing DESIGN_SYSTEM, role instructions and Leeds plan. Used relevant Apple
Design, Better Layout/Motion, Web Interface Guidelines and React best-practice
guidance already read in this specialist's task history. Actual local searches:

```text
python .agents/skills/ui-ux-pro-max/scripts/search.py "map canvas accessible controls" --domain ux -n 3
python .agents/skills/ui-ux-pro-max/scripts/search.py "dynamic browser map" --stack nextjs -n 2
```

The first returned the map text-alternative requirement, implemented as named map,
coverage summary and searchable source-feature list. The second recommended dynamic
imports, implemented at the map component and browser-library boundary.

Verified current official MapLibre 6.21 examples for the raster-dem/terrain source,
navigation controls and fill-extrusion style. Used those API shapes with local
sources rather than copying example remote basemaps/fonts:
[3D terrain](https://maplibre.org/maplibre-gl-js/docs/examples/3d-terrain/),
[3D buildings](https://maplibre.org/maplibre-gl-js/docs/examples/display-buildings-in-3d/).

## Verification so far

- `npm run typecheck`: passed with the current map, wrapper, adapter and context
  command integration.
- Strict UTF-8 reads of all changed frontend files: passed.
- `git diff --check` for owned frontend files: passed (only Git's ordinary LF/CRLF
  conversion notices).
- Inspected actual manifest, vector-tile metadata, catalog shape and source samples.
  Renderer agrees with 500-building/93-facility catalog and independent source IDs.
- Production rendering, terrain/camera selection and layer interaction checks,
  screenshot inspection, compact/320px overflow, keyboard traversal and geographic
  overlays require the orchestrator/independent QA browser gate. Do not infer these
  passes from static code or the typecheck.

## Remaining limits and proposals

1. **Borough search completeness:** the map covers source-derived borough vectors,
   but the HTML building catalog is bounded to 500 records. The UI states this.
   A server-side source-ID/name search would improve keyboard reach. Complexity:
   medium; dependency: bounded indexed catalog/API; risk: overly broad queries or
   confusing stale source versions. Proposed, not silently implemented.
2. **Official-risk performance:** the optional EA planning source is about 29MB and
   loads only on activation. Tiling it separately would reduce parse cost on slower
   devices. Complexity: medium; dependency: data pipeline and source licence record;
   risk: simplification hiding small flood-zone polygons. Independent performance
   evidence should set the priority.
3. **Coverage and fidelity:** OSM completeness varies; LiDAR-enriched building
   estimates and synthetic operational context remain centre-scoped. Extending
   enrichment/operational geography requires source validation and deterministic
   scenario tests. Complexity: high; dependencies: data/simulation/AI/QA; risk:
   presenting synthetic capacities or rough height estimates as real measurements.

No deployment, external service cost, GitHub push, raw-source download or shared
contract edit was performed by this specialist. Orchestrator accepts integrated
delivery only after independent checks and any assigned corrections.


## Worker URL correction after production QA

Independent production browser testing found that Next's bundle location broke
MapLibre's default adjacent-worker URL, producing a 404 and preventing readiness.
The renderer now calls `setWorkerUrl` before map construction, pointing at the
locally prepared `/vendor/maplibre/<installed-version>/maplibre-gl-worker.mjs`.
The orchestrator owns reproducible copying from the pinned npm package into
`public/vendor/maplibre/<installed-version>/` during prepare/build and retains the package licence.
The inspected 6.21 worker is self-contained ESM; no separate runtime imports or
WASM assets were found. No CDN, external service or security bypass was introduced.
Production rebuild and actual worker/map readiness retest are required to accept
this correction; typechecking alone cannot verify the worker executes.


The source attribution correction also adds visible Office for National Statistics
source/OGL v3 credit and the complete Historic England/Ordnance Survey prescribed
copyright statement whenever the heritage layer is enabled. The exact retained
manifest attribution remains available in the source-credits disclosure.


## Tile-template correction after production QA

Browser evidence found encoded tile placeholders in vector and terrain URLs.
Absolute URL construction now explicitly restores only the known MapLibre
`{z}`, `{x}`, `{y}` template tokens after URL normalisation. The layer token is
resolved before this step. No API/source-file changes were required. Source errors
now clear map readiness, and an earlier error prevents the later load event from
incorrectly advertising readiness. The catalogue copy also distinguishes a bounded
borough sample from the separate centre-scoped LiDAR height-enrichment coverage.
Fresh numeric tile requests, terrain and rendering must be retested in production.


## Actual vector parse failure diagnosed

After URL/worker correction, independent browser checks still showed source errors
although numeric tile requests were HTTP 200. Added scoped, bounded source/message
diagnostics to the error UI, `data-map-error` and console; retained failure blocking.
Reproduced in installed Edge against the host development server. Actual message:
parks tiles could not parse and requested correct gzip response handling.

Read-only HTTP inspection confirmed no `Content-Encoding` header on a body beginning
with gzip magic bytes 31,139. Parsing those 5,775 bytes with MapLibre's own PbfReader
and VectorTile dependencies failed; gunzip produced 10,188 bytes and all 100 parks
feature geometries parsed successfully. The root-owned API route must return the
correctly decoded MVT bytes or preserve a correctly paired encoding header/body.
This is a transport defect, not bad geometry or a reason to suppress renderer errors.
The orchestrator owns the route correction and fresh production retest.


## Source-derived low-zoom overview

Final browser QA found that the full-boundary fit landed at zoom 9.9, below the
vector sources' minimum zoom, so only the borough outline was visible. Added a
local `overview.geojson` source with generalized real roads/rail/water/parks and
preserved source IDs. Dedicated overview layers end at zoom 10, respect the same
layer checkboxes and use existing semantic paint tokens. Higher detail continues
from the original vector sources; buildings retain their natural minimum zoom 12.
Full-boundary framing is unchanged, and the UI explains this level-of-detail split.
The orchestrator owns source generation; no invented geometry or route/pipeline
change was made by this specialist. Focused overview/detail/mobile browser retest
is required after the final build.
