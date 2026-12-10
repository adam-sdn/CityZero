import { getPlace } from '../leeds/places';
import { DAYS, EVENT_KINDS, INTERVENTION_KINDS, type EventKind, type InterventionKind, type Scenario, type ScenarioEvent } from './types';

export interface EventProfile {
  label: string;
  defaultPlace: string;
  places: string[];
  defaultStart: number;
  defaultEnd: number;
  /** Attendance by intensity 1–3 (people). 0 for capacity-only events. */
  attendance: [number, number, number];
  /** Share of attendees by arrival mode. */
  split: { walkFromStation: number; car: number; bus: number };
  description: string;
}

export const EVENT_PROFILES: Record<EventKind, EventProfile> = {
  'open-day': {
    label: 'University open day', defaultPlace: 'uni-leeds', places: ['uni-leeds', 'beckett-city'],
    defaultStart: 570, defaultEnd: 960, attendance: [6000, 12000, 20000],
    split: { walkFromStation: 0.55, car: 0.25, bus: 0.2 },
    description: 'Prospective students and families walk up from the station; Woodhouse Lane buses fill up.',
  },
  'match-day': {
    label: 'Match day', defaultPlace: 'elland-road', places: ['elland-road', 'headingley-stadium'],
    defaultStart: 900, defaultEnd: 1015, attendance: [20000, 30000, 37000],
    split: { walkFromStation: 0.3, car: 0.45, bus: 0.25 },
    description: 'Crowds arrive in the two hours before kick-off and leave in one wave at full time; nearby roads close.',
  },
  roadworks: {
    label: 'Roadworks', defaultPlace: 'briggate', places: [],
    defaultStart: 0, defaultEnd: 1440, attendance: [0, 0, 0],
    split: { walkFromStation: 0, car: 0, bus: 0 },
    description: 'Lane restrictions (1), heavy restrictions (2) or a full closure (3) on one street.',
  },
  concert: {
    label: 'Arena concert', defaultPlace: 'arena', places: ['arena'],
    defaultStart: 1170, defaultEnd: 1350, attendance: [6000, 10000, 13500],
    split: { walkFromStation: 0.5, car: 0.3, bus: 0.2 },
    description: 'Evening crowds between the arena, Merrion Street and the station.',
  },
  'christmas-market': {
    label: 'Christmas market & Light Night', defaultPlace: 'millennium-square', places: ['millennium-square', 'briggate'],
    defaultStart: 600, defaultEnd: 1260, attendance: [8000, 15000, 25000],
    split: { walkFromStation: 0.6, car: 0.25, bus: 0.15 },
    description: 'Heavy footfall through the shopping streets all day, peaking in the evening.',
  },
  flood: {
    label: 'River Aire flood (Storm Eva)', defaultPlace: 'kirkstall-road', places: ['kirkstall-road', 'leeds-station', 'royal-armouries'],
    defaultStart: 600, defaultEnd: 1320, attendance: [0, 0, 0],
    split: { walkFromStation: 0, car: 0, bus: 0 },
    description: 'The Aire overtops its banks along Kirkstall Road and the city-centre waterfront; water peaks mid-event.',
  },
};

export const INTERVENTIONS: Record<InterventionKind, { label: string; description: string; appliesTo: EventKind[] }> = {
  'flood-wall': { label: 'City-centre flood defences', description: 'Raised walls and movable weirs protect the waterfront between Holbeck and Leeds Dock.', appliesTo: ['flood'] },
  'park-and-ride': { label: 'Open park & ride', description: 'Shuttle buses from Elland Road and the edge of the city take 35% of event car trips off central roads.', appliesTo: ['match-day', 'concert', 'christmas-market', 'open-day'] },
  'staggered-exit': { label: 'Stagger the exit', description: 'Phased gates and fan zones spread the departing crowd over 90 minutes instead of 45.', appliesTo: ['match-day', 'concert'] },
  'bus-lane': { label: 'Temporary bus priority', description: 'Bus lanes and signal priority on main roads keep buses moving through congestion.', appliesTo: ['open-day', 'match-day', 'concert', 'christmas-market', 'roadworks'] },
  'diversion-signs': { label: 'Signed diversions', description: 'Early signage moves through-traffic onto the Inner Ring Road and cuts spill-over onto side streets.', appliesTo: ['roadworks', 'flood', 'match-day'] },
};

export interface Preset { id: string; label: string; description: string; scenario: Scenario }

const ev = (id: string, kind: EventKind, over: Partial<ScenarioEvent> = {}): ScenarioEvent => ({
  id, kind, placeId: EVENT_PROFILES[kind].defaultPlace, start: EVENT_PROFILES[kind].defaultStart,
  end: EVENT_PROFILES[kind].defaultEnd, intensity: 2, ...over,
});

export const PRESETS: Preset[] = [
  { id: 'weekday', label: 'Normal weekday', description: 'Morning rush hour on an ordinary Tuesday.', scenario: { minute: 495, day: 'weekday', events: [], interventions: [] } },
  { id: 'open-day', label: 'University open day', description: 'A Saturday open day at the University of Leeds.', scenario: { minute: 660, day: 'saturday', events: [ev('open-day', 'open-day', { intensity: 3 })], interventions: [] } },
  { id: 'match-day', label: 'Match day at Elland Road', description: 'Full time on a Saturday: 37,000 fans leave at once.', scenario: { minute: 1020, day: 'saturday', events: [ev('match', 'match-day', { intensity: 3 })], interventions: [] } },
  { id: 'roadworks', label: 'Headrow roadworks', description: 'Evening peak with The Headrow and Wellington Street restricted.', scenario: { minute: 1050, day: 'weekday', events: [ev('works-headrow', 'roadworks', { street: 'The Headrow', placeId: 'briggate', intensity: 3 }), ev('works-wellington', 'roadworks', { street: 'Wellington Street', placeId: 'leeds-station', intensity: 2 })], interventions: [] } },
  { id: 'christmas', label: 'Christmas Saturday', description: 'Christmas market crowds plus an arena concert.', scenario: { minute: 1110, day: 'saturday', events: [ev('market', 'christmas-market', { intensity: 3 }), ev('concert', 'concert', { intensity: 3 })], interventions: [] } },
  { id: 'storm-eva', label: 'Storm Eva replay', description: 'A Boxing Day-style flood: the Aire overtops along Kirkstall Road and the waterfront.', scenario: { minute: 900, day: 'saturday', events: [ev('eva', 'flood', { intensity: 3 })], interventions: [] } },
  { id: 'perfect-storm', label: 'Perfect storm', description: 'Match day, roadworks and a river flood at the same time.', scenario: { minute: 1020, day: 'saturday', events: [ev('match', 'match-day', { intensity: 3 }), ev('works-headrow', 'roadworks', { street: 'The Headrow', placeId: 'briggate', intensity: 2 }), ev('eva', 'flood', { intensity: 2 })], interventions: [] } },
];

export function getPreset(id: string): Preset | undefined {
  return PRESETS.find((preset) => preset.id === id);
}

export type Validation = { ok: true; scenario: Scenario } | { ok: false; issues: string[] };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Structural and semantic validation for scenarios from the browser or from AI tool calls. */
export function validateScenario(input: unknown): Validation {
  const issues: string[] = [];
  if (!isRecord(input)) return { ok: false, issues: ['Scenario must be an object.'] };
  const extra = (obj: Record<string, unknown>, allowed: string[], where: string) => {
    for (const key of Object.keys(obj)) if (!allowed.includes(key)) issues.push(`${where} has an unknown field "${key.slice(0, 40)}".`);
  };
  extra(input, ['minute', 'day', 'events', 'interventions'], 'Scenario');
  if (!int(input.minute, 0, 1439)) issues.push('minute must be an integer from 0 to 1439.');
  if (!DAYS.includes(input.day as never)) issues.push(`day must be one of ${DAYS.join(', ')}.`);
  const events = Array.isArray(input.events) ? input.events : (issues.push('events must be an array.'), []);
  const interventions = Array.isArray(input.interventions) ? input.interventions : (issues.push('interventions must be an array.'), []);
  if (events.length > 12) issues.push('At most 12 events at once.');
  const ids = new Set<string>();
  const cleanEvents: ScenarioEvent[] = [];
  events.forEach((e, i) => {
    if (!isRecord(e)) { issues.push(`events[${i}] must be an object.`); return; }
    const where = `events[${i}]`;
    extra(e, ['id', 'kind', 'placeId', 'start', 'end', 'intensity', 'street'], where);
    if (typeof e.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(e.id)) issues.push(`${where}.id must be 1–40 lowercase letters, digits or hyphens.`);
    else if (ids.has(e.id)) issues.push(`${where}.id is duplicated.`);
    else ids.add(e.id);
    if (!EVENT_KINDS.includes(e.kind as never)) issues.push(`${where}.kind is not a known event.`);
    if (typeof e.placeId !== 'string' || !getPlace(e.placeId)) issues.push(`${where}.placeId is not a known Leeds place.`);
    if (!int(e.start, 0, 1439)) issues.push(`${where}.start must be 0–1439.`);
    if (!int(e.end, 1, 2160)) issues.push(`${where}.end must be 1–2160.`);
    else if (typeof e.start === 'number' && (e.end as number) <= e.start) issues.push(`${where}.end must be after start.`);
    if (![1, 2, 3].includes(e.intensity as number)) issues.push(`${where}.intensity must be 1, 2 or 3.`);
    if (e.kind === 'roadworks' && (typeof e.street !== 'string' || !e.street.trim() || e.street.length > 80)) issues.push(`${where}.street is required for roadworks.`);
    if (e.street !== undefined && e.kind !== 'roadworks') issues.push(`${where}.street is only used for roadworks.`);
    cleanEvents.push({ id: String(e.id), kind: e.kind as EventKind, placeId: String(e.placeId), start: Number(e.start), end: Number(e.end), intensity: e.intensity as 1 | 2 | 3, ...(e.kind === 'roadworks' ? { street: String(e.street).trim() } : {}) });
  });
  const kinds = new Set<string>();
  interventions.forEach((v, i) => {
    if (!isRecord(v) || !INTERVENTION_KINDS.includes(v.kind as never)) { issues.push(`interventions[${i}].kind is not a known intervention.`); return; }
    extra(v, ['id', 'kind'], `interventions[${i}]`);
    if (typeof v.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(v.id)) issues.push(`interventions[${i}].id is invalid.`);
    if (kinds.has(v.kind as string)) issues.push(`interventions[${i}] duplicates ${v.kind}.`);
    kinds.add(v.kind as string);
  });
  if (issues.length) return { ok: false, issues };
  return {
    ok: true,
    scenario: {
      minute: input.minute as number, day: input.day as Scenario['day'], events: cleanEvents,
      interventions: (interventions as Record<string, unknown>[]).map((v) => ({ id: String(v.id), kind: v.kind as InterventionKind })),
    },
  };
}

export function hasIntervention(s: Scenario, kind: InterventionKind) {
  return s.interventions.some((v) => v.kind === kind);
}

export function clock(minute: number) {
  const m = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
