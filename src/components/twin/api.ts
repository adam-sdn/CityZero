import type { AgentAction } from '../../agents/tools';
import type { Briefing } from '../../agents/briefing';
import type { Place } from '../../leeds/places';
import type { EventProfile, Preset } from '../../mobility/scenario';
import type { EventKind, InterventionKind, Mode, NetworkView, RouteResult, Scenario, Snapshot } from '../../mobility/types';

export interface Suggestion { kind: InterventionKind; label: string; description: string; benefit: string; gains: number }

export interface CityMeta {
  network: NetworkView;
  places: Place[];
  events: Record<EventKind, EventProfile>;
  interventions: Record<InterventionKind, { label: string; description: string; appliesTo: EventKind[] }>;
  presets: Preset[];
  ai: { enabled: boolean; reachable: boolean; reason?: string; model?: string; provider?: string };
}

export interface AssistantResponse {
  reply: string;
  scenario: Scenario;
  route?: RouteResult;
  suggestions?: Suggestion[];
  actions: AgentAction[];
  source: 'model' | 'rules';
  model?: string;
  fallbackReason?: string;
}

type Envelope<T> = ({ ok: true } & T) | { ok: false; error: { code: string; message: string; issues?: string[] } };

async function call<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, body === undefined ? { cache: 'no-store', signal } : {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal,
  });
  let data: Envelope<T>;
  try { data = await response.json(); } catch { throw new Error(`The server answered ${response.status} without data.`); }
  if (!data.ok) throw new Error(data.error.issues?.length ? `${data.error.message} ${data.error.issues.join(' ')}` : data.error.message);
  return data as T;
}

export const api = {
  meta: () => call<CityMeta>('/api/twin/network'),
  snapshot: (scenario: Scenario, signal?: AbortSignal) => call<{ snapshot: Snapshot }>('/api/twin/snapshot', { scenario }, signal).then((r) => r.snapshot),
  route: (scenario: Scenario, from: string | [number, number], to: string | [number, number], mode: Mode) =>
    call<{ route: RouteResult }>('/api/twin/route', { scenario, from, to, mode }).then((r) => r.route),
  suggest: (scenario: Scenario) => call<{ suggestions: Suggestion[] }>('/api/twin/suggest', { scenario }).then((r) => r.suggestions),
  ask: (scenario: Scenario, message: string, history: { role: 'user' | 'assistant'; content: string }[]) =>
    call<AssistantResponse>('/api/twin/assistant', { scenario, message, history }),
  briefing: (scenario: Scenario) => call<{ briefing: Briefing }>('/api/twin/briefing', { scenario }).then((r) => r.briefing),
};
