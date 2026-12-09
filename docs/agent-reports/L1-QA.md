# L1-QA: Independent Leeds digital twin verification

Date: 2026-12-07 (Europe/London). Role: QA engineer.
Status: final bounded local-MVP verification complete. No QA process remains
running. Production screenshots and this report are frozen for the requested GitHub
handoff. Only the orchestrator accepts the milestone.

## Current recommendation and final evidence (supersedes checkpoint history)

Recommend acceptance of the bounded **local demonstration MVP**, with the limits
below carried into the continuation. No confirmed critical/high defect remains in
reviewed local scope. This does not certify production deployment, physical flood
prediction, complete utility modelling or exhaustive geographic completeness.

- Independent full GIS audit passed: valid/clipped/unique real source features,
  zero normalized-geometry duplicates, source/recipe hashes and actual non-flat
  terrain alignment. Original GIS inputs were not changed by later transport/UI fixes.
- Root executed **91 Node tests**, typecheck and final production build successfully.
- QA executed **12/12 browser cases** successfully (all9 preserved lab/V2 cases,
  all3 actual Leeds cases), then **2/2 focused cases** on the FINAL production
  build with16MiB transport and generalized borough overview: **33.3seconds**.
  Full12 was not needlessly repeated after those bounded fixes.
- Final focused actual-renderer case passed15.7seconds; its real11,560,515-byte
  low-zoom HTTP building tile SHA256 equals the decoded cached source, parses as
  protobuf, and remains inside16MiB. Invalid encoding/size regressions are covered.
- Overview-only independent audit passed7440 major roads,2878 water,1429 parks and
  911 railway features: all valid, source-ID matched, inside official boundary,
  unique normalized geometry, and source/recipe/output hashes matched. No full
  geographic audit was repeated for this derived layer.
- Final actual renderer readiness observations were8786ms and5523ms on this host;
  these are single-run observations, **not a performance benchmark**.

All HIGH renderer findings are resolved and retested: local versioned worker,
correct XYZ templates, decoded-protobuf HTTP transport and truthful readiness.
MEDIUM post-AOI duplicates, misleading catalogue coverage, low-zoom blank borough
view and overly small legitimate-tile size cap were corrected and independently
rechecked. The final borough screenshot visibly contains actual generalized
roads, waterways, parks and rail inside the complete official outline. Pitched
centre imagery is genuine3D footprint extrusion; campus building visible/hidden
images clearly remove extrusions while road/park geometry remains.

Final focused mobile case passed: authoritative geographic cascade/AI state,
Centre detail framing, flood-fill on/off pixel change, reset and no document
overflow. **One narrow visual follow-up remains:** its on/off captures overlap
asynchronous base-tile loading after camera reframing, so pixel differences alone
must not be described as an exhaustive stable-frame flood-fill alignment audit.
Underlying footprint/source-road geometry and engine rejection boundaries were
independently verified, and the live control works; a settled-frame manual
comparison is a medium continuation item, not a confirmed functional defect.
No extra test scope was started after the user requested the immediate MVP/push
handoff. Actual browser zoom, physical devices and broad screen-reader/WCAG
compliance remain unverified; selected keyboard/reflow/contrast checks are bounded.

Final production evidence preserved outside test-results:

- `docs/screenshots/leeds-production-initial.png` — working pitched3D centre.
- `docs/screenshots/leeds-production-borough.png` — corrected real overview.
- `docs/screenshots/leeds-production-mobile.png` — final framed mobile cascade.
- `docs/screenshots/leeds-production-buildings-visible.png` and
  `leeds-production-buildings-hidden.png` — explicitly inspected extrusion toggle.
- `docs/screenshots/leeds-production-flood-footprint.png` and
  `leeds-production-without-flood-fill.png` — capture limitation noted above.

The following sections preserve investigation/checkpoint history; pending wording
there describes earlier stages, not unresolved worker/transport/overview defects.

## Scope and ownership

Read the Leeds mission attachment, configured QA role, root instructions,
LEEDS_PLAN, PIPELINE, DATA_SOURCES, geographic context/provenance, canonical
contracts, tile API and actual map/simulation/AI code. Owned new files:
`tests/leeds-foundation.test.ts`, `tests/leeds-map.spec.ts`,
`scripts/geospatial/qa_validate.py`, and this report. Root explicitly authorised
setup-only changes to `tests/browser.spec.ts` and `tests/v2-visual.spec.ts` so their
original laboratory assertions use an explicit schematic run and the visible
Simulation schematic control. No production code or dataset was edited by QA.

Actively read installed web-design-guidelines/SKILL.md and bundled command.md,
vercel-react-best-practices (react-best-practices/SKILL.md), and detailed
bundle-dynamic-imports, async-parallel and rerender-dependencies rules. Earlier
V2 design/UX/state skill use and screenshots remain independently recorded in
V2-QA.md; Leeds acceptance needs its own actual renderer evidence.

## Independently executed GIS evidence

Ran the separate QA validator against actual files, not implementer assertions.
The initial run found one identical normalized building geometry created by the
second centre-AOI clip. IDs `osm/way/1063423092` and `osm/way/195442253` shared an
east-edge clipped shape. Reported to root; data owner corrected post-clip dedup
and retained alternative source identity. Final audit passed with no duplicates.

The final full audit checked ALL features in public detail AND full-borough
intermediates for geometry validity, nonempty content, exact ONS polygon coverage,
unique source IDs, normalized-geometry duplicates and source/licence identity.
Public layers also lie within their explicit centre AOI. Counts:

| Layer | Full borough | Public detail |
| --- | ---: | ---: |
| Buildings | 308479 | 36388 |
| Roads | 83997 | 18285 |
| Railways | 912 | 555 |
| Water | 2879 | 150 |
| Parks/green features | 15447 | 1587 |
| Emergency/medical facilities | 93 | 30 |

Official ONS code E08000035 and EPSG4326 outputs verified. Reprojected boundary
area is551.70km²; known Leeds Town Hall/Otley positions lie inside and Bradford
centre lies outside. Raw LiDAR CRS is EPSG27700. All six full-borough sources,
processed-source hashes and CURRENT versioned MVT build recipe hashes match.
There are2034 current-version MVT files. Spatial-index source hashes and generator
recipe fingerprint match current inputs. Raw OSM, ONS, EA cache-file hashes match
recorded processing provenance. All5 raw Historic England page hashes were also
checked independently; output hash and2369 unique valid borough listing points
match provenance. EA planning layer has2409 valid unique clipped features and
completed3758-source pagination metadata, distinct from simulated flooding.

All179 PNG terrain tiles are actual256×256 RGB. TerrainRGB decoded range is
6.9–368.2m, non-flat and plausible. Independent positional comparison to raw
borough DTM (metres, Ordnance Datum Newlyn):

| Place | Decoded tile | Raw DTM |
| --- | ---: | ---: |
| Leeds Town Hall |41.3m|41.4m|
| Horsforth |140.3m|140.7m|
| Otley |61.2m|61.3m|

Public building height provenance distribution after dedup:30918 DSM−DTM point
estimates,3462 default estimates,1957 levels-derived estimates,51 OSM height tags.
Each estimated flag/source/measurement disclaimer is consistent. Ground/surface
samples are source-labelled where present; missing values are not invented zero.
Town Hall source ID `osm/way/27779500` is spatially aligned around
−1.5497/53.8003 and retains20m crowdsourced OSM height, not independently surveyed.
These checks do not establish dataset completeness, survey currency or forecasting
fitness. Borough terrain is downsampled approximately33×28m; centre point LiDAR
sampling is approximately5.86m, not delivery of native1m city models.

## Independently executed Node evidence

`tests/leeds-foundation.test.ts`:7 initial cases passed, followed by a new valid
large-tile regression (8 owned cases total). Root reports the integrated91Node
suite passed against the corrected source. No GIS geometry audit was repeated
after transport-only changes.

- Tile route rejects unsupported layers, traversal/non-numeric/negative coordinates,
  out-of-range zoom/XYZ and malformed versions; missing bounded tiles return204.
- Decode actual MVT response, verify content/source headers, Town Hall ID/height
  and geometry, and real Otley buildings/roads OUTSIDE the original centre AOI.
- All240 indexed road source identities/coordinates exactly match acquired public
  source geometry; both actual hospital identities/positions match source hospital
  features. Synthetic utilities have no fabricated factual source identity.
- A response sector with no river-buffer footprint rejects direct flooding without
  mutation, cannot acquire propagated flood after3ticks, and has no flood overlay.
- Forged hospital identifiers fail engine preconditions with no domain mutation;
  a valid exact-source hospital dispatch works. Synthetic actions cannot impersonate
  factual assets. The additional forged-road regression also passed independently: forged mapped-road source IDs cannot mutate road state and exact-source clearance is accepted.
- All5 policies include geographic observations before proposals. Source-requiring
  actions retain exact current references, map overlays carry real geometry plus
  explicit simulated-operations flags, and reset preserves geographic data version.
- Segment/polygon crossing detects roads whose endpoints are outside the polygon,
  excludes unrelated roads and treats boundary points coherently.

Root owns full-project test/typecheck/build integration. Earlier reported83Node
checks preceded the7 independent Leeds cases and later data-owner regression tests;
final total must be recorded from the actual final suite, not inferred here.

## Browser status and detected renderer defects

Three real Leeds cases are authored in `tests/leeds-map.spec.ts`, alongside the
preserved9 lab/V2 browser cases. They require actual MapLibre canvas readiness,
successful local versioned worker/MVT/terrain responses, meaningful ground elevation
(>10m, not false flat0), camera rotate/zoom/tilt/boundary framing, keyboard building
selection with source/height details, terrain/building toggles, actual EA planning
fetch with2409features, synthetic scenario/AI integration, source attribution,
no external basemap requests, no console/page errors and390px overflow/screenshot
checks. Ready=true alone cannot pass these assertions.

Root preflight found two HIGH renderer defects: the package worker initially404ed,
and new URL(template).href encoded XYZ braces to%7B...%7D so literal unexpanded
vector/terrain URLs404ed despite the map load event. Root assigned worker-copy,
URL-template and error-readiness corrections. QA's real-renderer case failed on
those affected builds; remaining cases were stopped to avoid repeated known failures.

The corrected worker/template build still failed actual readiness. All6 original
lab regression cases passed first; the first Leeds case failed with ready=false
and meaningful38.4m ground elevation. A12s independent debug showed no HTTP404,
console or page error, but a generic map-layer alert. QA then attached a temporary
error listener to the browser's existing Map instance and used its public style
reload solely for diagnosis, without editing application code or canonical state.
Actual MapLibre events showed every vector source failing protobuf parse, e.g.
parks/14/8121/5275 on current version27a57525065d658c.

A real HTTP byte check established a third HIGH integration defect: the server
returned200 with76112 gzip bytes beginning31,139,8 but NO Content-Encoding header,
for both identity and gzip Accept-Encoding. Those bytes manually gunzip to182385
protobuf bytes. Direct handler tests had seen its explicit encoding header, which
was lost at the Next HTTP boundary; therefore their passing decode was insufficient
to certify real delivery. Terrain works; vector delivery is the remaining cause.
Root was notified to serve decoded cached protobuf and let HTTP compression occur
once at the framework boundary. QA tests now require directly decodable route bytes
and independently decode a real current-version HTTP response in the browser suite.
The corrected decoded-protobuf route passed the direct response regression and
actual production HTTP decode; client delivery=mvt1 invalidates previously cached
bad transport responses without changing data identities. The actual-renderer
case passed independently, followed by a full12/12 browser gate in1.2minutes.
All9 preserved lab/V2 cases and3 actual Leeds cases passed. Readiness observations
were5019ms,4406ms and3192ms on this local host. These are single-run observations,
not FPS, stress or cross-device performance benchmarks.

The building case also passed actual keyboard and pointer selection, displayed
source/height provenance, and verified changed map pixels when buildings are
hidden. Terrain toggles show off versus meaningful elevation. EA and Historic
England UI fetches returned200 and actual production datasets contained2409 and
2369 features, with visible source credits. A Chromium inspector-cache eviction
while reading the large EA response was a QA harness limitation: corrected the
test to observe the real UI response/loading state and read the same production
bytes via APIRequestContext, without mocking/replacing assets. Its focused case
then passed, followed by the full12-case pass.

Actual production images were opened with view_image: dense pitched centre
extrusions and aligned mapped streets; visible/hidden campus building comparison;
whole-borough boundary; mobile cascade command centre. Preserved images:
`docs/screenshots/leeds-production-initial.png`,
`leeds-production-borough.png`, `leeds-production-mobile.png`,
`leeds-production-buildings-visible.png`, `leeds-production-buildings-hidden.png`.
No screenshot is presented as photorealistic or surveyed height evidence.

Two MEDIUM issues were then reported and accepted for bounded correction:
(1) the genuine existing buildings/11/1015/659 tile decodes to11,560,515bytes,
above the arbitrary8MiB transport cap; exactly1 of2034 current tiles exceeded it.
Root changed the cap to16MiB; the real large-tile direct-handler regression passed.
Final focused production HTTP verification remains pending.
(2) the Leeds boundary fit reaches zoom9.9, below native vector minzoom10, leaving
only outline/hospital overlays. Root assigned an honest source-derived generalized
major-road/water/park/rail overview below zoom10, preserving whole-boundary fit.
This has not yet received final independent visual verification.

The tightly centred default mobile camera also leaves much of both cascade
sectors outside the current frame. Existing Centre detail frames the study area;
QA authored a focused follow-up using that real control and flood-fill on/off
pixel captures so actual footprint alignment can be visually inspected. This
follow-up and final overview screenshots remain pending at this checkpoint.

The catalogue originally selected first500named borough buildings while UI wording
called it centre-limited. Reported MEDIUM; root assigned truthful bounded-borough
catalogue wording. Town Hall is present in real MVT, but absent the bounded keyboard
catalogue; the alternative still selects genuine source features. This is a bounded
catalogue, not exhaustive Leeds place search.

## Recommendations and improvement proposals

| Priority | Problem | Proposed solution | Benefit | Complexity | Dependencies | Risks |
| --- | --- | --- | --- | --- | --- | --- |
| High acceptance gate | A load event can occur while tile assets fail | Retain successful-worker/MVT/terrain/no404/nonzero-elevation/browser gate | Prevents false completion based on a blank canvas or flat0 | Small | Correct production worker/template build | Numeric height alone is insufficient; retain screenshots and sources |
| Medium, corrected pending final gate | Second AOI clip created identical geometry | Post-clip normalized-geometry dedup preserving alternate source IDs | Clean fallback/export data without attribution loss | Small | Data pipeline output/manifests | Never dedup distinct adjacent footprints merely by proximity |
| Medium, assigned | Bounded full-borough catalogue was described as centre-only | Accurate catalogue coverage text; optionally rank landmark/centre features later | Trustworthy keyboard alternative and easier demonstrations | Small | Frontend wording; optional catalogue recipe | Do not imply exhaustive search or surveyed heights |
| Medium future | Downsampled borough terrain and DSM sampling limit vertical fidelity | Optional bounded higher-resolution centre tiles with visible resolution/vintage | Better close-up alignment without national downloads | Medium | Measured need, local storage/performance budget | More memory/tiles and misleading precision if labels are lost |
| Experimental | Synthetic corridor aggregates are not a navigable emergency route graph | Separately design/test explicit mapped-road connectivity, turn restrictions and travel assumptions | More geographically meaningful dispatch/access | High | New agreed contracts, validated road tags, reproducible routing QA | Missing OSM access tags and synthetic capacities cannot establish real emergency suitability |

## Historical acceptance recommendation at checkpoint

GIS data/source/geometry/terrain and full12-case actual production browser gates
pass.91Node integration checks support the bounded geographic simulation model.
Complete the final focused overview, large HTTP tile and framed flood-footprint
verification before recommending final visual/mission acceptance.
No statement of photorealism, real utility-network truth, live traffic/flood data,
calibrated emergency decisions or broad WCAG compliance is justified.
