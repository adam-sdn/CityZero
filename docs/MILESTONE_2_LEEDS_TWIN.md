# Milestone 2: Leeds digital twin

Updated: 2026-12-10. Owner: Chief Engineering Orchestrator.

## Authorisation

On 2026-12-10 the user approved expanding CITYZERO beyond the Milestone 1 simulation
foundation into an urban planning digital twin of Leeds for a hackathon entry. They
asked for "all these features":

- A 3D model of Leeds city centre.
- People and vehicle density heat maps that react to events such as roadworks and
  university open days.
- Agents that give optimal routes between two places on request.
- Other useful planning features.

The user chose OpenAI-compatible agents served free through GitHub Models, with the
existing deterministic engine as the only source of truth. No paid service was
activated.

Later the same day the user asked for a Vercel deployment. Production is live at
https://cityzero.vercel.app (Vercel project `cityzero`, free Hobby plan), built from the
`leeds-digital-twin` branch. Vercel Authentication still protects preview deployments;
the production domain is public.

## Delivered

| Area | What exists | Where |
| --- | --- | --- |
| 3D Leeds | deck.gl 3D map: extruded buildings, roads coloured by congestion, River Aire and canal, flood water, place labels, guided camera fly-through, hotspot pulses | `src/components/twin/twin-map.tsx`, `map-data.ts` |
| City data | OpenStreetMap pipeline (BBBike or Geofabrik extract → buildings incl. multipolygons, landmarks, water, parks and a routable street graph), built and committed; built-in schematic Leeds street model and procedural massing with real landmarks as fallback | `scripts/fetch-leeds-osm.sh`, `scripts/build-leeds-data.py`, `src/leeds/` |
| Mobility engine | 100 m grid; land use; hourly profiles for weekday/Saturday/Sunday; events (open day, match day, roadworks, arena concert, Christmas market, River Aire flood); BPR congestion; flood depth; hotspots; scorecard (people, peak crowd, delay, 8-minute ambulance cover, congested/closed km, flooded buildings, CO₂) | `src/mobility/engine.ts`, `scenario.ts`, `types.ts` |
| Routing | A* on a compact street graph for drive, bus, cycle, walk, step-free and ambulance; compares the usual route under today's conditions with the condition-aware route and explains the difference | `src/mobility/network.ts`, `routing.ts`, `engine.ts` (`planRoute`) |
| What-if planning | Flood defences, park & ride, staggered exit, bus priority and signed diversions, each measured by re-simulation; before/after scorecard | `engine.ts` (`suggestInterventions`), dashboard |
| Agents | Five specialists (Transport, Emergency, Healthcare, Energy, Water) behind one tool-calling loop on an OpenAI-compatible API (GitHub Models by default, OpenAI optional). Eight validated tools; every change passes `validateScenario`. Deterministic rule-based agents use the same tools when no model is reachable | `src/agents/` |
| Council briefing | Situation, impact, hotspots and measured fixes in Markdown, from engine figures only, with a disclaimer; the model may reword but not add facts | `src/agents/briefing.ts` |
| API | `GET /api/twin/network`, `POST /api/twin/{snapshot,route,suggest,assistant,briefing}`; origin, media type, size and schema checks | `src/app/api/twin/`, `src/application/twin-http.ts` |
| Dashboard | `/` Leeds twin (scenarios, time slider and time-lapse, event editor, fixes, map layers, scorecard, chat, route planner, briefing, agent feed, hotspots). The Milestone 1 command centre moves to `/operations` | `src/components/twin/`, `src/app/page.tsx`, `src/app/operations/` |
| Demo video | Narrated walkthrough of the final product (about 4¾ minutes, 1080p, 30 fps), recorded from the real app on a virtual clock so the 3D map plays smoothly; on-screen captions, an SRT subtitle file, a timed narration script and a poster frame. `-- --dry` checks a storyboard in a few minutes without encoding | `scripts/demo/` (`npm run demo:record`), output in `demo/output/` (not committed) |

## Configuration

| Variable | Meaning |
| --- | --- |
| `CITYZERO_AI_API_KEY`, `GITHUB_TOKEN` or `OPENAI_API_KEY` | Model credential, read on the server only |
| `CITYZERO_AI_BASE_URL` | Default `https://models.github.ai/inference` (or `https://api.openai.com/v1` with only `OPENAI_API_KEY`) |
| `CITYZERO_AI_MODEL` | Default `openai/gpt-4.1-mini` on GitHub Models |
| `CITYZERO_AI_DISABLED=1` | Force the rule-based agents |

On Vercel, add the model key under Project → Settings → Environment Variables and redeploy;
until then the live site uses the rule-based agents.

To build real OpenStreetMap data: `pip install osmium`, then `bash scripts/fetch-leeds-osm.sh`.
The app picks up `public/data/leeds/*.json` and `data/leeds/network.json` automatically.

## Verification (2026-12-10)

- `npm test`: 82/82, including 20 new Leeds twin tests: engine determinism, event
  effects, roadworks, Storm Eva and flood defences, routing for all six modes,
  coordinates and unknown places, strict scenario validation, agent tool guards,
  time parsing, rule-based intents, a stubbed model tool loop that rejects unknown and
  malformed tool calls, model fallbacks, the reachability probe, configuration,
  briefing content and API request validation.
- `npm run typecheck`: clean. `npm run build`: succeeds, with `/` and `/operations` static.
- Browser: 7/7 Playwright scenarios against the production build, including the six
  Milestone 1 scenarios (now on `/operations`) and a new Leeds twin flow (map canvas,
  roadworks preset raising delay, route planner, agent question, briefing).
- Manual browser pass with screenshots of every feature, with no page errors.
- OSM pipeline: verified end to end on a synthetic OSM extract. Conversion, the engine
  loading `openstreetmap` data, routing and step-free avoidance of steps all work.
- Demo: a dry run of every scene and the full recording finished with no page errors.
  The recording found and fixed a defect: clicking a what-if switch focused its hidden
  checkbox and scrolled the whole dashboard out of place.

## Limits and open items

- **Map data is a BBBike OpenStreetMap extract of Leeds** (`Leeds.osm.pbf`, downloaded
  December 2026; Geofabrik and Overpass were unreachable from this environment). The build
  gives 31,195 building footprints with mapped heights (Bridgewater Place 112 m, Altus
  House 114 m, Sky Plaza 106 m), a 40,597-edge street graph, the River Aire, canal, water
  bodies and parks. Map data (c) OpenStreetMap contributors, ODbL; the dashboard shows the
  credit on the map. Buildings without a mapped height use a height for their type.
- **Calibration on real data.** Floor space per land use is scaled to the same city totals
  as the schematic model, so footprints decide *where* people are, not how many. Large
  footprints are spread over every grid cell they cover. Residential and service streets
  carry less background traffic than main roads. Flood distances use the mapped River Aire.
  `CITYZERO_LEEDS_DATA=schematic` forces the schematic model.
- **The demo video predates the real map**; its on-screen figures come from the schematic model.
- **The AI model path is verified only with a stubbed transport.** In this environment,
  requests to GitHub Models get a placeholder `OK` from the network layer, so the
  dashboard reports "Agents · built-in rules", and answers come from the rule-based agents.
- Figures are modelled estimates for discussion. They are not calibrated to Leeds traffic
  counts, census data or Environment Agency flood models.
- Runs are stateless requests; nothing is persisted.
