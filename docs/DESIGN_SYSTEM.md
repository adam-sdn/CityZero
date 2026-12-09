# CITYZERO visual identity

Permanent product requirement, adopted 2026-12-06. Owner: frontend engineer;
acceptance: orchestrator after independent QA. This brief governs every future
frontend feature. Functional completion alone is insufficient.

## Direction and plan before implementation

CITYZERO is a professional urban intelligence and emergency operations platform.
Its current visual direction is urban editorial Swiss: architectural grid,
generous whitespace, crisp alignment, medium-weight type and fine dividers. The
map remains the focal instrument, framed by quiet monitoring and operational
controls. This is a live-work interface, not a marketing site. Content and controls
stay left aligned; numerical readings use tabular figures. Operational state is
always readable without colour or motion.

```text
 floating rail    CITYZERO / Urban intelligence       local run status
                  Urban resilience, in operation     reset
                  population | infrastructure | roads | resources
                  +-------------------------------+  +-------------------+
                  | City digital twin             |  | Crisis controls   |
                  |                               |  | flood / cascade   |
                  |       interactive city        |  +-------------------+
                  |                               |  | Response agents   |
                  +-------------------------------+  +-------------------+
                  | playback / logical clock      |  | Network health    |
                  +-------------------------------+  +-------------------+
                  Infrastructure details / simulation event timeline
```

Use a compact metric strip and large map. Place crisis controls on a distinct
charcoal surface, with white text and chartreuse reserved for focused actions.
Keep infrastructure, agent activity and incident history in ruled, legible lists.
Retain the accessible operations shell, contrast, keyboard and reduced-motion
guidance. Do not add marketing sections, fake data, or remote font dependencies.

## Tokens and typography

The implementation source is `src/app/design-tokens.css`, imported once by the
global stylesheet. Components consume semantic variables, including map/SVG
colours. Do not add per-feature palettes.

| Purpose | Value |
| --- | --- |
| Application background | `#FFFFFF` |
| Secondary surface | `#F7F7F7` |
| Primary ink | `#171717` |
| Muted text | `#595959` |
| Hairline border | `#E2E2E2` |
| Sparse active accent | `#B4E816` |

Headings: Alaska, then Plus Jakarta Sans, Inter and system sans; weight 500,
tracking `-.025em`, line height `1.15`. Body/UI: ABC Social, then IBM Plex Sans,
Inter and system sans; 16px and 1.55 line height. Metadata is 12px uppercase,
weight 500, tracking `.06em`. Use a system monospace only for clocks, run IDs,
revisions and numeric readings. Do not fetch fonts remotely; fallbacks work offline.

Spacing uses 4/8/12/16/24/32/48px steps. Keep at least twice the inner item gap
between distinct groups. Controls have a 40px desktop minimum and 44px coarse
pointer minimum. Main gutters account for safe areas and shrink to 16px on phones.

## Reusable components and materials

- `.panel`: transparent/off-white surfaces, top hairline, no shadow, 0–3px radius;
  `.map-panel` retains its thin frame and dark geographic canvas.
- `.metric-card`: transparent statistic cell in a common strip, no decorative card
  shadows. Numeric state is authoritative, never a fabricated trend.
- `.button`: compact sharp-cornered secondary control with visible boundary;
  `.primary` uses chartreuse with charcoal ink; `.danger` is a clear charcoal
  emergency action,
  `.ghost` is a tertiary action. Preserve native disabled semantics.
- `.rail`: flat navigation with selected and focus states;
  compact layouts retain accessible navigation through an inline toolbar.
- `.status-tag` / `.run-badge`: visible text plus colour/icon, never colour alone.
- `.error-banner`, `.info-banner`, `.incident-banner`: semantic feedback surfaces;
  pending and unknown command outcomes remain explicit and block unsafe retries.
- Map districts, roads, assets, flood hatch and selection consume shared semantic
  tokens. Amber/coral denote actual warnings and failures; chartreuse marks active
  operation sparingly.

Use colour, rules and whitespace to establish hierarchy. Avoid shadows, decorative
glass, blur layers, gradients and glow. The map and its selection detail retain a
dark instrument palette so geographic lines and labels remain legible.

## Motion and interaction

Feedback starts on press. Colour/opacity transitions use 140ms; content disclosures
use at most 180ms opacity with no blocking delay; infrastructure state changes use
200ms colour transitions. Do not animate authoritative numeric values or time.
No perpetual decorative glow, staggered routine updates or moving crisis alerts.
Loading is visible text plus one restrained indicator. Only transform/opacity are
used for motion; discrete status colour transitions do not affect layout.

Reduced motion removes movement and loading animation while keeping all status
labels visible. Hover enhancements are gated to fine pointers. All interactions
have visible keyboard focus, and map selection has keyboard and table equivalents.

## Responsive and acceptance rules

Keep the map prominent on desktop. At the point the side stack no longer fits,
flow it directly after the map in DOM order, before infrastructure evidence and
event history. On phones, controls wrap, no primary action
overlaps the map, tables scroll within a labelled region, and the document itself
does not overflow. Never hide essential scenario controls to preserve aesthetics.

Every major interface requires frontend-design and ui-ux-pro-max usage plus
independent QA with web-design-guidelines (and React best practices where relevant).
Capture and inspect desktop, compact and mobile screenshots, healthy and disrupted
states; verify keyboard, 200% zoom, reduced motion, readable contrast and absence
of clipped controls. Record unrun checks honestly. Correct visual inconsistencies
before the orchestrator accepts a feature. User requirements override conflicting
skill defaults. No design token change silently authorises product scope expansion.


## Agent decision evidence

Expanded agent assessments show at most three current-report proposals. Each names
its action, target and priority, reason and explicitly labelled expected impact.
Expected impact is not a measured delta. The committed result is matched only by
proposal/action ID from authoritative outcomes, with applied/rejected status,
message, logical tick and revision. No retained result is labelled unconfirmed,
never presented as success. Empty assessments say no action was proposed. Keep
this evidence inside the existing disclosure; do not render unbounded history.


## Leeds geographic instrument

The default map is now a source-derived Leeds 3D instrument, retaining its own
dark cartographic tokens alongside the light editorial interface. The optional simulation schematic
is visibly labelled synthetic lab geometry and is mounted only when selected.
Do not imply that the schematic is a Leeds street map.

The map layout places a low-weight locality label above the geographic canvas,
compact explicit camera controls below, and attribution/coverage in normal flow.
Layer controls and searchable geographic alternatives sit behind a visible native
disclosure. Selected feature information follows the map, not a tiny floating
popover that hides geometry or clips on mobile. Real source identifiers, source,
height provenance and estimate status remain visible. Use the existing 8px control
radius and 40px/44px pointer targets; no additional glass/glow styling language.

MapLibre loads through a dynamic client-only boundary; no remote tile subscription,
map font or basemap is required. Resolve paint colours from CSS semantic tokens
when creating the WebGL style. Camera easing is brief, interruptible and zero-duration
with reduced motion. Do not auto-rotate the camera. A named canvas, keyboard camera
controls and HTML source-feature list provide alternatives to point-and-click.

Coverage text distinguishes borough-wide OSM vector tiles and ONS boundary from
centre-only LiDAR height enrichment and synthetic operational response context.
Where tile metadata is absent, the fallback explicitly reports centre-only GeoJSON
coverage. Never relabel fallback as borough-wide detail. A bounded curated search
catalog is not an exhaustive textual listing of every borough feature.

Official EA flood planning zones are a separate optional static source, with their
own visible name. Simulated inundation is a hypothetical river/canal-buffer exercise,
not an EA forecast or live warning. Synthetic utility nodes are off by default and
explicitly not surveyed. Source-matched hospitals may have synthetic operational
status; verified geometry does not establish real service availability. Historic
England markers represent listing positions, not building footprints or curtilage.

Loading/data/WebGL failures show a retry and preserve the geographic list where
possible. Terrain failures must not claim verified elevation. Terrain ground readout
uses the renderer query at the camera centre; building ground/surface figures retain
source provenance and unknown values. Review source attribution text from the local
manifest and keep required OSM/ONS/OS/EA credits visible and linked.


At borough-wide zoom below 10, show a generalized source-derived overview of roads,
railways, water and parks rather than a blank outline. Overview layers use the same
colours and layer controls as detailed vectors, have maximum zoom 10 and preserve
source identifiers. Do not crop the full Leeds boundary merely to keep detailed
tiles visible. Building extrusion starts at zoom 12 as a deliberate detail level.
