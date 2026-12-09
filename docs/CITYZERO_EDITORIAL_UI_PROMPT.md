# CITYZERO urban editorial UI prompt

Use this prompt when designing or implementing CITYZERO interfaces.

> Design and build CITYZERO as a map-led urban intelligence and emergency
> operations command centre in the existing Next.js/React application. The
> product models Leeds geography and a deterministic synthetic city simulation;
> keep real geographic sources distinct from synthetic infrastructure and
> simulated conditions. Preserve existing simulation workflows, contracts,
> accessibility and provenance. Do not invent data or expand product scope.
>
> **Visual direction:** urban editorial Swiss—an architectural grid, precise
> alignment, generous but purposeful whitespace, restrained editorial hierarchy,
> hairline dividers, medium-weight typography and minimal ornament. The city map
> is the visual centrepiece. This is an operational instrument, not a marketing
> landing page or generic SaaS dashboard.
>
> **Typography:** headings use Alaska when installed, then Plus Jakarta Sans,
> Inter and system sans; weight 500, `-0.025em` tracking and `1.15` line height.
> Body/UI uses ABC Social when installed, then IBM Plex Sans, Inter and system
> sans; 16px and `1.55` line height. Metadata is 12px uppercase, weight 500,
> tracking `.06em`. Use bundled/local fonts only; remote font loading is not
> required.
>
> **Light interface tokens:** white `#FFFFFF`, off-white `#F7F7F7`, charcoal
> `#171717`, muted text `#595959`, hairline `#E2E2E2`, and chartreuse `#B4E816`.
> Use chartreuse sparingly (under 10% of the view) for active state, small status
> marks and primary action emphasis. The map keeps its separate dark cartographic
> palette. Use status text/icons as well as colour. Prefer 0–3px corners, no card
> shadows, no decorative gradients, glow or excessive glass effects.
>
> **CITYZERO structure:** retain the app’s compact workspace navigation, local
> simulation/run status, a concise operational heading, verified city metrics,
> and a large interactive Leeds map with visible data attribution and coverage.
> Keep scenario/flood/cascade controls close to the map in a distinct charcoal
> panel. Preserve infrastructure health, response-agent decisions, resource
> availability and the event timeline as readable, evidence-based operational
> lists with fine row separators. Keep existing playback, reset, selection,
> recovery, coordination and error/reconciliation controls discoverable. Use
> semantic HTML and maintain narrow-screen, keyboard, focus, contrast and reduced-
> motion behaviour.
>
> Build from existing components and shared CSS tokens. Do not add a newsletter,
> marketing hero, generic CTA, unrelated archive, invented analytics, or new
> feature. Avoid making real-world safety claims: clearly label simulation-only
> and synthetic values. Before calling a major interface complete, inspect
> desktop and mobile screenshots, verify the operational controls and correct
> visual inconsistencies.

## Refined screen content

- Navigation: CITYZERO mark; command centre, city map, infrastructure, response
  agents, event timeline; local simulation indicator.
- Page heading: “Urban resilience, in operation.” Supporting copy states that
  Leeds geography is source-derived while the city simulation is deterministic.
- Map: largest surface; dark instrument canvas, geographic layer controls,
  source credits, selectable features, clear simulated-flood overlay, playback
  and simulation clock.
- Side operations: charcoal scenario controls; light infrastructure and agent
  status lists; concise resource/network readings.
- Lower evidence: infrastructure table and chronological event timeline, with
  source/contract/run metadata in the footer.
