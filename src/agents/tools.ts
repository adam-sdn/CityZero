import { getPlace, PLACES, resolvePlace } from '../leeds/places';
import { findStreet, planRoute, snapshot, suggestInterventions, type Suggestion } from '../mobility/engine';
import { clock, EVENT_PROFILES, getPreset, INTERVENTIONS, PRESETS, validateScenario } from '../mobility/scenario';
import { DAYS, EVENT_KINDS, INTERVENTION_KINDS, MODES, type AgentId, type EventKind, type InterventionKind, type Mode, type RouteResult, type Scenario } from '../mobility/types';
import type { ToolSpec } from './llm';

export interface AgentAction { agent: AgentId; tool: string; summary: string; ok: boolean }

/** Mutable working state for one assistant turn. Every change is re-validated by the engine. */
export interface ToolContext {
  scenario: Scenario;
  route?: RouteResult;
  suggestions?: Suggestion[];
  actions: AgentAction[];
}

const placeHelp = PLACES.map((p) => p.name).join(', ');

/** The most telling minute to look at an event: dispersal for matches and concerts, the busy middle otherwise. */
export function peakMinute(kind: EventKind, start: number, end: number): number | undefined {
  switch (kind) {
    case 'match-day': case 'concert': return Math.min(1439, end + 8);
    case 'open-day': return Math.min(1439, start + 150);
    case 'christmas-market': return Math.max(start, Math.min(1439, end - 150));
    case 'flood': return Math.min(1439, Math.round((start + end) / 2));
    default: return undefined;
  }
}

export const TOOL_SPECS: ToolSpec[] = [
  {
    type: 'function', function: {
      name: 'plan_route',
      description: 'Transport agent (healthcare agent for emergency mode): find the best route between two Leeds places under current conditions, compared with the usual free-flow route.',
      parameters: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: {
        from: { type: 'string', description: `Start place. Known places: ${placeHelp}.` },
        to: { type: 'string', description: 'Destination place (same list).' },
        mode: { type: 'string', enum: [...MODES], description: 'drive (default), bus, cycle, walk, step-free (wheelchairs and pushchairs, no stairs) or emergency (ambulance).' },
      } },
    },
  },
  {
    type: 'function', function: {
      name: 'add_event',
      description: 'Emergency agent (crowds), transport agent (roadworks) or water agent (flood): add an event to the scenario.',
      parameters: { type: 'object', additionalProperties: false, required: ['kind'], properties: {
        kind: { type: 'string', enum: [...EVENT_KINDS] },
        place: { type: 'string', description: 'Where it is centred. Defaults: open-day University of Leeds, match-day Elland Road (or Headingley Stadium), concert First Direct Arena, christmas-market Millennium Square, flood Kirkstall Road.' },
        start: { type: 'string', description: 'Start time HH:MM (24h). Defaults to the usual time for the event.' },
        end: { type: 'string', description: 'End time HH:MM (24h).' },
        intensity: { type: 'integer', enum: [1, 2, 3], description: '1 small, 2 typical, 3 major. For roadworks: 1 lane restriction, 2 heavy, 3 full closure.' },
        street: { type: 'string', description: 'Roadworks only: the street name, e.g. The Headrow, Wellington Street, Kirkstall Road.' },
      } },
    },
  },
  {
    type: 'function', function: {
      name: 'remove_event', description: 'Remove an event by id, or all events of a kind.',
      parameters: { type: 'object', additionalProperties: false, properties: { id: { type: 'string' }, kind: { type: 'string', enum: [...EVENT_KINDS] } } },
    },
  },
  {
    type: 'function', function: {
      name: 'set_time', description: 'Move the simulation clock and optionally the day type.',
      parameters: { type: 'object', additionalProperties: false, required: ['time'], properties: { time: { type: 'string', description: 'HH:MM 24h' }, day: { type: 'string', enum: [...DAYS] } } },
    },
  },
  {
    type: 'function', function: {
      name: 'apply_intervention', description: 'Planner action: switch a mitigation on or off. Use suggest_fixes first to see measured benefits.',
      parameters: { type: 'object', additionalProperties: false, required: ['kind'], properties: { kind: { type: 'string', enum: [...INTERVENTION_KINDS] }, enabled: { type: 'boolean', description: 'Default true.' } } },
    },
  },
  {
    type: 'function', function: {
      name: 'load_preset', description: `Replace the scenario with a preset: ${PRESETS.map((p) => `${p.id} (${p.label})`).join(', ')}.`,
      parameters: { type: 'object', additionalProperties: false, required: ['preset'], properties: { preset: { type: 'string', enum: PRESETS.map((p) => p.id) } } },
    },
  },
  {
    type: 'function', function: {
      name: 'city_status', description: 'Read the current scorecard, hotspots and the five agents\' notes. Call this before describing conditions.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
    },
  },
  {
    type: 'function', function: {
      name: 'suggest_fixes', description: 'Planner copilot: measure every applicable mitigation by re-running the model with it switched on.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
    },
  },
];

export function parseTime(input: unknown): number | undefined {
  if (typeof input !== 'string') return undefined;
  const t = input.trim().toLowerCase();
  if (t === 'noon' || t === 'midday') return 720;
  if (t === 'midnight') return 0;
  const m = /^(\d{1,2})(?::|\.)?(\d{2})?\s*(am|pm)?$/.exec(t);
  if (!m) return undefined;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return undefined;
  return h * 60 + min;
}

const fail = (ctx: ToolContext, agent: AgentId, tool: string, error: string) => {
  ctx.actions.push({ agent, tool, summary: error, ok: false });
  return { ok: false, error };
};

function commit(ctx: ToolContext, next: Scenario, agent: AgentId, tool: string, summary: string) {
  const checked = validateScenario(next);
  if (!checked.ok) return fail(ctx, agent, tool, `Rejected by the engine: ${checked.issues.join(' ')}`);
  ctx.scenario = checked.scenario;
  ctx.actions.push({ agent, tool, summary, ok: true });
  return { ok: true, summary };
}

const nextId = (s: Scenario, base: string) => {
  let id = base;
  for (let i = 2; s.events.some((e) => e.id === id); i++) id = `${base}-${i}`;
  return id;
};

/** Runs one tool call against the working scenario. Returns a JSON-serialisable result for the model. */
export function runTool(ctx: ToolContext, name: string, args: Record<string, unknown>): Record<string, unknown> {
  const s = ctx.scenario;
  switch (name) {
    case 'plan_route': {
      const mode = (MODES.includes(args.mode as Mode) ? args.mode : 'drive') as Mode;
      const agent: AgentId = mode === 'emergency' ? 'healthcare' : 'transport';
      const from = resolvePlace(String(args.from ?? ''));
      const to = resolvePlace(String(args.to ?? ''));
      if (!from || !to) return fail(ctx, agent, name, `Unknown place "${!from ? args.from : args.to}". Known places: ${placeHelp}.`);
      try {
        const route = planRoute(s, from.id, to.id, mode);
        ctx.route = route;
        ctx.actions.push({ agent, tool: name, summary: `${route.from} → ${route.to} by ${mode}: ${route.smart.minutes} min (usual route ${route.naive.minutes} min).`, ok: true });
        return { ok: true, from: route.from, to: route.to, mode, smartMinutes: route.smart.minutes, usualMinutes: route.naive.minutes, minutesSaved: route.minutesSaved, via: route.smart.streets.slice(0, 6), avoided: route.avoided, explanation: route.explanation };
      } catch (error) {
        return fail(ctx, agent, name, error instanceof Error ? error.message : 'Routing failed.');
      }
    }
    case 'add_event': {
      const kind = args.kind as EventKind;
      if (!EVENT_KINDS.includes(kind)) return fail(ctx, 'emergency', name, 'Unknown event kind.');
      const agent: AgentId = kind === 'roadworks' ? 'transport' : kind === 'flood' ? 'water' : 'emergency';
      const profile = EVENT_PROFILES[kind];
      const place = args.place ? resolvePlace(String(args.place)) : getPlace(profile.defaultPlace);
      if (!place) return fail(ctx, agent, name, `Unknown place "${args.place}".`);
      const start = args.start !== undefined ? parseTime(args.start) : profile.defaultStart;
      let end = args.end !== undefined ? parseTime(args.end) : profile.defaultEnd;
      if (start === undefined || end === undefined) return fail(ctx, agent, name, 'Times must be HH:MM.');
      if (end <= start) end += 1440;
      let street: string | undefined;
      if (kind === 'roadworks') {
        street = findStreet(String(args.street ?? ''));
        if (!street) return fail(ctx, agent, name, `No street called "${args.street ?? ''}" in the Leeds network.`);
      }
      const intensity = [1, 2, 3].includes(args.intensity as number) ? (args.intensity as 1 | 2 | 3) : kind === 'roadworks' ? 2 : 2;
      const duplicate = s.events.find((e) => e.kind === kind && e.placeId === place.id && (kind !== 'roadworks' || e.street === street) && e.start < end && start < e.end);
      if (duplicate) {
        ctx.actions.push({ agent, tool: name, summary: `${kind === 'roadworks' ? `Roadworks on ${street}` : `${profile.label} at ${place.name}`} is already in the scenario.`, ok: true });
        return { ok: true, summary: 'Already in the scenario; nothing changed.', id: duplicate.id };
      }
      const id = nextId(s, kind === 'roadworks' ? `works-${street!.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}` : kind);
      const label = kind === 'roadworks' ? `Roadworks on ${street} (${['lane restriction', 'heavy restrictions', 'full closure'][intensity - 1]})` : `${profile.label} at ${place.name}`;
      const when = start === 0 && end >= 1440 ? 'all day' : `${clock(start)}–${clock(end)}`;
      return commit(ctx, { ...s, events: [...s.events, { id, kind, placeId: place.id, start, end, intensity, ...(street ? { street } : {}) }] }, agent, name, `${label}, ${when}.`);
    }
    case 'remove_event': {
      const keep = s.events.filter((e) => (args.id ? e.id !== args.id : args.kind ? e.kind !== args.kind : true));
      if (keep.length === s.events.length) return fail(ctx, 'emergency', name, 'No matching event.');
      return commit(ctx, { ...s, events: keep }, 'emergency', name, `Removed ${s.events.length - keep.length} event(s).`);
    }
    case 'set_time': {
      const minute = parseTime(args.time);
      if (minute === undefined) return fail(ctx, 'transport', name, 'Time must be HH:MM.');
      const day = DAYS.includes(args.day as never) ? (args.day as Scenario['day']) : s.day;
      return commit(ctx, { ...s, minute, day }, 'transport', name, `Clock set to ${clock(minute)} (${day === 'weekday' ? 'weekday' : day[0].toUpperCase() + day.slice(1)}).`);
    }
    case 'apply_intervention': {
      const kind = args.kind as InterventionKind;
      if (!INTERVENTION_KINDS.includes(kind)) return fail(ctx, 'transport', name, 'Unknown intervention.');
      const agent: AgentId = kind === 'flood-wall' ? 'water' : kind === 'staggered-exit' ? 'emergency' : 'transport';
      const enabled = args.enabled !== false;
      const others = s.interventions.filter((v) => v.kind !== kind);
      return commit(ctx, { ...s, interventions: enabled ? [...others, { id: kind, kind }] : others }, agent, name, `${INTERVENTIONS[kind].label} ${enabled ? 'switched on' : 'switched off'}.`);
    }
    case 'load_preset': {
      const preset = getPreset(String(args.preset));
      if (!preset) return fail(ctx, 'emergency', name, 'Unknown preset.');
      return commit(ctx, structuredClone(preset.scenario), 'emergency', name, `Loaded "${preset.label}".`);
    }
    case 'city_status': {
      const snap = snapshot(s);
      return { ok: true, time: clock(s.minute), day: s.day, events: s.events.map((e) => ({ id: e.id, kind: e.kind, place: getPlace(e.placeId)?.name, street: e.street, from: clock(e.start), to: clock(e.end), intensity: e.intensity })), interventions: s.interventions.map((v) => v.kind), scorecard: snap.scorecard, hotspots: snap.hotspots.map((h) => `${h.severity}: ${h.title}. ${h.detail}`), agents: snap.agents };
    }
    case 'suggest_fixes': {
      const suggestions = suggestInterventions(s);
      ctx.suggestions = suggestions;
      ctx.actions.push({ agent: 'transport', tool: name, summary: suggestions.length ? `Measured ${suggestions.length} possible fixes.` : 'No applicable fixes for this scenario.', ok: true });
      return { ok: true, fixes: suggestions.map((x) => ({ kind: x.kind, label: x.label, measuredBenefit: x.benefit })) };
    }
    default:
      return { ok: false, error: `Unknown tool ${name}.` };
  }
}
