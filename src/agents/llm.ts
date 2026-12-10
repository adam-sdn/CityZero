/**
 * Minimal OpenAI-compatible chat client (Chat Completions with tool calling).
 * Defaults to GitHub Models' free tier; set CITYZERO_AI_BASE_URL to use OpenAI directly.
 *
 *   CITYZERO_AI_API_KEY | GITHUB_TOKEN | OPENAI_API_KEY   credential (server-side only)
 *   CITYZERO_AI_BASE_URL   default https://models.github.ai/inference
 *   CITYZERO_AI_MODEL      default openai/gpt-4.1-mini
 *   CITYZERO_AI_DISABLED=1 force the rule-based agents
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }

export interface ToolSpec {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface LlmConfig { baseUrl: string; model: string; apiKey: string }

export function llmConfig(env: Record<string, string | undefined> = process.env): LlmConfig | undefined {
  if (env.CITYZERO_AI_DISABLED === '1') return undefined;
  const apiKey = env.CITYZERO_AI_API_KEY || env.GITHUB_TOKEN || env.OPENAI_API_KEY;
  if (!apiKey) return undefined;
  const baseUrl = (env.CITYZERO_AI_BASE_URL || (env.OPENAI_API_KEY && !env.GITHUB_TOKEN && !env.CITYZERO_AI_API_KEY ? 'https://api.openai.com/v1' : 'https://models.github.ai/inference')).replace(/\/$/, '');
  const model = env.CITYZERO_AI_MODEL || (baseUrl.includes('models.github.ai') ? 'openai/gpt-4.1-mini' : 'gpt-4.1-mini');
  return { baseUrl, model, apiKey };
}

export class LlmError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

export interface ChatResult { message: ChatMessage; model: string }

/** One chat completion. Throws LlmError on transport errors, timeouts or malformed replies. */
export async function chat(config: LlmConfig, messages: ChatMessage[], tools: ToolSpec[] = [], timeoutMs = 20_000): Promise<ChatResult> {
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model: config.model, messages, temperature: 0.2, ...(tools.length ? { tools, tool_choice: 'auto', parallel_tool_calls: true } : {}) }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
  } catch (error) {
    throw new LlmError(error instanceof Error && error.name === 'TimeoutError' ? 'The model did not answer in time.' : 'The model service could not be reached.');
  }
  const text = await response.text();
  if (!response.ok) throw new LlmError(`The model service returned ${response.status}.`, response.status);
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw new LlmError('The model service returned a non-JSON reply.'); }
  const choice = (body as { choices?: { message?: ChatMessage }[] }).choices?.[0]?.message;
  if (!choice || (choice.content == null && !choice.tool_calls?.length)) throw new LlmError('The model reply had no content.');
  return { message: { role: 'assistant', content: choice.content ?? null, ...(choice.tool_calls?.length ? { tool_calls: choice.tool_calls } : {}) }, model: (body as { model?: string }).model ?? config.model };
}

export interface ProbeResult { reachable: boolean; reason?: string }
let probeCache: { key: string; at: number; result: ProbeResult } | undefined;

/** Checks with one tiny request that the configured model answers; cached so the dashboard can show honest status. */
export async function probeModel(config: LlmConfig, ttlMs = 300_000, now = Date.now()): Promise<ProbeResult> {
  const key = `${config.baseUrl}|${config.model}`;
  if (probeCache && probeCache.key === key && now - probeCache.at < ttlMs) return probeCache.result;
  let result: ProbeResult;
  try {
    await chat(config, [{ role: 'user', content: 'Reply with the single word: ready' }], [], 8_000);
    result = { reachable: true };
  } catch (error) {
    result = { reachable: false, reason: error instanceof Error ? error.message : 'The model could not be checked.' };
  }
  probeCache = { key, at: now, result };
  return result;
}
