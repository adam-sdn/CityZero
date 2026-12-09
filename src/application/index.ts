import { randomUUID } from 'node:crypto';
import {
  validateSimulationCommand,
  type AgentActivity,
  type AgentReport,
  type ActionProposal,
  type CityState,
  type SimulationApiResponse,
  type SimulationCommand,
  type SimulationErrorResponse,
  type SimulationEvent,
  type SnapshotResponse,
} from '../contracts';
import { createCity, applyCommand, applyProposals } from '../simulation';
import { coordinateAgents } from '../ai';
import { attachLeedsGeography } from '../geospatial';

export interface Coordination {
  reports: AgentReport[];
  proposals: ActionProposal[];
  activities: AgentActivity[];
}

export type DecisionCoordinator = (state: CityState) => Promise<Coordination>;
// Retries use the current canonical snapshot. Retaining a historical state for
// every command would duplicate the growing run ledgers quadratically.
type CachedResponse = Omit<SnapshotResponse, 'state'> | Omit<SimulationErrorResponse, 'state'>;
interface CachedCommand { fingerprint: string; response: CachedResponse }
interface Session {
  state: CityState;
  queue: Promise<void>;
  commands: Map<string, CachedCommand>;
  pending: number;
}

function cacheResponse(response: SimulationApiResponse): CachedResponse {
  return response.ok
    ? { ok: true, outcomes: structuredClone(response.outcomes) }
    : { ok: false, error: structuredClone(response.error) };
}

function fingerprint(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(fingerprint).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, item]) => `${JSON.stringify(key)}:${fingerprint(item)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** One explicit process-local writer per run. Restarting the host clears sessions. */
export class CityzeroCoordinator {
  private sessions = new Map<string, Session>();

  constructor(private readonly decide: DecisionCoordinator = coordinateAgents) {}

  create(seed = 42, runId = `run-${randomUUID()}`, geography: 'schematic' | 'leeds' = 'schematic'): CityState {
    if (this.sessions.has(runId)) throw new Error('A run with this identifier already exists.');
    const initial = createCity(seed, runId);
    const state = geography === 'leeds' ? attachLeedsGeography(initial) : initial;
    const session: Session = { state, queue: Promise.resolve(), commands: new Map(), pending: 0 };
    this.sessions.set(state.runId, session);
    // Bound idle runs only; a queued/in-flight mutation must remain addressable.
    const unique = [...new Set(this.sessions.values())];
    if (unique.length > 64) {
      const idle = unique.find((candidate) => candidate !== session && candidate.pending === 0);
      if (idle) for (const [key, candidate] of this.sessions) {
        if (candidate === idle) this.sessions.delete(key);
      }
    }
    return structuredClone(state);
  }

  get(runId: string): CityState | undefined {
    const session = this.sessions.get(runId);
    return session && session.state.runId === runId ? structuredClone(session.state) : undefined;
  }

  async execute(input: unknown): Promise<SimulationApiResponse> {
    const checked = validateSimulationCommand(input);
    if (!checked.valid) return {
      ok: false,
      error: { code: 'INVALID_COMMAND', message: 'The simulation command is malformed.', issues: checked.issues },
    };
    // Admission and queued execution must observe the same validated request even
    // when an in-process caller still holds and changes the supplied object.
    const command = structuredClone(checked.value);
    const session = this.sessions.get(command.runId);
    if (!session) return {
      ok: false,
      error: { code: 'RUN_NOT_FOUND', message: 'This local run no longer exists. Create a new simulation.' },
    };

    session.pending++;
    const request = session.queue.then(() => this.commit(session, command))
      .finally(() => { session.pending--; });
    // A rejected request must not poison later operations on this run.
    session.queue = request.then(() => undefined, () => undefined);
    return request;
  }

  private async commit(session: Session, command: SimulationCommand): Promise<SimulationApiResponse> {
    const signature = fingerprint(command);
    const cached = session.commands.get(command.id);
    if (cached) {
      if (cached.fingerprint !== signature) return {
        ok: false,
        error: { code: 'DUPLICATE_ID', message: 'A command identifier cannot be reused with different content.' },
        state: structuredClone(session.state),
      };
      return structuredClone({ ...cached.response, state: session.state });
    }

    const result = applyCommand(session.state, command);
    if (result.error) {
      const response: SimulationApiResponse = { ok: false, error: result.error, state: structuredClone(session.state) };
      session.commands.set(command.id, { fingerprint: signature, response: cacheResponse(response) });
      return response;
    }

    session.state = result.state;
    let outcomes = result.outcomes;
    const adviceOnly = command.type === 'set_mobility_scenario';
    const shouldCoordinate = command.type === 'coordinate' || adviceOnly ||
      ((command.type === 'flood' || command.type === 'cascade' || command.type === 'step') && session.state.status === 'running');

    if (shouldCoordinate) {
      try {
        const observation = structuredClone(session.state);
        const coordination = await this.decide(observation);
        // A mobility scenario selection requests fresh planning advice, but does
        // not authorize the resulting recommendations to mutate city state.
        // Explicit coordination remains the action-application command.
        const applied = adviceOnly
          ? { state: session.state, outcomes: [] }
          : applyProposals(session.state, coordination.proposals);
        if (applied.error) throw new Error(applied.error.message);
        const previousIds = new Set(session.state.agentActivity.map((activity) => activity.id));
        const committedActivities = applied.state.agentActivity.filter((activity) => !previousIds.has(activity.id));
        session.state = {
          ...applied.state,
          agentReports: coordination.reports,
          agentActivity: [...session.state.agentActivity, ...coordination.activities, ...committedActivities].slice(-200),
        };
        outcomes = [...outcomes, ...applied.outcomes];
      } catch {
        // The incident/step remains committed, but a failed decision request applies no actions.
        const event: SimulationEvent = {
          id: `coordination-failed-${session.state.revision}`,
          tick: session.state.tick,
          type: 'system',
          severity: 'warning',
          message: 'Agent coordination failed. No unvalidated actions were executed; retry coordination.',
          entityIds: [],
        };
        session.state = {
          ...session.state,
          events: [...session.state.events, event].slice(-200),
        };
      }
    }

    this.sessions.set(session.state.runId, session);
    const response: SimulationApiResponse = {
      ok: true,
      state: structuredClone(session.state),
      outcomes: structuredClone(outcomes),
    };
    session.commands.set(command.id, { fingerprint: signature, response: cacheResponse(response) });
    return response;
  }
}

export function createCoordinator(decide?: DecisionCoordinator): CityzeroCoordinator {
  return new CityzeroCoordinator(decide);
}
