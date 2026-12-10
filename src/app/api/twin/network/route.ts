import { networkView } from '@/mobility/engine';
import { PLACES } from '@/leeds/places';
import { EVENT_PROFILES, INTERVENTIONS, PRESETS } from '@/mobility/scenario';
import { llmConfig, probeModel } from '@/agents/llm';

export const runtime = 'nodejs';

/** Static city description: drawable roads, places, event catalogue, presets and AI availability. */
export async function GET() {
  const ai = llmConfig();
  const probe = ai ? await probeModel(ai) : undefined;
  return Response.json({
    ok: true,
    network: networkView(),
    places: PLACES,
    events: EVENT_PROFILES,
    interventions: INTERVENTIONS,
    presets: PRESETS,
    ai: ai ? {
      enabled: true,
      reachable: probe?.reachable ?? false,
      reason: probe?.reason,
      model: ai.model,
      provider: ai.baseUrl.includes('models.github.ai') ? 'GitHub Models' : new URL(ai.baseUrl).host,
    } : { enabled: false, reachable: false },
  }, { headers: { 'Cache-Control': 'no-store' } });
}
