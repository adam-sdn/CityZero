# L1-DATA — Leeds geographic ingestion

Date: 2026-12-07. Owner: simulation-engineer. Status: implemented and actual-artifact file validation passed; independent
browser/integration QA required.

## Achievements

- Acquired and verified the official ONS BFE Leeds `E08000035` full borough polygon.
- Installed free pinned GIS dependencies into ignored workspace `.venv-geospatial`.
- Processed root's actual dated Geofabrik regional PBF into full borough and
  explicitly bounded city-centre detail layers. Preserved OSM type/ID/tags, geometry
  provenance and tagged/estimated/unknown height distinctions.
- Downloaded actual EA 2022 composite DTM for borough, centre DTM and centre DSM
  through bounded 1024-square WCS requests. Generated **179 real TerrainRGB tiles**,
  zoom8–13, measured source terrain range **6.86–368.23m**.
- Downloaded all **3,758 unique** official EA FloodMap bbox matches across four
  proper `startIndex` pages; clipped to **2,409** borough risk features. Retained
  official zone attributes and distinguished planning risk from live incidents.
- Implemented reusable clipping, CRS normalization, geometry repair/deduplication,
  bounded HTTPS downloads, cache/resume, source hashes and manifest/processing logs.
- Delivered `docs/geospatial/PIPELINE.md` with exact reproduction, schemas,
  licences, source links, coverage distinctions and known limitations.

## Counts and ownership

Full borough: 308,479 buildings; 83,997 roads; 912 railways; 2,879 water features;
15,447 green-area features; 93 emergency/medical facilities. Centre public GeoJSON:
36,388 buildings; 18,285 roads; 555 railways; 150 water; 1,587 green areas; 30 facilities.

Owned `scripts/geospatial/ingest.py`, `validate.py`, `requirements.txt`, raw and
processed local data, the named geographic GeoJSON/terrain/manifest outputs, this
report and PIPELINE. Root owns vector tiling, heritage and provenance aggregation;
AI owns operational context; frontend owns MapLibre. No production source files,
shared contracts or another specialist's files were changed in this task.

## Corrections and evidence

The first flood attempt exposed an ignored API parameter: `offset` returned page1
repeatedly. The processing limit stopped it rather than declaring a complete import.
Corrected the pipeline to follow actual next links (`startIndex`), reject duplicate
pages, constrain origin and verify retrieved unique count against source matches.
Reused page1 and finished only the remaining three pages. No expensive OSM rerun.

The interruption occurred before initial repair/duplicate counters were persisted;
those counts remain unknown and are labelled accordingly. Full output counts were
recovered from completed files. New vector runs checkpoint statistics before network
stages. Schema and coverage were communicated to frontend/AI/root before integration.

`ingest.py --skip-vectors`: passed, completed final manifest and terrain/risk outputs.
`validate.py`: **passed** on actual assets: 36,388 buildings, 18,285 roads,
555 railways, 150 water features, 1,587 green features, 30 facilities, 2,409
official risk features, 179 decoded terrain tiles (6.9-368.2m). Its checks cover
official identity, clipping, valid geometry, IDs, height provenance and decoded
terrain, not browser alignment or performance. Python compile and scoped diff
checks passed. A rasterio/NumPy2.5
deprecation warning is nonfatal; future dependency refresh should test compatibility.

## Risks and proposed improvements

| Priority | Problem | Proposal | Benefit | Complexity | Dependencies | Risks |
| --- | --- | --- | --- | --- | --- | --- |
| High integration | Centre GeoJSON is ~41MB and excludes outer-borough detailed assets | Publish prebuilt borough vector tiles from retained full intermediates | Lower browser memory and truthful full-borough detail coverage | Medium | Root tile writer, frontend source adapter, QA | Tile simplification/picking metadata must retain IDs and licence/height flags |
| Medium | Native composite data is old and rendered downsampled; DSM includes trees | Add date/resolution badges and explicit per-building confidence; evaluate polygon roof statistics separately | Prevent misleading survey precision and show coverage gaps | Medium | Design/QA, optional higher-resolution bounded rasters | Higher resolution increases size; mixed acquisition dates may confuse changes |
| Medium | Cached source snapshots can become stale without validation | Version snapshots and compare source hashes/counts before controlled refresh | Reproducible upgrades and regression detection | Low–medium | Orchestrator refresh policy and storage | Never automatically overwrite approved source snapshots or hide changed licences |

No paid service, external deployment, destructive repository operation or GitHub
push occurred. Geographic facts remain separate from synthetic simulation networks.

## L1-DATA02 independent QA correction

QA found source IDs `osm/way/1063423092` and `osm/way/195442253` became identical
at the centre AOI east edge. Added deterministic post-clip deduplication with
preserved original aliases; repaired only completed public output and metadata,
without another PBF import. One building removed (36,389 to 36,388); roads,
railways, water, parks and facility geometries had no post-clip duplicates.
Borough vector sources/tiles and root-owned assets were not edited. Added three
regression tests and an actual-artifact uniqueness assertion. Verification: **3/3
regression tests passed**, **actual-artifact validation passed** including all
seven public geographic layers and all179 terrain tiles. Python compile and
scoped diff checks passed. Independent QA recheck remains the acceptance gate.
