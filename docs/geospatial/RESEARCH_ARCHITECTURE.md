# L1 research: Leeds geography, sources and integration architecture

Date checked: 2026-12-06. Owner: systems architect. Status: research and proposed
contracts for orchestrator integration; not acceptance of a completed digital twin.
Only this report is owned by this task. No production files, raw datasets, shared
contracts, manifests or geospatial scripts were changed.

## Intended geographical coverage

Use **Leeds metropolitan district, GSS code E08000035**, as the authoritative
administrative coverage. It is not synonymous with Leeds city centre, a postcode
area, a built-up-area polygon or the Geofabrik West Yorkshire extract. ONS identifies
this code as Leeds metropolitan district. [ONS area profile](https://www.ons.gov.uk/explore-local-statistics/areas/E08000035-leeds)

The December 2025 full-resolution ONS boundary query was actually requested during
this research and returned exactly one Polygon with `LAD25CD=E08000035` and
`LAD25NM=Leeds`, containing 11,966 vertices. Its WGS84 bounds were:

```text
west=-1.80042422664219 south=53.6989837098924
east=-1.2903553375559 north=53.9458881871319
```

Retain the complete polygon for clipping/coverage verification. A bbox includes
neighbouring authorities and is not a replacement for polygon clipping. A separate
city-centre detail extent may be used for initial high-resolution loading, but the
map must show that extent and label which layers cover the whole borough. The user
did not authorise silently claiming centre-only data as complete Leeds coverage.

## Original-source and API verification

The following are original publisher documentation or services, opened directly,
not conclusions based only on search snippets. Public REST metadata/query checks
used Python standard-library `urllib` in a network-authorised process after the
sandbox could not resolve hosts. Only small JSON responses were read into memory.
No national/regional dataset was downloaded by this task.

### 1. Authoritative ONS boundary; OS Boundary-Line alternative

- **Source:** [ONS December 2025 boundary FeatureServer](https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_DEC_2025_Boundaries_UK_BFE/FeatureServer), layer `0`; [layer metadata](https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_DEC_2025_Boundaries_UK_BFE/FeatureServer/0?f=pjson).
- **Acquisition:** query `where=LAD25CD='E08000035'`, `outFields=LAD25CD,LAD25NM`,
  `outSR=4326`, `f=geojson`. The filtered request was verified to return one feature.
  Save response bytes, query, retrieval time and SHA-256 in the ingestion manifest.
- **Coverage/format:** full-resolution December 2025 administrative geometry;
  source CRS EPSG:27700, query output GeoJSON WGS84. Source metadata describes BFE
  as extent-of-realm, not a simplified city-centre outline.
- **Currency:** boundary reference date December 2025; ArcGIS item metadata
  `modified=1777451775000`, or 2026-04-29 08:36:15 UTC. Metadata edit time must not
  be presented as a new statutory boundary date.
- **Licence:** OGL v3, with ONS source credit and OS Crown/database-right credit.
  Use the original licence page's complete prescribed attribution in the manifest
  and attribution UI. [ONS geographical licences](https://www.ons.gov.uk/methodology/geography/licences)
- **Quality/limits:** administrative geography, not a terrain/flood/utility model;
  preserve release vintage and original code. Validate geometry before clipping.
- **Alternative:** [OS Boundary-Line](https://www.ordnancesurvey.co.uk/products/boundary-line)
  is a GB administrative/electoral product updated twice yearly, with Shapefile,
  GeoPackage, GML and other exports. Public OS API reported version `2026-10`, but
  only `GB` downloadable coverage; prefer the small ONS feature query for this run.

Reproducible filtered query:

```text
https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_DEC_2025_Boundaries_UK_BFE/FeatureServer/0/query?where=LAD25CD%3D%27E08000035%27&outFields=LAD25CD%2CLAD25NM&outSR=4326&f=geojson
```

### 2. OS OpenData: contextual geography and useful alternatives

[OS's OpenData overview](https://www.ordnancesurvey.co.uk/products/open-data)
identifies GB datasets released under OGL, covering buildings, transport,
greenspace, water and boundaries. Do not confuse these with premium MasterMap,
OS Terrain 5 or a paid map API. Public download metadata was actually inspected:

| Product | Verified version / available area | Coverage, format and practical use | Missing attributes / limitations |
| --- | --- | --- | --- |
| [OS OpenMap – Local](https://www.ordnancesurvey.co.uk/products/os-open-map-local) | `2026-10`; `SE` regional tile supported | 1:10,000 contextual mapping; vector building outlines, roads, rail and functional-site context; GML/Shapefile regional downloads | Generalised context, not surveyed 3D building models. Do not assume complete heights, floor levels or navigable-road restrictions |
| [OS Open Roads](https://www.ordnancesurvey.co.uk/products/os-open-roads) | `2026-10`; API lists `GB` only | Simplified classified/unclassified link-node road network; Shapefile/GML/GeoPackage/vector tiles | Not the premium turn-restriction/operational routing network; centreline geometry is not carriageway surface or current traffic |
| [OS Open Rivers](https://www.ordnancesurvey.co.uk/products/os-open-rivers) | `2026-10`; API lists `GB` only | Simplified watercourse connectivity; vector exports | Not channel bathymetry, river stage, flood extent or a hydraulic solver |
| [OS Open Greenspace](https://www.ordnancesurvey.co.uk/products/os-open-greenspace) | `2026-10`; `SE` supported | Publicly accessible greenspace classification and access/extent; vector exports | Does not establish every private green area or its live opening/access state |

OS publishes OpenMap Local/Roads/Rivers/Greenspace on a biannual schedule; retain
the actual downloaded release rather than inferring freshness from that schedule.
[Publisher refresh schedule](https://docs.os.uk/os-downloads/resources/product-resources/product-refresh-dates)

Working public discovery endpoints (no API key was used for these requests):

```text
https://api.os.uk/downloads/v1/products/OpenMapLocal
https://api.os.uk/downloads/v1/products/OpenMapLocal/downloads?area=SE
https://api.os.uk/downloads/v1/products/OpenGreenspace/downloads?area=SE
```

For OpenMap Local `SE`, the actual metadata offered `opmplc_essh_se.zip`,
117,580,266 bytes, MD5 `040bbea5a91aebbfec3b4ac43c9ae3cc`. GML was 121,602,154
bytes and colour GeoTIFF 741,240,081 bytes. None was downloaded by this task.
Select one vector regional source if needed; avoid the large raster/GB download
when current OSM regional data already meets the same display requirement.
[Downloads API specification](https://docs.os.uk/os-apis/accessing-os-apis/os-downloads-api/technical-specification/download-an-opendata-product)

### 3. Leeds City Council / Data Mill North

The council explicitly links Data Mill North and Leeds Observatory as distinct
sources. Its reuse page distinguishes OGL releases from a smaller set restricted
to noncommercial reuse; **the portal itself does not grant one universal licence**.
Capture each dataset/resource's licence before distributing it.
[Council open-data page](https://www.leeds.gov.uk/opendata),
[council reuse terms](https://www.leeds.gov.uk/opendata/terms-and-licences)

One concrete spatial candidate was opened directly:
[West Yorkshire Mapping](https://datamillnorth.org/dataset/west-yorkshire-mapping-2gwx1).
It offers OSM-derived GeoJSON split into buildings, amenities, land use, leisure,
natural features, railways, roads and waterways, including a Leeds directory at
`github.com/odileeds/west-yorkshire-mapping/tree/master/data/leeds`. The item declares
ODbL and a last update of **26 January 2018**. Its description simultaneously says
daily generation and warns that publication may be one-off. Treat the recorded
resource/date and actual file history as authoritative evidence; do not call this
a current live city feed. Prefer a freshly pinned regional OSM extract.

Other catalogue search results suggest hospital locations and outdoor recreation
CSV resources, but direct search requests returned HTTP 403 during verification.
Their exact resource licences, coordinate fields and currency remain unverified;
they are candidates, not acquired/accepted layers. A recent homepage update is not
proof that every underlying council dataset is current.

Council infrastructure unavailable in verified resources—especially detailed power,
water and emergency capacity—must remain explicitly synthetic. Do not scrape
addresses into a claimed operational utility network.

### 4. Leeds Observatory

The [original homepage](https://observatory.leeds.gov.uk/) describes demographic and
economic indicators, ward/local-area profiles and guidance maps. The
[Data Explorer](https://observatory.leeds.gov.uk/data-catalog-explorer/) supports
indicator downloads for tables/charts, but its client-rendered catalogue did not
expose a verified uniform GIS download/API contract in the readable response.

- **Coverage:** Leeds, wards and other reporting geographies; choose the exact
  geography/vintage corresponding to each indicator.
- **Currency/licence:** source-specific reporting dates and upstream terms; no
  universal update schedule or redistribution licence was verified for all indicators.
- **Formats:** downloadable statistical tables are documented; this investigation
  did not verify a particular CSV endpoint or building/road/DEM source there.
- **Quality/missing attributes:** appropriate for contextual statistics, not an
  engineering asset inventory, surveyed terrain or building-height authority.
- **Integration:** use source geographic codes and observation dates for optional
  contextual enrichment, never silently substitute simulated population/capacity
  figures with unrelated reporting-area totals. Preserve null/unavailable values.

### 5. Historic England: actual protected heritage, not general buildings

The [publisher data page](https://historicengland.org.uk/listing/the-list/data-downloads/)
offered listed-building point and polygon resources marked updated **2 December
2026** when opened. The [government API catalogue](https://www.api.gov.uk/he/national-heritage-list-for-england-nhle/)
describes daily updates, England coverage and British National Grid coordinates.

Verified live endpoint:

```text
https://services-eu1.arcgis.com/ZOdPfBS3aqqDYPUQ/arcgis/rest/services/National_Heritage_List_for_England_NHLE_v02_VIEW/FeatureServer
```

Direct service/layer JSON checks found:

- Layer `0`: Listed Building points, `esriGeometryMultipoint`.
- Layer `3`: Listed Building polygons, `esriGeometryPolygon`.
- Layer query maximum: 2,000 records each. Page through IDs/offsets and assert the
  returned count rather than assuming a single request is complete.
- Stable heritage identity: `ListEntry`; fields include `Name`, `Grade`, `ListDate`,
  `AmendDate`, `CaptureScale`, `hyperlink`, `NGR`, `Easting`, `Northing`; polygon
  layer also has `area_ha`. Retain source ID, not only ArcGIS `OBJECTID`.
- Query with a Leeds extent/polygon, request output EPSG:4326, then exact-clip locally.
  Points may require flattening multipoints while retaining the parent listing ID.

This is not all building stock, nor a source of heights. The publisher's metadata
limits polygon availability to listings/new substantive amendments since 4 April
2011; polygons usually identify principal buildings, not complete curtilage.
[Original metadata document](https://www.arcgis.com/sharing/rest/content/items/767f279327a24845bf47dfe5eae9862b/info/metadata/metadata.xml?format=default&output=html)

OGL v3 permits commercial and noncommercial use with required Historic England and
OS spatial-data credits; preserve the publisher's exact attribution wording,
retrieval date and warranty limits. Do not reuse logos/photos as if included in
the spatial-data licence. [Publisher terms](https://historicengland.org.uk/terms/website-terms-conditions/open-data-hub/)

### 6. OSM / Geofabrik and Environment Agency handoff

The simulation engineer owns their detailed acquisition research. These direct
source checks establish the architectural integration boundary:

- [OSM copyright/licensing](https://www.openstreetmap.org/copyright) requires visible
  attribution and ODbL notice. Modified databases have share-alike obligations;
  do not describe OSM as public-domain or assume public tile servers are an
  unrestricted production delivery service.
- [Geofabrik West Yorkshire](https://download.geofabrik.de/europe/united-kingdom/england/west-yorkshire.html)
  supplied a regional PBF listing around 52.1 MB and Shapefile/GeoPackage options
  around 90–94 MB at research time, with dated snapshots/checksums. Pin an actual
  snapshot/checksum rather than mutable `latest`. Preserve OSM element type+ID and
  tags; regional free export schemas may omit useful raw tags such as heights.
  PBF covers the surrounding county, not only Leeds; clip to the ONS polygon.
- The [Environment Agency survey portal](https://environment.data.gov.uk/survey)
  was reachable but client-rendered; no claim of a downloaded LiDAR tile follows
  from opening that page. DTM, DSM, survey dates, vertical datum, missing tiles,
  licences and actual terrain conversion are simulation-owner acceptance evidence.
- Flood-risk products and simulated incident inundation are different layers:
  record official product/scenario/probability/vintage separately from synthetic
  simulation time/severity. Do not style a synthetic flood as an EA warning or
  claim a planning flood zone is a real-time prediction.

## Minimal proposed data and interface contracts

This is an architecture proposal for root integration, not a second implementation
schema. Agree final field names with the pipeline, map and simulation owners before
parallel consumers hardcode them.

### Layer manifest

One versioned JSON manifest should describe local assets, coverage and provenance:

```typescript
interface LayerManifest {
  schemaVersion: "1";
  boundary: { code: "E08000035"; name: "Leeds"; vintage: string; path: string };
  layers: Array<{
    id: string; path: string; format: "geojson" | "vector-tiles" | "raster-dem";
    sourceId: string; sourceUrl: string; sourceVersion: string | null;
    retrievedAt: string; sha256: string; licenseId: string; attribution: string;
    originalCrs: string; outputCrs: string;
    coverage: "leeds-borough" | "city-centre-detail" | "partial";
    bounds: [number, number, number, number];
    featureCount?: number; missingAttributes: string[];
    derivation: string[];
  }>;
}
```

Raw downloads remain in ignored local storage; only bounded processed assets,
scripts, source manifests and checksums belong in Git. Do not commit API keys or
entire national extracts. Keep OSM/OS/EA/heritage source layers identifiable; a
single opaque merged file obscures licence, update and quality differences.

### Feature identity and heights

Keep global source identity, e.g. `osm:way:123`, `os:building:<source-id>` or
`he:listed-building:<ListEntry>`, plus `sourceId`, original ID and source properties.
Derived fragments from clipping need deterministic suffixes and parent identity.
Distinct OSM nodes, ways and relations can share numeric IDs, so a number alone is
not a unique source key. Avoid nearest-building joins without distance/tie-break
rules, confidence and explicit unresolved matches.

Suggested building properties include `heightM`, `heightMethod`, `heightSourceId`,
`levels`, `groundElevationM`, `elevationDatum`, `heightConfidence`. Methods should
distinguish source-tagged heights, levels-derived estimates, LiDAR-derived surface
differences and a documented fallback. Preserve original strings/units. Reject or
flag invalid negative/nonfinite values; do not turn missing height into a surveyed
measurement. DSM minus DTM is a surface estimate affected by roofs/trees and survey
date differences, not an automatically certified building height.

### Coordinates, terrain and rendering

- Process clipping, distance, raster sampling and deduplication in a suitable
  projected CRS, normally EPSG:27700 for these UK sources. Export GeoJSON positions
  as `[longitude, latitude]` EPSG:4326; never pass OS easting/northing directly to
  MapLibre or treat metres as degrees. Keep the vertical datum separate from CRS.
- Real GeoTIFF elevation must be resampled into correctly encoded DEM tiles for
  MapLibre; a TIFF URL or a coloured hillshade does not prove functioning terrain.
  Use explicit tile bounds, encoding, zoom range, tile size and nodata handling.
  [MapLibre raster DEM source specification](https://maplibre.org/maplibre-style-spec/sources/#raster-dem)
- Polygon footprints can use `fill-extrusion` with per-feature heights. Verify
  terrain-relative base/roof alignment in the installed MapLibre version; do not
  double-add absolute DTM elevation to terrain-relative extrusions. Simple
  extrusions are not photorealistic 3D models.
  [MapLibre extrusion specification](https://maplibre.org/maplibre-style-spec/layers/#fill-extrusion)
- Start with independent bounded GeoJSON sources. Move dense borough buildings to
  vector tiles when measured payload/rendering cost requires it; do not load a full
  high-resolution national source into a client component. Preserve stable IDs for
  selection across tile fragments and style reloads.

### Geography versus simulation

Do not rewrite all accepted deterministic domain contracts to contain MapLibre
objects. Add a separate geography context/link adapter that maps existing simulation
entity IDs to verified geographic feature IDs and WGS84 geometry. Keep source
fact, estimate and synthetic fields distinguishable in data and information panels.

| Category | Examples | Required label/semantics |
| --- | --- | --- |
| Verified source geography | Imported footprint/road geometry, mapped hospital identity | Publisher, source date and original ID; positional quality not overstated |
| Derived estimate | Levels-based building height, sampled ground elevation | Formula/source, units/datum, null/uncertainty and estimated label |
| Synthetic operational data | Utility connections/capacity, resource units, incident water level, road capacity | Demonstration model; no claimed council/utility/operator endorsement |

Flood intersection and road closures must reference actual imported road geometry;
an orange line drawn on the old fictional SVG network is insufficient. Emergency
facility placement must come from a verified mapped facility match, while bed counts
and dispatchable units remain synthetic unless separately sourced. Local AI receives
a small immutable geography context (feature IDs, spatial membership/access and
relevant flood intersection), not the entire GIS payload or direct authority to
modify source features. The engine retains validation and state mutation authority.

### Concrete adapter handoff for the existing scenario lab

Keep the accepted schematic available as an explicitly synthetic scenario lab. In
Leeds mode, a proposed pure `buildGeographicContext(state, spatialLayerData)` adapter
can preserve old simulation IDs while deriving stable geographic links. It must
receive a validated, pinned layer manifest and distinguish unavailable geography
from a verified absence of hazards or facilities.

- Synthetic response sectors are not official Leeds wards. Clip their polygons to
  the official borough, document their anchor/construction rule, and label them as
  simulation sectors in the interface. Do not rename the six old fictional
  districts as six real Leeds administrative districts.
- Derive `affectedRoadFeatureIds` from actual imported road segments intersecting
  the simulated geographic inundation extent. Midpoint-only membership can miss a
  road crossing a small flood; segment/polygon intersection is preferable. An entire
  response sector is not automatically the flood footprint. If a coarse sector
  hazard is used initially, label that approximation and use the same polygon in
  engine eligibility and rendered overlay.
- A legacy simulated road may be an explicit synthetic corridor aggregate linked
  to several source segment IDs. Its simulated capacity/closure status must not be
  presented as a verified operational measurement for each linked real road.
- Verified hospitals match imported hospital features by stable ID, kind and
  spatial membership; no same-kind match should silently place a fake hospital
  at an arbitrary coordinate. Synthetic utility/resource sites remain visibly
  distinct. Unmatched facilities are unresolved, not invented real assets.
- Feed small immutable per-sector facts to AI: affected source road IDs, relevant
  verified hospital IDs, hazard intersection, access/availability and coverage
  status, with manifest hash and simulation revision. Pass context explicitly at
  coordination time; do not let an AI agent import frontend geometry or mutate GIS.
- To make this meaningful integration, geography must affect proposal eligibility
  or prioritisation and be rechecked by the authoritative action path. A closure
  outside the simulated inundation or a dispatch to an unmatched/off-sector
  hospital should be rejected or explicitly mapped through a reviewed synthetic
  corridor contract. Merely decorating unchanged synthetic actions on a real map
  does not satisfy geographic grounding.
- Independent tests should use a known road crossing the hazard polygon, a nearby
  nonintersecting road, a verified hospital, an unresolved facility and unavailable
  layer coverage. Assert the proposed/validated source links change when the hazard
  moves, wrong links cannot be applied, and frontend overlays consume those exact
  accepted IDs without deriving contradictory geography independently.

This proposal needs coordinated API/AI/simulation agreement before implementation.
No shared contract or production file was changed by this research task.

## Reproducible pipeline and acceptance

1. Pin ONS boundary and selected source releases with URLs, licence, hashes and
   retrieval dates. Fail a layer build on missing provenance or unknown licence.
2. Read bounded regional/area-filtered inputs; verify count/pagination and checksums.
3. Reproject, repair invalid geometry with logged changes, exact-clip, deduplicate by
   source identity, and preserve parent identifiers and quality flags.
4. Derive explicitly labelled heights; sample actual DTM/DSM with nodata/date/datum
   checks. Export terrain tiles and local source-separated map layers.
5. Emit manifest, feature counts, bounds, missing-height percentage, repaired/dropped
   counts and processing version. A repeat from identical pinned inputs must produce
   stable feature IDs and equivalent output geometry/properties.
6. Validate full-borough boundary coverage separately from detail-layer completeness.
   Spot-check known Leeds buildings/roads against original source positions; check
   tile seams and terrain sampling; verify no silent synthetic coordinates remain.
7. Independently verify camera rotation/zoom, selection, layer controls, attribution,
   flood-risk distinction, geographically relevant simulation overlays, interaction
   responsiveness, keyboard/text alternatives and screenshot-based visual identity.

## Priorities, risks and improvement proposals

| Priority / proposal | Problem | Smallest useful solution | Benefit | Complexity / dependencies | Risks |
| --- | --- | --- | --- | --- | --- |
| High: provenance-first manifest | Rendered layers can hide coverage/licence/estimates | Versioned per-layer manifest, stable IDs and visible credits | Reproducible, honest map | Small–medium; every data owner and QA | Incorrect metadata gives false confidence; verify actual bytes not homepage dates |
| High: extent-aware loading | Whole borough and centre detail are easy to conflate | Full ONS mask plus explicit per-layer bounds/coverage and progressive loading | Correct coverage claims and responsive map | Medium; pipeline + frontend | Missing outskirts may appear complete unless interface discloses limited detail |
| High: genuine terrain evidence | A flat extrusion map can be misreported as LiDAR terrain | Real DEM conversion plus sampled-elevation/tile and visual checks | Meets terrain requirement with measurable evidence | Medium; simulation pipeline + MapLibre + QA | Datum errors, nodata seams, unavailable DSM tiles |
| Medium: geography adapter | Existing simulation geography is fictional | Explicit feature-ID links and fact/estimate/synthetic categories | Real spatial relevance without destabilising accepted engine | Medium; AI, simulation, frontend contract coordination | Arbitrary nearest-feature assignment may misplace incidents or facilities |
| Medium: source-separated update paths | One merged GIS database entangles update/licence obligations | Independent source assets and documented derived joins | Easier refreshes and licence review | Small–medium; pipeline owner | Over-separation must not duplicate entire feature payloads unnecessarily |

No data/service was purchased and no external deployment, GitHub push, large raw
download or paid integration occurred. This report does not claim that terrain,
building heights, council utility completeness or the interactive twin has already
been implemented or independently verified.
