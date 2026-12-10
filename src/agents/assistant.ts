import { getPlace } from '../leeds/places';
import { snapshot, type Suggestion } from '../mobility/engine';
import { clock, EVENT_PROFILES } from '../mobility/scenario';
import type { AgentId, RouteResult, Scenario } from '../mobility/types';
import { chat, llmConfig, LlmError, type ChatMessage, type LlmConfig } from './llm';
import { planFromText } from './rules';
import { peakMinute, runTool, TOOL_SPECS, type AgentAction, type ToolContext } from './tools';

export interface AssistantRequest { message: string; scenario: Scenario; history?: { role: 'user' | 'assistant'; content: string }[] }

export interface AssistantReply {
  reply: string;
  scenario: Scenario;
  route?: RouteResult;
  suggestions?: Suggestion[];
  actions: AgentAction[];
  source: 'model' | 'rules';
  model?: string;
  /** Why the rule-based agents answered instead of the model, when they did. */
  fallbackReason?: string;
}

const AGENT_NAMES: Record<AgentId, string> = { transport: 'Transport', emergency: 'Emergency', healthcare: 'Healthcare', energy: 'Energy', water: 'Water' };

function describe(s: Scenario) {
  const events = s.events.map((e) => `${e.id}: ${EVENT_PROFILES[e.kind].label}${e.street ? ` on ${e.street}` : ''} at ${getPlace(e.placeId)?.name}, ${clock(e.start)}–${clock(e.end)}, intensity ${e.intensity}`);
  return `Clock ${clock(s.minute)} on a ${s.day}. Events: ${events.length ? events.join('; ') : 'none'}. Mitigations on: ${s.interventions.map((v) => v.kind).join(', ') || 'none'}.`;
}

const SYSTEM = `You are the coordination desk of CityZero, a digital twin of Leeds, UK. You speak for five specialist agents: Transport, Emergency, Healthcare, Energy and Water.
Rules:
- Change the scenario or answer questions only through the tools. Never invent numbers: quote figures returned by tools.
- For "what if" questions, add the events, then call city_status, then explain the impact.
- For journeys, call plan_route. Mention the minutes, the main streets, what it avoids and why.
- When asked what to do, call suggest_fixes and recommend the fixes with the biggest measured benefit; switch one on only if the user asks.
- If a tool returns an error, fix the arguments or explain the limitation.
- Reply in plain British English, at most 110 words. Start lines with the agent's name in bold when an agent is speaking, e.g. **Transport:**. The model is a planning illustration, not an official forecast.`;

/** Answers one request. Uses the configured model with tool calling; falls back to deterministic agents. */
export async function runAssistant(req: AssistantRequest, config: LlmConfig | undefined = llmConfig()): Promise<AssistantReply> {
  let fallbackReason = 'No AI model is configured, so the built-in rule-based agents answered.';
  if (config) {
    try {
      return await withModel(req, config);
    } catch (error) {
      fallbackReason = error instanceof LlmError ? `${error.message} The built-in rule-based agents answered instead.` : 'The AI model failed, so the built-in rule-based agents answered.';
    }
  }
  return { ...withRules(req), fallbackReason };
}

async function withModel(req: AssistantRequest, config: LlmConfig): Promise<AssistantReply> {
  const ctx: ToolContext = { scenario: structuredClone(req.scenario), actions: [] };
  const messages: ChatMessage[] = [
    { role: 'system', content: `${SYSTEM}\nCurrent scenario: ${describe(ctx.scenario)}` },
    ...(req.history ?? []).slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }) as ChatMessage),
    { role: 'user', content: req.message },
  ];
  let model = config.model;
  for (let round = 0; round < 6; round++) {
    const result = await chat(config, messages, TOOL_SPECS);
    model = result.model;
    const msg = result.message;
    messages.push(msg);
    if (!msg.tool_calls?.length) {
      return { reply: (msg.content ?? '').trim() || summarise(ctx), scenario: ctx.scenario, route: ctx.route, suggestions: ctx.suggestions, actions: ctx.actions, source: 'model', model };
    }
    for (const call of msg.tool_calls.slice(0, 8)) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(call.function.arguments || '{}'); } catch { /* handled as empty args */ }
      const output = runTool(ctx, call.function.name, args);
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(output).slice(0, 6000) });
    }
  }
  return { reply: summarise(ctx), scenario: ctx.scenario, route: ctx.route, suggestions: ctx.suggestions, actions: ctx.actions, source: 'model', model };
}

export function withRules(req: AssistantRequest): AssistantReply {
  const ctx: ToolContext = { scenario: structuredClone(req.scenario), actions: [] };
  const plan = planFromText(req.message);
  const timed = plan.some((c) => c.name === 'set_time' || c.name === 'load_preset');
  for (const call of plan) {
    if (call.name === 'city_status' && !timed) moveClockToNewEvent(ctx, req.scenario);
    runTool(ctx, call.name, call.args);
  }
  return { reply: summarise(ctx), scenario: ctx.scenario, route: ctx.route, suggestions: ctx.suggestions, actions: ctx.actions, source: 'rules' };
}

/** When an event was added without a time and the clock is outside it, look at its busiest moment. */
function moveClockToNewEvent(ctx: ToolContext, before: Scenario) {
  const added = ctx.scenario.events.filter((e) => !before.events.some((b) => b.id === e.id));
  const event = added[added.length - 1];
  if (!event) return;
  const active = ctx.scenario.minute >= event.start - 120 && ctx.scenario.minute < event.end + 45;
  const peak = peakMinute(event.kind, event.start, event.end);
  if (active || peak === undefined) return;
  const day = event.kind === 'open-day' || event.kind === 'match-day' ? 'saturday' : ctx.scenario.day;
  runTool(ctx, 'set_time', { time: clock(peak), day });
}

/** Plain-language reply built only from engine results. */
function summarise(ctx: ToolContext): string {
  const lines: string[] = [];
  for (const a of ctx.actions.filter((x) => x.tool !== 'plan_route' && x.tool !== 'suggest_fixes')) lines.push(`**${AGENT_NAMES[a.agent]}:** ${a.ok ? '' : 'Could not do that. '}${a.summary}`);
  if (ctx.route) lines.push(`**${ctx.route.mode === 'emergency' ? 'Healthcare' : 'Transport'}:** ${ctx.route.explanation}`);
  if (ctx.suggestions?.length) {
    const best = ctx.suggestions.filter((x) => x.gains > 0).slice(0, 2);
    lines.push(best.length ? `**Planner:** Best measured fixes: ${best.map((x) => `${x.label} (${x.benefit})`).join('; ')}.` : '**Planner:** None of the available fixes makes a measurable difference right now.');
  }
  const snap = snapshot(ctx.scenario);
  const urgent = snap.agents.filter((n) => n.severity !== 'info').slice(0, 3);
  for (const n of urgent) lines.push(`**${AGENT_NAMES[n.agent]}:** ${n.message}`);
  if (!lines.length) lines.push(`**Transport:** All clear at ${clock(ctx.scenario.minute)}. Ask me for a route, or add an event such as a match day, an open day or roadworks.`);
  return lines.join('\n');
}
