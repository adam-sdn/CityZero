# CityZero product brief

Updated: 2026-12-10. Owner: Chief Engineering Orchestrator.

## Milestone 2: Leeds digital twin (approved 2026-12-10)

The user approved expanding CITYZERO into an urban planning simulation of Leeds with a
dashboard built around a 3D model of the city, for a hackathon entry. Agreed scope:

- People and vehicle density heat maps that react to events: roadworks, university
  open days, match days, arena concerts, the Christmas market and River Aire floods.
- A time-of-day and day-of-week model.
- Agents that plan optimal routes between two places for six modes (drive, bus, cycle,
  walk, step-free, ambulance), aware of live conditions.
- Measured what-if fixes with a before/after scorecard.
- Plain-English questions to five specialist agents.
- A council briefing.

Runtime agents use an OpenAI-compatible model (GitHub Models free tier by default) through
validated engine tools, with deterministic rule-based agents as the offline fallback. The
engine stays the only source of truth. Outputs are modelled estimates, not calibrated
forecasts. Details, evidence and limits: `MILESTONE_2_LEEDS_TWIN.md`. Milestone 1's
command centre remains at `/operations`.

## Purpose and current scope

The user-authorised product objective is: **create an interactive urban digital twin
with a functioning infrastructure model and an AI-powered emergency response system.**

Milestone 1 authorises the city simulation foundation: districts, roads, hospitals,
electricity, water, finite resources, flood incidents, five runtime specialist
agents and a command centre. A deterministic synthetic flood must disrupt connected
infrastructure; agents observe and propose actions, and the engine validates and
executes them. Required UI includes a map, status/resource panels, incident controls,
activity feed, timeline and crisis severity. The complete nine-step quality gate
and tasks are in `MILESTONE_1_PLAN.md`.

The initial runtime AI uses five deterministic local policies (emergency, transport,
energy, healthcare and water) behind an injectable decision interface. It does not
claim an external language model is connected. No paid service or deployment is
required. This foundation is a synthetic operational model, not a calibrated
physical flood/utility solver. State is local and process-memory scoped.

## Intended capability areas

- City simulation: roads, power, water, healthcare, emergencies, resources, and cascading failures.
- Runtime AI: emergency-response agents, orchestration, structured outputs, tool calling, and validated decisions through agreed interfaces.
- Command centre: map, monitoring, event feed, crisis controls, and analytics, with Next.js/React compatibility considered in frontend planning.

## Future product decisions beyond the authorised foundation

Milestone 1 scope and its nine-step acceptance flow are agreed. Adopt Next.js/React/TypeScript, canonical contracts and local deterministic policies for this foundation. Real-world users/data/fidelity, multi-user production access, calibrated models, persistence, external model/provider choice and deployment remain future decisions.

The orchestrator may implement and fix the authorised foundation now. Further capabilities enter the backlog for evaluation and do not silently expand the milestone.

## Delivery rules

The orchestrator maintains the vision and priorities, coordinates dependencies and integration, requests independent QA, assigns fixes, and alone accepts milestones. Specialists work within explicit deliverables and file ownership, agree interfaces before dependent parallel work, and coordinate changes that affect another domain.

User approval is required before external deployment, spending or paid services, important-data deletion, production infrastructure changes, destructive repository changes, or significant MVP expansion. Agent permissions and sandbox restrictions are inherited and must not be bypassed.
