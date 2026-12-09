# CITYZERO Leeds data sources

Owner: Chief Engineering Orchestrator; pipeline: simulation engineer.
Research/download date: 2026-12-06 (Europe/London). This is an acquisition ledger,
not a claim of complete Leeds coverage or authoritative emergency modelling.
See RESEARCH_ARCHITECTURE.md and PIPELINE.md for reviewed alternatives and execution.
Each source layer remains separately identifiable; do not flatten licences into a
single proprietary database or remove attribution. All downloads are free public
endpoints; no subscription or paid-service integration is authorised.

## Imported: OpenStreetMap regional extract, supplied by Geofabrik

- Original documentation: https://www.geofabrik.de/en/data/download.html
- Regional catalogue: https://download.geofabrik.de/europe/united-kingdom/england/west-yorkshire/index.html
- Direct acquired URL: https://download.geofabrik.de/europe/united-kingdom/england/west-yorkshire/west-yorkshire-261205.osm.pbf
- Licence: Open Data Commons Open Database License1.0; https://www.openstreetmap.org/copyright and https://opendatacommons.org/licenses/odbl/1-0/
- Attribution: © OpenStreetMap contributors. Link the attribution to the OSM copyright page; make ODbL clear for distributed data.
- Download date: 2026-12-06; dated extract2026-12-05; regional data usually updated daily, feature survey currency varies.
- Geographic coverage: West Yorkshire input; official Leeds district clipping and explicitly bounded detailed rendering extent in the pipeline manifest.
- Original format: OSM PBF, WGS84 geographic coordinates. Download54,694,016bytes; raw stored locally and ignored by Git.
- Processing: retain feature IDs and useful tags; clip/validate/deduplicate per pipeline; separate buildings, roads, rail, waterways, parks and emergency facilities.
- Heights: OSM height tags are reported mapping attributes, not guaranteed surveyed measurements. Levels-derived/default/DSM-minus-DTM heights must be labelled estimates.
- Limitations: community completeness/currency varies; absent tags are unknown. Regional extract does not establish utility-network topology or active emergency capabilities.
- Secure acquisition: original latest URLs redirected to HTTP; inspected redirect destinations and acquired the dated file explicitly over HTTPS with normal certificate verification. No insecure redirect or TLS bypass used.

## Imported: ONS Leeds local authority boundary

- Original source: Office for National Statistics, December 2025 Local Authority Districts, full extent BFE.
- Direct URL: https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_DEC_2025_Boundaries_UK_BFE/FeatureServer/0/query?where=LAD25CD%3D%27E08000035%27&outFields=LAD25CD%2CLAD25NM&outSR=4326&f=geojson
- Licence: Open Government Licence v3.0; https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/
- Attribution: Contains OS data © Crown copyright and database right 2026; contains National Statistics data © Crown copyright and database right 2026.
- Download date: 2026-12-06; revalidated from cached bytes 2026-12-07. Boundary reference date December 2025; later metadata edits do not change that vintage.
- Geographic coverage: Leeds metropolitan district E08000035, full district, not only city centre.
- Original format: ArcGIS GeoJSON query with outSR4326; published source uses British National Grid.
- Processing: identity verification, geometry validity/repair, retain official polygon and code; output EPSG4326 longitude/latitude; use as exact clip mask.
- Limitations: administrative extent, not neighbourhood or emergency-response boundaries; positional fidelity follows the published boundary.

## Imported: EA LiDAR DTM, borough

- Original source/documentation: https://www.data.gov.uk/dataset/01b3ee39-da3f-47b6-83da-dc98e73a461f/lidar-composite-digital-terrain-model-dtm-1m
- Direct URL: https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m&subset=E%28413000%2C447000%29&subset=N%28422000%2C451000%29&scalesize=i%281024%29%2Cj%281024%29&format=image%2Ftiff
- Licence: Open Government Licence v3.0.
- Attribution: © Environment Agency copyright and/or database right 2022. All rights reserved.
- Download date:2026-12-06; cached validation2026-12-07. Composite vintage2022; original catalog updated2025-08-01, not a2025survey.
- Geographic coverage: Leeds borough bounding grid E413000–447000/N422000–451000 (EPSG27700).
- Original format/CRS: GeoTIFF, EPSG27700; heights metres relative to Ordnance Datum Newlyn.
- Processing: WCS bounded resampling to1024x1024; reproject to EPSG3857;179TerrainRGB tiles, native zoom8–13, with bilinear resampling; source nodata edge filling is display-only.
- Known limitations: 2022 composite contains surveys2000–2022, not current ground truth; delivered borough raster is approximately33x28m pixels, not native1m; nodata-filled tile margins are not measurements outside coverage.

## Imported: EA LiDAR DTM, centre

- Original source/documentation: https://www.data.gov.uk/dataset/01b3ee39-da3f-47b6-83da-dc98e73a461f/lidar-composite-digital-terrain-model-dtm-1m
- Direct URL: https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m&subset=E%28427000%2C433000%29&subset=N%28431000%2C437000%29&scalesize=i%281024%29%2Cj%281024%29&format=image%2Ftiff
- Licence: Open Government Licence v3.0.
- Attribution: © Environment Agency copyright and/or database right 2022. All rights reserved.
- Download date:2026-12-06; cached validation2026-12-07. Composite vintage2022; original catalog updated2025-08-01, not a2025survey.
- Geographic coverage: E427000–433000/N431000–437000 (EPSG27700).
- Original format/CRS: GeoTIFF, EPSG27700; heights metres relative to Ordnance Datum Newlyn.
- Processing: WCS bounded1024x1024 resampling (~5.86m); sample representative building point ground elevation where available.
- Known limitations: Point sample cannot fully describe complex sloping footprints; no sample outside acquired raster; vertical Ordnance Datum Newlyn.

## Imported: EA LiDAR last-return DSM, centre

- Original source/documentation: https://dsp.environment.data.gov.uk/dataset/9ba4d5ac-d596-445a-9056-dae3ddec0178
- Direct URL: https://environment.data.gov.uk/spatialdata/lidar-composite-digital-surface-model-last-return-dsm-1m/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=9ba4d5ac-d596-445a-9056-dae3ddec0178__Lidar_Composite_Elevation_LZ_DSM_1m&subset=E%28427000%2C433000%29&subset=N%28431000%2C437000%29&scalesize=i%281024%29%2Cj%281024%29&format=image%2Ftiff
- Licence: Open Government Licence v3.0.
- Attribution: © Environment Agency copyright and/or database right 2022. All rights reserved.
- Download date:2026-12-06; cached validation2026-12-07. Composite vintage2022; original catalog updated2025-08-01, not a2025survey.
- Geographic coverage: E427000–433000/N431000–437000 (EPSG27700).
- Original format/CRS: GeoTIFF, EPSG27700; heights metres relative to Ordnance Datum Newlyn.
- Processing: WCS bounded1024x1024 resampling (~5.86m); surface point sample; DSM-minus-DTM fallback only when usable and explicitly estimated.
- Known limitations: DSM includes vegetation and objects; sample differences are estimates, not surveyed building heights; not available outside centre raster.

## Imported: Environment Agency Flood Map for Planning

- Original source: https://environment.data.gov.uk/dataset/04532375-a198-476e-985e-0579a0a11b47
- Direct first-page URL: https://environment.data.gov.uk/geoservices/datasets/04532375-a198-476e-985e-0579a0a11b47/ogc/features/v1/collections/Flood_Zones_2_3_Rivers_and_Sea/items?bbox=-1.80042422664219%2C53.6989837098924%2C-1.2903553375559%2C53.9458881871319&limit=1000&f=json
- Licence: Open Government Licence v3.0.
- Attribution: © Environment Agency copyright and/or database right 2026. All rights reserved.
- Download date: first page2026-12-06, remaining pages2026-12-07. This is the service snapshot, not a live flood update timestamp.
- Geographic coverage: exact ONS Leeds district clip;3758source bboxmatches fetched across4pages,2409features intersect the district.
- Original format/CRS: OGC API Features GeoJSON; longitude/latitude EPSG4326.
- Processing: follow source next links/startIndex; verify unique source IDs and numberMatched, exact boundary intersection, validity and deduplication; preserve source fields. Full direct page URLs appear in processing-summary.json.
- Known limitations: planning zones model river/sea flood likelihood ignoring defences; not actual incidents, property assessments, flood depth or an evacuation instruction. Kept distinct from synthetic350m river-buffer incident overlays. Unsupported offset query initially repeated page1; repetition was detected and corrected before publication.

## Imported: Historic England NHLE listed building points

- Original source: https://historicengland.org.uk/listing/the-list/data-downloads/
- Direct API: https://services-eu1.arcgis.com/ZOdPfBS3aqqDYPUQ/arcgis/rest/services/National_Heritage_List_for_England_NHLE_v02_VIEW/FeatureServer/0/query
- Exact bounded/paginated direct URLs: public/geospatial/heritage-provenance.json.
- Licence: Open Government Licence v3.0; terms https://historicengland.org.uk/terms/website-terms-conditions/open-data-hub/
- Attribution: © Historic England2026. Contains Ordnance Survey data © Crown copyright and database right2026.
- Download date:2026-12-07; source web publication observed2026-12-02, source updates regularly.
- Geographic coverage: exact ONS Leeds district;2369unique ListEntry features.
- Original format/CRS: ArcGIS GeoJSON query with outSR4326; source EPSG27700.
- Processing: bounded envelope pagination then exact borough geometry clipping; validate geometry, deduplicate by stable ListEntry, retain listing fields; separate source layer and metadata.
- Known limitations: listing positions are not building footprints, heights or legal curtilage; not all buildings are listed; no source endorsement implied. Listing polygons were researched but not substituted for general building geometry.

## Source separation, validation and refresh

Raw/large intermediate/tile caches are local and ignored by Git. Public source
layers remain separate; OSM-derived outputs remain identified as ODbL, while ONS,
EA and HE layers retain their OGL attribution. Application code is distinct from
these data licences. Any redistribution must preserve the source notices and
applicable database share-alike obligations; no claim of proprietary data ownership.

Run the pinned GIS environment commands in PIPELINE.md, then the separate heritage
script and npm run geo:tiles. Regenerate src/geospatial index only from validated
assets; its provenance hashes detect stale inputs. See processing-summary.json,
manifest.json, heritage-provenance.json, vector-tiles.json and validation reports
for exact per-layer counts, SHA256, geometry/CRS checks and missing attributes.

OS OpenData, council/Observatory and alternatives were researched in
RESEARCH_ARCHITECTURE.md. OS OpenMap Local is available but not imported because the
regional OSM source supplies the chosen layers and height tags; national downloads
and paywalled/premium OS heights were avoided. Council utility details were not
verified as an open complete network, so utilities/capacities/response sectors and
incident behaviour remain clearly synthetic. Actual mapped hospitals have source
identities, but their operating capacity and simulated failures are assumptions.

Full borough OSM rendering is provided by locally generated MVT tiles (308479
buildings,83997roads,912railways,2879water features,15447green features,93facilities).
These counts reflect available OSM categories, not exhaustive verified completeness.
Point-level LiDAR enrichment and the six-sector operational demonstration remain
centre-limited. Named keyboard catalogue is bounded, not exhaustive place search.


## Derived low-zoom borough overview

Original source, download date, attribution and ODbL licence are the same dated
OSM import above; no new source was downloaded. Original WGS84 GeoJSON borough
intermediates are projected to EPSG27700, simplified at25m, reprojected to4326,
exact-clipped again and normalized-deduplicated with alternate IDs preserved.
Output overview.geojson contains7,440major road features,2,878water features,
1,429parks over2ha and911rail features. It deliberately omits minor street/green
features at overview zoom; detailed tiles retain the acquired full-borough geometry.
Source IDs, category, output SHA and recipe/input hashes are retained separately
in overview-provenance.json. This is cartographic generalisation, not a surveyed
change, navigable routing network or fabricated replacement geography.
