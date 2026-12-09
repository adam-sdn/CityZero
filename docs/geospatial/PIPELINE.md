# Leeds reproducible geographic ingestion

Updated 2026-12-07. Owner: simulation-engineer; runtime integration and acceptance:
Chief Engineering Orchestrator. No API key, paid download or external deployment.

## Inputs and provenance

- **Official borough boundary:** ONS Local Authority Districts December 2025 BFE,
  code `E08000035`. The pipeline queries only Leeds and preserves the original code.
  [ONS service](https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_DEC_2025_Boundaries_UK_BFE/FeatureServer/0).
  Source British National Grid, requested GeoJSON WGS84. Full metropolitan district,
  not an approximation, postcode area or city-centre bounding box. Contains ONS/OS
  intellectual property under OGL v3.0; preserve the manifest attribution.
- **OpenStreetMap regional extract:**
  [Geofabrik West Yorkshire, 2026-12-05](https://download.geofabrik.de/europe/united-kingdom/england/west-yorkshire/west-yorkshire-261205.osm.pbf).
  54,694,016 bytes, SHA256
  `d096da23a711afb09f91669f4e4b6c444dd2709bc5da1e482233ec51da01a1a0`.
  ODbL 1.0; attribution to OpenStreetMap contributors and link to
  [licence](https://www.openstreetmap.org/copyright). Heights and other original
  tags are retained instead of assuming a reduced shapefile export contains them.
- **Terrain and surface:** Environment Agency 2022 1m composites, source
  EPSG:27700 and elevation metres relative to Ordnance Datum Newlyn. Bounded WCS
  requests fetch a 1024-square borough DTM and 1024-square centre DTM/DSM. Native
  1m does **not** mean delivered terrain has 1m resolution: these bounded display
  inputs are explicitly downsampled. Centre sampling spacing is 5.859375m.
  Sources: [DTM metadata](https://www.data.gov.uk/dataset/01b3ee39-da3f-47b6-83da-dc98e73a461f/lidar-composite-digital-terrain-model-dtm-1m)
  and [DSM metadata](https://www.data.gov.uk/dataset/cf3f1137-c12b-44a1-a835-e80fe4a60b92/lidar-composite-digital-surface-model-dsm-1m).
  Composite surveys span June 2000 to April 2022; dataset metadata says annual
  updates, not annual resurvey of every building. Source OGL v3.0 and EA attribution.
- **Official planning flood risk:**
  [EA Flood Map for Planning Flood Zones](https://environment.data.gov.uk/dataset/04532375-a198-476e-985e-0579a0a11b47),
  OGL v3.0. Bounded OGC Features query returns 3,758 unique bbox matches in four
  pages; polygon clipping retains 2,409 borough-intersecting features. Attributes
  `flood_zone` (`FZ2`/`FZ3`), `flood_source` and `origin` remain identifiable.
  These zones ignore flood defences and describe planning risk, not live inundation,
  individual-property risk or a simulation forecast. Keep their layer separate.

The architect's source research covers wider alternatives. No council utility
network, surveyed building model or photorealistic reconstruction is claimed here.
OSM-derived databases remain identifiable under ODbL; ONS and EA layers remain
separate OGL resources. Do not remove source-specific licence notices when tiling.

## Run and resume

From the repository root in PowerShell:

```powershell
python -m venv .venv-geospatial
.\.venv-geospatial\Scripts\python.exe -m pip install -r scripts/geospatial/requirements.txt
.\.venv-geospatial\Scripts\python.exe scripts/geospatial/ingest.py
.\.venv-geospatial\Scripts\python.exe scripts/geospatial/validate.py
```

For completed vector intermediates, resume a failed later download with
`ingest.py --skip-vectors`; it recovers existing counts and does not rerun the PBF
import. `--skip-flood` and `--skip-terrain` retain existing manifest stages. Raw
responses are cache-first. To refresh a dataset deliberately, use a new dated
input/cache location and preserve the prior manifest; never blindly delete user data.

Requests use HTTPS, reject unreviewed redirects, stream with byte limits and have
timeouts. WCS queries request bounded coverage, not national files. The source
Geofabrik `latest` redirect was reviewed by root and replaced with its dated HTTPS
target. Downloads record SHA256, source URL and processing operations.

The first flood attempt used an unsupported `offset` parameter. The service
repeated the first page; the bounded guard correctly stopped without claiming
completion. Fixed pagination follows the service's `rel=next` / `startIndex` URL,
rejects repeated pages and checks unique retrieved count against `numberMatched`.
Old repeated cache pages are not used for the final result and were not deleted.

## Processing and outputs

1. Verify ONS identity, one valid polygon and expected coordinate reference.
2. Read the regional PBF with osmium, reconstruct relation/way polygons and retain
   source object type/ID. Select roads, railway tracks, waterways, green areas,
   buildings and emergency/medical facilities.
3. Repair invalid geometry with Shapely `make_valid`; clip to the exact borough;
   discard empty or layer-incompatible intersection artefacts. Collapse identical
   normalized geometry per layer, preserving alternative source IDs.
4. Publish full borough WGS84 GeoJSON under ignored
   `data/geospatial/processed/`. Public detailed GeoJSON is clipped again to
   `[-1.58,53.775,-1.50,53.825]`, explicitly labelled a city-centre AOI.
5. Prefer original OSM height tags. Otherwise estimate from levels times 3m,
   then centre DSM-minus-DTM point difference, then a labelled 9m fallback.
   DSM includes trees and other objects: that point difference is an estimate,
   not a surveyed building measurement. Original OSM height provenance is also
   not independently verified as surveyed. Heights are relative extrusion heights.
6. Encode real DTM elevations as 256px TerrainRGB PNGs, zooms 8–13, under
   `public/geospatial/terrain/{z}/{x}/{y}.png`. Mapbox decoding is
   `-10000 + (R*65536 + G*256 + B)*0.1` metres. Resampling is bilinear. Source
   nodata outside the bounded coverage is filled for edge tile continuity; use
   manifest `bounds` to restrict intended coverage. This is not worldwide terrain.
7. Publish manifest/source hashes and processing log. Successful vectors persist
   statistics before later stages, allowing resumability.

| Layer | Full borough features | Public centre detail features |
| --- | ---: | ---: |
| Buildings | 308,479 | 36,388 |
| Roads | 83,997 | 18,285 |
| Railways | 912 | 555 |
| Water | 2,879 | 150 |
| Parks/green areas | 15,447 | 1,587 |
| Emergency/medical facilities | 93 | 30 |

The borough boundary, 2,409 official flood-risk features and 179 terrain tiles
cover the borough. Root owns optional borough vector tile publication from the
full local intermediates; these centre GeoJSON counts must never be described as
all Leeds buildings. Root separately owns heritage acquisition and operational
context generation; those files are not overwritten by this script.

## Frontend and simulation contracts

Manifest: `bounds`, `detail_bounds`, `boundary`, `layers`, `terrain`, `sources`,
`attributions`, `limitations`. Per vector layer: `count` (public centre count),
`borough_features`, `public_detail_features` and bytes. Terrain includes `tiles`,
`tileSize:256`, `encoding:'mapbox'`, `minzoom`, `maxzoom`, `bounds` and attribution.

Every OSM feature uses `id = source_id = osm/{node|way|relation}/{original id}`;
properties include `source`, `osm_id`, `osm_type`, `source_layer`, `licence`, `name`,
`kind`, original useful tags and `verified_geography:true`. The latter means
source-grounded geography, **not** independently surveyed accuracy.

Buildings: `height_m`, `height_source` (`osm_height`, `osm_levels_estimate`,
`dsm_dtm_estimate`, `default_estimate`), `height_is_estimated`, `levels`,
`height_measurement_status`, `ground_elevation_m`, `ground_elevation_source`,
`surface_elevation_m`, `surface_elevation_source`. Unknown elevation is `null`,
never fabricated zero. Height-source fields distinguish all approximations.

Roads preserve `highway`; railway features preserve `railway`. Facilities are
original source points or representative interior points of mapped footprints,
labelled with `geometry_derivation`. Incident overlays and utility topology are
separate synthetic simulation resources; never overwrite factual source properties.

## Verification and limits

`validate.py` checks actual outputs: official identity, nonempty valid geometries,
borough/AOI containment, unique IDs, height provenance, nonempty layers, 256px RGB
terrain encoding and non-flat plausible elevations. Browser terrain alignment,
camera controls, map selection, toggles, performance and incident integration are
independent QA gates, not proven by these file checks.

The initial process was interrupted after writing vectors but before final log
publication. Its detailed invalid-repair/duplicate counts were not retained.
Resume recovered exact feature counts from completed files and records that limit
instead of inventing repair totals. Current pipeline persists those statistics
before later network operations. Source layers are incomplete snapshots, not a
complete inventory of every Leeds asset. No production readiness is implied.

## L1-DATA02 correction: post-clip deduplication

Independent QA found two distinct OSM building footprints became geometrically
identical when clipped to the detail AOI east edge. The pipeline now normalizes
and deduplicates again after that clipping stage, preserves all original object
identities in sorted `duplicate_source_ids`, and selects a deterministic canonical
ID. Existing public layers were checked and repaired from completed outputs only:
one building duplicate removed (36,389 to 36,388); other OSM detail layers had none.
Borough source intermediates, borough vector tiles and operational-index inputs
were unchanged. `test_ingest.py` covers clipping-created duplicates, alias retention,
input-order independence and idempotency. `validate.py` now rejects duplicate
normalized geometries in actual output assets.


## Borough overview and tile transport

After core ingestion run the source-derived low-zoom overview and tile builders:

```powershell
.\.venv-geospatial\Scripts\python.exe scripts/geospatial/build_overview.py
npm run geo:tiles
```

Overview uses major classified roads, waterways, rail and parks over2ha, with25m
projected topology-preserving simplification, a final exact boundary clip and
normalized deduplication preserving alternate source IDs. It is generalised real
OSM geography for zooms below10, not a synthetic substitute for missing streets.
At zoom10 detailed borough MVT takes over. overview-provenance.json records all
source/recipe hashes, fields, counts and limits. Native building extrusions begin
at zoom12. The bounded borough catalogue is not exhaustive place search.

Tile files are emitted as gzip-compressed, source/recipe-versioned assets under
`public/geospatial/tiles/{data_version}/`. They are deployable with Git-based
Vercel builds; this is intentional because ignored local-only `data/` files are
not present in a clean deployment. Static responses must use
`Content-Type: application/vnd.mapbox-vector-tile` and
`Content-Encoding: gzip` so browsers decode the protobuf bytes. The manifest uses
versioned URLs and the source hashes and ODbL attribution remain alongside it.
The bounded API route remains available for local compatibility, but the map no
longer depends on function filesystem tracing or absent ignored files. MapLibre
worker resources are local, version-paired, BSD-licenced and prepared by
postinstall/prebuild/predev. Do not infer actual map success from HTTP200 alone;
retain real-renderer, actual HTTP decode, terrain and screenshot acceptance tests.
MapLibre worker resources are local, version-paired, BSD-licenced and prepared by
postinstall/prebuild/predev. Do not infer actual map success from HTTP200 alone;
retain real-renderer, actual HTTPdecode, terrain and screenshot acceptance tests.
