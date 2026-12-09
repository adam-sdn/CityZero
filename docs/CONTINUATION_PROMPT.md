# CITYZERO continuation prompt

Use the repository-level `cityzero-resume` skill and act as Chief Engineering
Orchestrator. Continue from the current checkout; inspect Git status and preserve
all unrelated/uncommitted user work before editing. Read AGENTS.md, the five
.codex/agents role files, docs/PRODUCT_BRIEF.md, ARCHITECTURE.md, BACKLOG.md,
DECISIONS.md, TEAM_STATUS.md, DESIGN_SYSTEM.md and the current Leeds documents:

- docs/geospatial/L1_REPORT.md
- docs/geospatial/DATA_SOURCES.md
- docs/geospatial/PIPELINE.md
- docs/geospatial/LEEDS_PLAN.md
- docs/agent-reports/L1-QA.md and the other L1 specialist reports

## Current delivered state

CITYZERO is a local Next.js/React/TypeScript command centre with deterministic
city infrastructure, flood/Cascade Mode, five autonomous local policy agents,
structured proposals, priority coordination and engine-authoritative validation.
It now has a genuine MapLibre3D Leeds map with source-separated public geography,
extruded buildings, roads/rail/water/parks/facilities, EA-derived terrain, official
planning-risk toggle, optional Historic England points, camera/layer/feature
controls, and a permanent premium teal/navy Liquid Glass design system.

Full borough mapping uses308479OSM buildings,83997roads,2034local MVT files and
179terrain tiles. ONS boundary is E08000035. Planning-risk features2409 and heritage
listing points2369. The six operational response sectors, utility networks,
population/capacity/resource/failure rules and350m river-buffer flood scenario are
synthetic training assumptions on real source geography. Do not claim surveyed
heights, photorealism, verified emergency routing, live NHS/traffic/flood status,
calibrated physics, external LLM or production durability. Heights are source-tagged
or explicitly estimated. Runs are single-process memory and reset on restart.

The orchestrator accepted the bounded local MVP after91Node checks, typecheck,
production build, all12browser scenarios and2focused final production checks.
Independent GIS/source/terrain checks and screenshot inspection passed within
reported scope; no confirmed critical/high finding remains. The first follow-up
is L1-QA-NEXT-01: capture settled, identically framed simulated-flood on/off images
AFTER base tiles stop loading, then review geographic alignment. Prior pixel
comparisons overlapped asynchronous base-tile loading and are not an exhaustive
alignment audit; source/geometry intersections passed. Read L1-QA.md before work.
Do not repeat already verified expensive GIS downloads/audits without a new concern.

Latest attempt (2026-12-09): inspected docs/screenshots/leeds-production-flood-footprint.png
and docs/screenshots/leeds-production-without-flood-fill.png. Their background
vector-tile detail differs, so alignment remains inconclusive. A fresh browser run
could not start because port 3000 was occupied and the current shell was denied
localhost socket access; no pass is claimed. Do not bypass sandbox policy. Retry
L1-QA-NEXT-01 in a permitted local browser/network session. LEEDS-IDEA-01 proposes
simulated agent assignment markers. The user authorised it on 2026-12-09 and
interactive target dots are now implemented in src/geospatial/agent-markers.ts
and src/components/leeds-map.tsx. They use current proposals plus linked target
geometry or labelled synthetic sector anchors, group coincident targets, expose
keyboard-operable details and never claim physical agent tracking. Typecheck and
96/96 Node tests and the production build pass. The local server was restarted.
Still obtain independent screenshot/browser QA: the in-app browser returns
ERR_CONNECTION_REFUSED for localhost and the shell cannot reach the server socket.

Important fixes already implemented: same-origin versioned MapLibre worker,
preservedXYZ URL placeholders, real HTTP protobuf decode with delivery=mvt1 cache
identity,16MiB bounded tile decoding, source/recipe-versioned caches, exact visible
attribution, post-final-clip deduplication preserving alternate IDs, official flood
next-link pagination, real source-ID/action agreement, footprint-empty sector
guards and a genuine generalised borough overview below native detail zoom10.
Do not reintroduce manual gzip HTTP headers or redo completed research/downloads
without a new source/version concern.

## Resume priorities

1. Reconcile the final L1 QA recommendation and report with the source and saved
   production screenshots. Finish any explicitly pending focused checks first:
   whole-borough overview content, largest valid11.6MB tile over real HTTP,
   actual3D renderer and framed mobile simulated-flood on/off/alignment. If these
   are already verified and accepted, do not repeat them unnecessarily.
2. Ensure the user can run/open the local MVP and follow the documented flood and
   Cascade demonstration. Preserve the original lab regression scenarios and the
   explicit Simulation schematic alternative.
3. Resolve genuine critical/high defects via the relevant specialist, obtain
   independent QA and rerun only affected checks plus required acceptance gates.
4. Evaluate remaining medium proposals against the approved objective before
   assigning more code. Bounded catalogue search, separately tiled planning risk
   and higher-resolution terrain are proposals, not automatic scope expansion.
   A real navigable routing graph/calibrated utility/physics model needs explicit
   assumptions, coordinated contracts and scope agreement.

Actively delegate appropriate independent work to the five configured specialists,
with task IDs, acceptance criteria, dependencies and one writer per file. Respect
actual host concurrency; queue work rather than bypass limits. Frontend must read
and use frontend-design and ui-ux-pro-max; QA must read web-design-guidelines and
vercel-react-best-practices (directory .agents/skills/react-best-practices), including
required bundled references. Apply other installed skills by role/task. User palette
and accessibility override conflicting stylistic recipes. Require screenshot-based
visual inspection for major interfaces; functional success alone is insufficient.

## Data and runtime

The actual repo root is the directory containing package.json and AGENTS.md.
Read PIPELINE.md for reproducible environment setup and free public acquisition.
Raw GIS, .venv-geospatial, large processed intermediates and MVT caches are ignored
by Git. A fresh checkout needs the documented pipeline, geographic index, overview
and tile builders before complete local map coverage is available. Public manifests,
processed detail/terrain assets, source provenance and code are versioned. Source
layers/licences/attribution must remain identifiable. Never ask the user to supply
public datasets that the team can research and obtain within authorised scope.

Use npm ci, npm run build, npm start and open http://127.0.0.1:3000. Microsoft Edge
is the browser-test channel. Local network/browser execution may require managed
sandbox approval; never bypass it. On Windows OneDrive, generated .next directories
can acquire read-only/reparse attributes. If that actual issue recurs, stop owned
servers and remove only the resolved/checked generated .next cache with native
PowerShell before rebuilding; never delete source or unrelated data. The production
build's dynamic tile-file tracing warning is a known local packaging limitation,
not proof of a deployable standalone artifact.

Maintain backlog, decisions, team status, specialist reports and verified achievement
history. Continue approved routine engineering autonomously. Ask before costs, paid
services, external deployment, destructive changes, significant scope expansion or
new GitHub pushes. The preceding push was specifically authorised for this handoff;
do not treat it as blanket future publication approval. Finish with achieved work,
actual QA evidence, remaining work/blockers/limits and a recommended next milestone.
