# L1-AUDIT: Leeds integration architecture review

Date: 2026-12-07
Agent/role: systems architect, independent read-only implementation review
Owned files: this report only
Status: complete for orchestrator review; correction and final acceptance remain with root/QA

## Outcome

The integrated approach preserves the deterministic scenario engine while adding
bounded real-source geography. The compact index is about 78.9 KB, maps two
source-matched hospitals and 240 bounded road links, and explicitly distinguishes
synthetic sectors/corridors/utilities from verified source geometry. Full-borough
OSM rendering uses local vector tiles rather than loading the approximately
259 MB borough building GeoJSON into the browser.

No critical action-authority, path-traversal or reset-idempotency defect was
confirmed in the inspected scope. One source-attribution acceptance issue needs
correction before closing the licensing gate. Rebuild/cache lifecycle issues below
are medium risks, not evidence that current pinned assets are already corrupt.

## Scope and actual verification

Read `AGENTS.md`, current contracts, `src/geospatial/index.ts`, index generator and
provenance, local tile builder/API, application coordinator, relevant simulation
admission/fingerprint paths, AI geography checks, map integration and dataset source
manifest. No production/source/shared-memory files were changed by this reviewer.

Executed a local TypeScript audit using the existing `tsx` runtime and direct pure
engine/coordinator/route calls, without HTTP servers, external downloads or data
mutation. Exact observed results:

| Check | Result |
| --- | --- |
| Create Leeds run, execute reset and retry exact original command through coordinator | Both requests succeeded; same reset-created run identity; `geography.mode` stayed `leeds`; revision remained 0 on retry |
| Flood mapped sector, obtain actual local transport proposal, apply it, then retry same action identity with forged `sourceFeatureIds` | First outcome `APPLIED`; changed content `DUPLICATE_ID` |
| Tile layer `../roads` | HTTP 400 |
| Tile zoom 9 | HTTP 400 |
| Tile x=1024 at zoom 10 | HTTP 400 |
| Valid empty tile z10/x0/y0 | HTTP 204; no fabricated tile bytes |
| Zero-padded valid z=`010`, x=`00507`, y=`00330` | Canonical local path returned 200, gzip encoding, public max-age=3600 |
| Compute SHA-256 for all four index inputs and compare against `index-provenance.json` | All matched current boundary/roads/facilities/water asset bytes |
| Inspect response-zone hazard coverage | Five sectors contain hypothetical buffer polygons; `southbank` has none; flood-command and propagation guards explicitly refuse unsupported river-model inundation |

The root-reported full test/build results are separate evidence; this reviewer did
not rerun the entire suite or launch a browser. Visual/WebGL responsiveness,
terrain decoding and screenshot appearance remain independent QA's gate. The
checks above are direct fresh observations, not inferred from historical passes.

## Findings

### High acceptance issue: required heritage attribution is not surfaced

Location: `src/components/leeds-map.tsx`, heritage loading effect and attribution /
source-credits UI; `public/geospatial/manifest.json`.

Reproduction from the current source:

1. Enable Historic England listing points.
2. The effect fetches the heritage GeoJSON but does not fetch or expose
   `heritage-provenance.json`.
3. The compact attribution UI adds only a publisher link labelled “Historic England
   listing points, OGL”. The expanded source credits enumerate
   `manifest.attributions`, which contains OSM, ONS/OS and EA only.
4. The exact required heritage credit is present in the separate provenance file,
   but it is not included in that displayed attribution path.

The publisher's original terms require Historic England year credit and additional
OS spatial-data credit, not merely a generic data-source link. Use the already
recorded provenance statement in the displayed credits when the layer is active;
preserve the copyright year and OGL link. This is a small completeness correction,
not a claim that all of the imported heritage data is unlawfully licensed.
[Historic England original terms](https://historicengland.org.uk/terms/website-terms-conditions/open-data-hub/)

The official ONS digital-boundary wording should also be carried in the source
credits rather than relying only on a condensed ONS/OS label. The imported manifest
does identify the relevant source/IP owners, but using the publisher-prescribed
ONS source/OGL wording removes ambiguity.
[ONS geographical licences](https://www.ons.gov.uk/methodology/geography/licences)

Suggested owner: frontend/root metadata integration. Independent QA should enable
heritage and inspect the actual source credits, including links and copyright year.
If root corrects this while review is in progress, retain this section as the
pre-correction finding and record the subsequent verification separately.

### Medium: repeated tile builds can leave orphan tiles and stale cache bytes

Location: `scripts/geospatial/build-vector-tiles.mjs` and local tile route.

The builder creates/writes the existing tile tree and skips tiles with no features.
It neither builds into a versioned directory nor removes tile files from a previous
release. Therefore, after removing/moving features in a future input, a tile present
in build A but empty in build B can retain A's old bytes. The unversioned endpoint
also advertises one hour of public caching after source replacement.

This follows directly from the write/skip lifecycle; no source assets were changed
or destructive rebuild performed to reproduce it. Current source hashes and tile
counts do not prove that a later refresh will be free of orphan files. At the next
pipeline correction, prefer staging a new immutable version tree and atomically
publishing its manifest/path, or an explicitly verified generated-cache replacement.
Do not recursively delete arbitrary paths or raw data. A changed version URL or
appropriate validation headers should prevent stale browser tiles after publication.

Suggested owner: pipeline/root tile integration. Verify with two tiny temporary
fixture builds: build A contains a feature tile, build B removes it, and B must not
serve A's feature or reuse an old cache identity.

### Medium: geography dataVersion excludes the derivation algorithm

Location: `src/geospatial/generate-index.py`, final hashes/version construction.

The index version is a hash of four source-asset hashes. It does not hash/version
the generator code, sector grid, corridor-selection parameters or 350m flood-buffer
rule. A changed derivation using identical input bytes can therefore produce a
different index with the same `dataVersion`. The provenance file describes v1 and
the model, but callers cannot treat `dataVersion` alone as an immutable derived
dataset identity.

Current asset hashes match, so this is not a current stale-ID finding. Include a
generator/config version or the generated index payload hash when formalising
refresh/replay guarantees. Keep input hashes separately for source reproducibility.
Suggested owner: AI/geospatial index generator, coordinated through root.

### Medium: compact manifest currency/coverage needs one coherent display source

The public primary manifest still describes detailed vectors as centre-only while
the vector-tile manifest supplies borough-wide rendering. `LeedsMap` correctly
branches its displayed coverage text on vector-tile availability, so no current
centre-only-as-borough rendering claim was confirmed. However, source consumers
reading only the primary manifest can reach the older coverage interpretation.

Record distinct delivery coverage, index/operational coverage and height-enrichment
coverage in one coordinated metadata model or explicit linked manifests. Avoid
“all borough data complete”: available OSM features are not exhaustive authoritative
asset coverage, and the operational model/height samples remain centre-limited.

## Reviewed invariants and limits

- **Optional source-ID fingerprinting:** `fingerprintAction` includes sorted optional
  source IDs. Changed source links cannot silently retry an old action, as reproduced.
  Normalising omission and an empty list is semantically acceptable for actions
  that do not claim verified source targets.
- **Command identity:** `enable_leeds` participates in the existing command type /
  identity/revision fingerprint. Reset preserves mode and exact coordinator retries
  return the same new run. Existing old-run reset aliases remain intentional local
  idempotency support, not an authorisation bypass.
- **Authority:** structural source-ID acceptance does not apply actions.
  `validateGeographicAction` checks current expected IDs/coverage, verified hospital
  matching and synthetic-access eligibility before engine mutation. Synthetic
  utility actions cannot impersonate verified mapped source assets.
- **Dispatch truth:** the access test uses synthetic corridor aggregates with mapped
  links, not a surveyed navigable-road route. This limitation is explicitly stated
  in code/provenance. A same-sector available ambulance is considered accessible;
  that is a synthetic operating assumption, not a precise real-road route guarantee.
- **Inundation truth:** geometry is derived from a hypothetical 350m projected buffer
  of acquired Aire/canal linework, clipped to synthetic sectors. It is neither EA
  planning risk nor a live/hydraulic flood. Rendering and eligibility use the same
  pinned intersections; geographic flood guards avoid sectors without a footprint.
  Buffer extent remains a coarse scenario approximation independent of flood depth.
- **Tiles:** layer allowlist, digit-only bounded coordinates, zoom/range checks and
  numeric canonicalisation prevent request-controlled path traversal. The route
  reads only generated local files and does not proxy arbitrary URLs. Valid empty
  coordinates return an honest empty response. No paid endpoint was introduced.
- **Provenance:** source asset hashes are checked in the existing geography tests;
  current checks matched. Source IDs are preserved through `source_id` and
  `promoteId` despite internal numeric tile feature IDs. OSM-derived vector data,
  ONS boundary, EA terrain/risk and heritage remain separately identifiable.
- **Scale limits:** data acquisition/tiling is offline, source GeoJSON is bounded in
  client use, and each snapshot includes a small fixed operational index. Full run
  ledgers, repeated clone cost and per-tile filesystem reads remain local-demo
  scaling limits, not verified multi-user production capability.
- **Permissions:** reviewed code does not purchase data, deploy, push to GitHub or
  alter sandbox/model permissions. Raw/large intermediate/tile caches remain local
  and ignored; reproducibility depends on executing the documented pipeline.

## Handoff

Correct and independently verify the source-credit issue before accepting the
licensing gate. Treat tile rebuild identity and derivation-version improvements as
bounded reliability corrections; they do not justify new product features. Keep
the existing current-asset and logical-action checks, then integrate independent
browser/terrain/interaction evidence. No completion claim is made merely because
the map or this architecture review exists.
