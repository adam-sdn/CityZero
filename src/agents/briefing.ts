import { getPlace } from '../leeds/places';
import { snapshot, suggestInterventions } from '../mobility/engine';
import { clock, EVENT_PROFILES } from '../mobility/scenario';
import type { Scenario } from '../mobility/types';
import { chat, llmConfig, LlmError, type LlmConfig } from './llm';

export interface Briefing { title: string; markdown: string; source: 'model' | 'rules'; model?: string; fallbackReason?: string }

const n = (v: number) => v.toLocaleString('en-GB');

/** Facts the briefing may use. Both paths draw only on these numbers. */
function facts(s: Scenario) {
  const snap = snapshot(s);
  const fixes = suggestInterventions(s).filter((x) => x.gains > 0).slice(0, 3);
  const card = snap.scorecard;
  const events = s.events.map((e) => `${EVENT_PROFILES[e.kind].label}${e.street ? ` on ${e.street}` : ''} (${getPlace(e.placeId)?.name}, ${clock(e.start)}–${clock(e.end)})`);
  return { snap, fixes, card, events };
}

export function ruleBriefing(s: Scenario): Briefing {
  const { snap, fixes, card, events } = facts(s);
  const dayName = { weekday: 'weekday', saturday: 'Saturday', sunday: 'Sunday' }[s.day];
  const title = `CITYZERO briefing: Leeds at ${clock(s.minute)} on a ${dayName}`;
  const lines = [
    `## Situation`,
    events.length ? `Active scenario: ${events.join('; ')}.` : 'No events are active; this is a normal day.',
    s.interventions.length ? `Mitigations in force: ${s.interventions.map((v) => v.kind.replace(/-/g, ' ')).join(', ')}.` : '',
    '',
    '## Impact',
    `- About ${n(card.peopleInCore)} people in the city core; peak crowding ${n(card.peakCrowdPerHectare)} people per hectare.`,
    `- ${card.congestedRoadKm} km of road congested and ${card.closedRoadKm} km closed; typical trips take ${card.averageDelayPercent}% longer than free flow.`,
    `- Ambulances reach ${card.hospitalAccessPercent}% of the core within 8 minutes.`,
    card.floodedBuildings ? `- ${n(card.floodedBuildings)} buildings and ${n(card.peopleInFloodZone)} people are inside the flood extent.` : '',
    `- Estimated traffic emissions: ${card.co2TonnesPerHour} t CO₂ per hour.`,
    '',
    '## Hotspots',
    ...(snap.hotspots.length ? snap.hotspots.slice(0, 5).map((h) => `- **${h.severity}**: ${h.title}. ${h.detail}`) : ['- None.']),
    '',
    '## Recommended actions',
    ...(fixes.length ? fixes.map((f) => `- **${f.label}**: ${f.description} Measured effect: ${f.benefit}.`) : ['- No further mitigation makes a measurable difference.']),
    '',
    '_Modelled estimate from CityZero for planning discussion; not an official forecast._',
  ].filter((l) => l !== '');
  return { title, markdown: lines.join('\n'), source: 'rules' };
}

export async function makeBriefing(s: Scenario, config: LlmConfig | undefined = llmConfig()): Promise<Briefing> {
  const fallback = ruleBriefing(s);
  if (!config) return { ...fallback, fallbackReason: 'No AI model is configured; this briefing uses the built-in template.' };
  const { fixes, card, events, snap } = facts(s);
  try {
    const result = await chat(config, [
      { role: 'system', content: 'You write one-page briefings for Leeds City Council officers. Use only the facts given; never invent numbers, names or sources. British English. Markdown with the headings: Situation, Impact, Hotspots, Recommended actions. Under 260 words. End with the line: _Modelled estimate from CityZero for planning discussion; not an official forecast._' },
      { role: 'user', content: JSON.stringify({ time: clock(s.minute), day: s.day, events, mitigations: s.interventions.map((v) => v.kind), scorecard: card, hotspots: snap.hotspots.map((h) => `${h.severity}: ${h.title}. ${h.detail}`), agentNotes: snap.agents, measuredFixes: fixes.map((f) => ({ fix: f.label, what: f.description, effect: f.benefit })) }) },
    ], [], 25_000);
    const text = result.message.content?.trim();
    if (!text) throw new LlmError('The model returned an empty briefing.');
    return { title: fallback.title, markdown: text, source: 'model', model: result.model };
  } catch (error) {
    return { ...fallback, fallbackReason: error instanceof LlmError ? `${error.message} Showing the built-in template.` : 'The model failed; showing the built-in template.' };
  }
}
