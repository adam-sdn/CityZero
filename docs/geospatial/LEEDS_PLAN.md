# Leeds digital twin delivery plan

User authorised public-data research, free downloads, processing and MapLibre
integration on2026-12-06. Preserve current V2 design/simulation work. External
hosting, costs, destructive operations and GitHub pushes still require approval.

| ID | Owner / exclusive files | Dependencies | Deliverables and acceptance |
| --- | --- | --- | --- |
| L1-RESEARCH | systems-architect; RESEARCH_ARCHITECTURE.md | Original source docs | Compare all8 requested source families, licence/update/coverage/endpoint gaps; recommend boundaries and interfaces |
| L1-DATA | simulation-engineer; scripts/geospatial/**, data/geospatial/**, public/geospatial/**, PIPELINE.md | Verified sources | Actual ONS Leeds boundary; regional OSM clipping; EA DTM/DSM; source-ID-preserving GeoJSON, terrain tiles, manifest, validity/duplicate/coverage/attribute checks; reproducible refresh |
| L1-MAP | frontend-engineer; src/components/**, frontend CSS/design docs | L1-DATA schema and MapLibre package | Real Leeds MapLibre3D, rotate/zoom/terrain/buildings/roads/rail/water/parks/facilities, layers+selection, attribution and truthful coverage/error/estimate labels |
| L1-CONTEXT | ai-engineer; src/geospatial/** initially, coordinate src/ai/** changes | Real processed geography | Explicit simulation-to-geography response-zone mapping, spatial effects on real roads/facilities, AI read-only geographic observations; separate verified facts/synthetic utility networks |
| L1-INTEGRATE | orchestrator; contracts/application/manifests/shared docs | Agreed minimal geo contracts | Preserve deterministic action authority and existing demo; coordinate new map transport; DATA_SOURCES provenance ledger |
| L1-QA | qa-engineer; tests/leeds-* and report | Integrated processed data/map | Actual CRS/boundary/features/duplicates/height source/terrain validation, licence checks, camera/building/layer/flood/geolocation interactions and screenshot/performance evidence |

Full district boundary and centre detail AOI are distinct. Record missing coverage
as a limit, and extend delivery where feasible rather than silently faking borough
detail. Retain real source layers separately; synthetic response zones, incidents,
utility links, capacity and behaviour must be visibly labelled. Unknown heights
are never called surveyed. Simple building extrusions are not photorealistic models.

Do not declare this mission complete from a rendered map. Require actual acquired
source validation, geographic simulation/AI integration, terrain and interactive
checks, independent QA and no unresolved critical/high defect. Missing datasets or
network/service restrictions need explicit blocker evidence and alternatives.


## Full-borough rendering refinement

The generated vector tiles render all imported Leeds borough OSM geometry without
shipping the 259MB building intermediate to the browser. Run `npm run geo:tiles`
after ingest. The versioned gzip MVT assets are published under
`public/geospatial/tiles/` and included in Git-based deployments; the manifest
records source hashes, counts, bounds, zoom limits and ODbL attribution. Earlier
deployments pointed to a function reading ignored `data/geospatial/tiles`, which
is absent on a clean Vercel build and returned 204 for requested tiles. High camera
zooms overzoom native14 tiles. Cached refresh output must be rebuilt after source
changes, and browser checks must confirm real MVT features outside the original
centre AOI. A bounded named feature catalogue gives keyboard selection; it is not
an exhaustive place-search service. Full borough rendering does not expand the
six-sector synthetic operational model or centre DTM/DSM building sample coverage.
Both limits must remain visible.
