# Leeds geographic integration delivery report

Date: 2026-12-07. Owner: Chief Engineering Orchestrator.
Status: bounded local MVP accepted by the orchestrator after independent QA on2026-12-07.

## Delivered behaviour

CITYZERO opens a real Leeds MapLibre 3D view with rotatable/zoomable camera,
LiDAR-derived terrain, extruded source building footprints, actual roads/rail,
water/parks, mapped facilities, layer controls and source-aware feature selection.
The local vector-tile path covers the ONS Leeds district without shipping the
large borough building GeoJSON to the browser. Keyboard catalogue is a bounded
borough sample; direct pointer selection uses rendered features. Optional official
EA planning risk and Historic England listing points remain separate source layers.

The permanent Liquid Glass identity is documented in DESIGN_SYSTEM.md and enforced
by shared tokens and specialist review instructions. Frontend used frontend-design
and ui-ux-pro-max; QA used bundled Web Interface Guidelines and React best practices.
The prior spacing/native-button issues are corrected in the integrated interface.

New sessions request Leeds geographic context. Existing lab sessions are preserved
and can explicitly enable Leeds; reset preserves mode. The synthetic schematic
remains a clearly labelled alternative, not a fake hidden map for tests. Source
facts, reported heights, estimated heights and synthetic operational state remain
visibly distinguished.

Six synthetic centre response sectors, a source-derived hypothetical river-buffer
footprint, 240 source-linked road segments and two exact hospital matches provide
bounded geographic context before AI proposes. Engine rechecks current source IDs,
coverage and synthetic access eligibility. It rejects forged links, unresolved
hospital targets and river flooding outside available footprints. Rendering and
action validation share the same pinned geometry. Facilities' operational loads,
resources, utilities and failure/response rules remain synthetic assumptions.

## Acquired and validated data

| Layer | Actual imported extent/count |
| --- | --- |
| ONS boundary | Leeds metropolitan district E08000035; December 2025 BFE polygon |
| OSM buildings | 308,479 full borough; 36,388 deduplicated centre detail |
| OSM roads | 83,997 full borough; 18,285 centre detail |
| OSM railways / water / green features | 912 / 2,879 / 15,447 full borough |
| OSM mapped medical/emergency facilities | 93 full borough; 30 centre detail |
| EA terrain | 179 TerrainRGB tiles, zoom8–13; decoded6.9–368.2m |
| EA planning risk | 3,758 unique bbox matches, 2,409 exact borough intersections |
| Historic England | 2,369 unique borough listing points |
| Borough vector delivery | 2,034 source/recipe-versioned local MVT files, ~54.3MB compressed |

DATA_SOURCES.md records original documentation, direct endpoints, licences,
attribution, download dates, formats, coverage, processing and limits for every
imported source. RESEARCH_ARCHITECTURE.md compares all eight requested families,
including alternatives not imported. Raw/large intermediate/tile caches are ignored;
source layers and their ODbL/OGL attribution remain identifiable. See PIPELINE.md,
acquire_heritage.py, build-vector-tiles.mjs and generate-index.py for reproduction.

## Verification evidence

- Current Node suite: 91/91 pass, including independent Leeds API/MVT/geography cases.
- Type checking and production build: pass. No lint script is configured.
- Independent GIS audit: valid/clipped geometry, unique source IDs and normalized
  geometries across public and borough layers, source/recipe hashes, height
  provenance, complete flood pagination, listing hashes and terrain tile decoding.
- Terrain positional checks: Town Hall41.3m tile vs41.4m raw, Horsforth140.3vs140.7,
  Otley61.2vs61.3. These verify display alignment, not a new survey or precision claim.
- Actual development renderer inspected: real pitched building view, Ground38.4m,
  no console errors after corrected delivery. This is supplementary evidence;
  production acceptance is established by the independent gate below.
- Independent production browser gate:12/12 pass, plus2/2 focused final checks after the overview and16MiB corrections. Actual large HTTP tile bytes match decoded source; the corrected borough overview shows roads/water/parks/rail. Production screenshots inspected and saved under docs/screenshots/leeds-production-*.

## Corrections from independent review

High acceptance findings were MapLibre worker404, URL-template brace encoding,
and compressed protobuf bytes losing their HTTP encoding header. Corrected with
versioned same-origin worker preparation, preserved tile placeholders, decoded
protobuf transport and delivery=mvt1 cache identity. A legitimate11.6MB overview tile exposed an overly small decode bound; the finite bound is now16MiB and has a regression case. Tests now decode actual HTTP
bytes and require loaded geometry/terrain, not a readiness flag alone. Error
payloads remain diagnosable and failed rendering cannot report ready.

Also corrected post-clip duplicate geometry (preserving duplicate source IDs),
flood next-link pagination, complete visible heritage attribution, versioned tile
refresh trees, geographic index recipe identity, footprint-empty propagation and
fictional event names in mapped mode. Previous failed checks are retained in the
QA report; they are not presented as successful verification.

## Remaining limits and next priorities

- OSM is crowdsourced; available mapping is not proof of exhaustive completeness.
- EA terrain is a downsampled 2022 composite from older surveys; building point
  enrichment is centre-limited, and DSM-minus-DTM heights are estimates.
- The operational exercise is six centre sectors, not a calibrated whole-borough
  hydraulic, utility or road-routing solver. Real hospital position does not imply
  real capacity, incident status or safe emergency routing.
- Local deterministic policies provide the response agents; no external LLM or
  live city feed is configured. Runs are process-memory scoped.
- Native MVT zoom14 is overzoomed for close views. Catalogue is bounded; a broader
  indexed name/source search and separately tiled planning-risk layer are sensible
  medium follow-ups if measurements justify them.
- Production build emits a Turbopack dynamic-file-tracing warning for runtime tile
  paths. Local build/runtime pass; standalone deployment packaging is unverified.
- OneDrive can mark generated .next directories read-only/reparse; a clean native
  PowerShell removal of that checked generated cache resolved local rebuilds.

No purchase, paid service, external deployment, destructive repository operation
or GitHub push was performed. Existing uncommitted work was preserved. Acceptance
is owned by the orchestrator after independent QA, not by the implementing agents.


## Specialist review and improvement triage

Reports: agent-reports/L1-DATA.md, L1-MAP.md, L1-CONTEXT.md, L1-AUDIT.md and
L1-QA.md; source investigation is geospatial/RESEARCH_ARCHITECTURE.md. These are
relative to docs/. Implementers did not accept their own milestone.

| Class | Finding / owner | Disposition |
| --- | --- | --- |
| Critical | None confirmed in the reviewed local scope | No unresolved critical finding claimed from absent testing |
| High | Worker, tile-template and HTTP protobuf delivery / frontend and orchestrator | Corrected; real-renderer and actual-HTTP tests added |
| High acceptance | Source attribution and geography/action agreement / owners and QA | Exact visible notices and shared source-ID eligibility verified |
| Medium | Post-clip duplicates, source/recipe/cache identity, valid tile bound, empty low-zoom overview / data, integration, frontend | Corrected; focused regressions and asset checks required |
| Medium future | Exhaustive indexed name search, separately tiled planning risk, higher-resolution bounded terrain / architect, frontend, data, QA | Deferred: current bounded search and delivered terrain/risk are usable and honestly labelled; measure added value before expanding |
| Experimental | Real-road turn/access routing and calibrated physical/utility models / architect, simulation, AI | Separate scope and validated assumptions needed; not silently added |

Low-zoom overview now uses generalised genuine roads/water/parks/rail below native
detail zoom10. This corrects the empty whole-borough framing without cropping the
boundary or fabricating geography. Source hashes, recipe, clipping and aliases are
recorded separately. Geographic metadata and operational centre coverage remain
distinct; an overview layer does not expand the simulation's physical fidelity.


## Final acceptance and handoff

The orchestrator accepts the bounded local demonstration MVP on the independent
L1-QA recommendation:91Node checks, typecheck/production build,12browser scenarios,
2focused final production checks, source/GIS validation and inspected screenshots.
No confirmed critical/high finding remains in reviewed local scope. This does not
claim an exhaustive survey, operational emergency safety or production deployment.

One medium follow-up remains: acquire settled-frame, identically framed simulated
flood on/off images after base tiles stop loading and repeat alignment inspection.
Current pixel captures overlap asynchronous base-tile loading, so pixel difference
alone is not an exhaustive footprint-alignment audit. Source/geometry intersections
are verified, no confirmed functional defect was found, and the limit is preserved
in L1-QA and CONTINUATION_PROMPT rather than silently called passed.

The user explicitly authorised this GitHub handoff snapshot and a continuation
prompt. Subsequent publication still requires approval. No paid service or external
application deployment was performed.
