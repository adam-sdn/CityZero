import { PLACES, type Place } from '../leeds/places';
import { networkStreetNames } from '../mobility/engine';
import type { Mode } from '../mobility/types';

export interface PlannedCall { name: string; args: Record<string, unknown> }

/** Places mentioned in the text, in the order they appear. */
export function placesInText(text: string): Place[] {
  const lower = text.toLowerCase().replace(/[’]/g, "'");
  const hits: { place: Place; index: number; length: number }[] = [];
  for (const place of PLACES) {
    for (const alias of [place.name.toLowerCase(), ...place.aliases]) {
      const re = new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`, 'g');
      for (const m of lower.matchAll(re)) hits.push({ place, index: (m.index ?? 0) + m[1].length, length: alias.length });
    }
  }
  // Prefer longer, earlier matches; drop overlaps and repeats.
  hits.sort((a, b) => a.index - b.index || b.length - a.length);
  const out: Place[] = [];
  let until = -1;
  for (const h of hits) {
    if (h.index < until) continue;
    until = h.index + h.length;
    if (!out.some((p) => p.id === h.place.id)) out.push(h.place);
  }
  return out;
}

function modeIn(t: string): Mode | undefined {
  if (/wheelchair|pushchair|step[- ]free|buggy|pram|accessible|no stairs|mobility/.test(t)) return 'step-free';
  if (/ambulance|emergency|blue light|999/.test(t)) return 'emergency';
  if (/\b(walk|walking|on foot|stroll)\b/.test(t)) return 'walk';
  if (/\b(cycle|cycling|bike|bicycle)\b/.test(t)) return 'cycle';
  if (/\bbus(es)?\b/.test(t)) return 'bus';
  if (/\b(drive|driving|car|taxi)\b/.test(t)) return 'drive';
  return undefined;
}

function timeIn(t: string): string | undefined {
  const m = /\b(?:at|by|around|for)\s+(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\b/.exec(t) ?? /\b(\d{1,2}[:.]\d{2}\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm))\b/.exec(t);
  if (m) return m[1].replace('.', ':').replace(/\s+/g, '');
  if (/morning rush|morning peak|school run/.test(t)) return '08:15';
  if (/rush hour|evening peak|after work|home time/.test(t)) return '17:30';
  if (/full[- ]time|final whistle|after the (match|game)|leaving the (match|game)/.test(t)) return '17:00';
  if (/kick[- ]off/.test(t)) return '14:45';
  if (/lunch/.test(t)) return '12:30';
  if (/tonight|this evening/.test(t)) return '21:00';
  return undefined;
}

/** Deterministic interpretation of a request into the same validated tools the model uses. */
export function planFromText(text: string): PlannedCall[] {
  const t = text.toLowerCase();
  const calls: PlannedCall[] = [];
  const places = placesInText(text);

  if (/\b(reset|start over|clear (everything|all)|normal day)\b/.test(t)) calls.push({ name: 'load_preset', args: { preset: 'weekday' } });
  if (/perfect storm|everything at once/.test(t)) calls.push({ name: 'load_preset', args: { preset: 'perfect-storm' } });

  const day = /\bsunday\b/.test(t) ? 'sunday' : /\b(saturday|weekend)\b/.test(t) ? 'saturday' : /\b(weekday|monday|tuesday|wednesday|thursday|friday)\b/.test(t) ? 'weekday' : undefined;
  const time = timeIn(t);
  const addingMatch = /\b(match|football|game|kick[- ]off|leeds united|fans|cricket|rugby|rhinos)\b/.test(t);
  if (time || day) calls.push({ name: 'set_time', args: { time: time ?? (addingMatch ? '17:00' : '12:00'), ...(day ? { day } : addingMatch ? { day: 'saturday' } : {}) } });
  else if (addingMatch) calls.push({ name: 'set_time', args: { time: '17:00', day: 'saturday' } });

  const wantsRemoval = /\b(remove|cancel|stop|without|end the|clear)\b/.test(t);
  if (!wantsRemoval) {
    if (/open day|open-day|prospective students/.test(t)) calls.push({ name: 'add_event', args: { kind: 'open-day', place: /beckett/.test(t) ? 'beckett-city' : 'uni-leeds', intensity: 3 } });
    if (addingMatch) calls.push({ name: 'add_event', args: { kind: 'match-day', place: /headingley|cricket|rugby|rhinos/.test(t) ? 'headingley-stadium' : 'elland-road', intensity: /headingley|cricket|rugby|rhinos/.test(t) ? 2 : 3 } });
    if (/concert|gig|\barena\b/.test(t)) calls.push({ name: 'add_event', args: { kind: 'concert', intensity: 3 } });
    if (/christmas|light night|festive/.test(t)) calls.push({ name: 'add_event', args: { kind: 'christmas-market', intensity: 3 } });
    if (/flood|storm|\beva\b|river aire|aire (rises|bursts|overtops)|heavy rain/.test(t)) calls.push({ name: 'add_event', args: { kind: 'flood', intensity: /minor|small|light/.test(t) ? 1 : /eva|major|severe|worst|boxing day/.test(t) ? 3 : 2 } });
    if (/road ?works|closed|closes|closure|shut|lane restriction/.test(t)) {
      const street = streetIn(text);
      if (street) calls.push({ name: 'add_event', args: { kind: 'roadworks', street, intensity: /closed|closes|closure|shut/.test(t) ? 3 : 2 } });
    }
  } else {
    for (const [kind, re] of [['flood', /flood|storm/], ['match-day', /match|game/], ['roadworks', /road ?works/], ['concert', /concert/], ['open-day', /open day/], ['christmas-market', /christmas|market/]] as const) {
      if (re.test(t)) calls.push({ name: 'remove_event', args: { kind } });
    }
  }

  const enable = !/\b(turn off|switch off|disable|without|remove)\b/.test(t);
  for (const [kind, re] of [['flood-wall', /flood (wall|defen[cs]e)|defences/], ['park-and-ride', /park (and|&) ride/], ['staggered-exit', /stagger/], ['bus-lane', /bus (lane|priority)/], ['diversion-signs', /diversion/]] as const) {
    if (re.test(t)) calls.push({ name: 'apply_intervention', args: { kind, enabled: enable } });
  }

  const routeIntent = /\b(route|get (from|to)|way (from|to)|fastest|quickest|directions|how (do|can|should) (i|we|they|you) get|travel from|go from|best way)\b/.test(t) || (/\bfrom\b/.test(t) && /\bto\b/.test(t));
  if (routeIntent && places.length >= 2) {
    calls.push({ name: 'plan_route', args: { from: places[0].id, to: places[1].id, mode: modeIn(t) ?? 'drive' } });
  } else if (routeIntent && places.length === 1 && /\b(hospital|a&e|ambulance)\b/.test(t)) {
    calls.push({ name: 'plan_route', args: { from: places[0].id, to: 'lgi', mode: 'emergency' } });
  }

  if (/what should|suggest|fix|mitigat|recommend|reduce|improve|what can we do|help with|plan for/.test(t)) calls.push({ name: 'suggest_fixes', args: {} });
  calls.push({ name: 'city_status', args: {} });
  return calls;
}

function streetIn(text: string): string | undefined {
  // Longest real street name from the network that appears in the text.
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ')} `;
  let best: string | undefined;
  for (const name of streetNames()) {
    const n = name.toLowerCase();
    const bare = n.startsWith('the ') ? n.slice(4) : n;
    if ((lower.includes(` ${n} `) || lower.includes(` ${bare} `)) && (!best || name.length > best.length)) best = name;
  }
  return best;
}

let names: string[] | undefined;
function streetNames(): string[] {
  names ??= [...new Set(networkStreetNames().filter((n) => n.length >= 6 && /(street|road|lane|row|way|headrow|square|bridge|gyratory|terrace|place|avenue|parade|walk)$/i.test(n)))];
  return names;
}
