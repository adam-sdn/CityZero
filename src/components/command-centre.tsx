"use client";

import { useCallback, useEffect, useRef, useState, type ElementType } from "react";
import {
  Activity, ArrowRight, Bot, Check, ChevronRight,
  CircleHelp, Clock3, Droplets, HeartPulse, Info, Layers, LayoutDashboard,
  LoaderCircle, Map, Network, Pause, Play, Radio, RefreshCw, RotateCcw,
  Route, ShieldCheck, Siren, SkipForward, Users, Waves, X, Zap,
} from "lucide-react";
import { RUNTIME_AGENT_KINDS } from "../contracts";
import type {
  CityState, CommandContext, FloodSeverity, MobilityScenarioId, RuntimeAgentKind,
  SimulationApiResponse, SimulationCommand,
} from "../contracts";
import { MOBILITY_SCENARIOS } from "../simulation/mobility";
import { CityMap } from "./city-map";

type CommandInput = {
  [Kind in SimulationCommand["type"]]: Omit<Extract<SimulationCommand, { type: Kind }>, keyof CommandContext>
}[SimulationCommand["type"]];

const agentMeta: Record<RuntimeAgentKind, { label: string; short: string; icon: ElementType; color: string }> = {
  emergency: { label: "Emergency response", short: "Emergency", icon: Siren, color: "var(--red)" },
  transport: { label: "Transport & routing", short: "Transport", icon: Route, color: "var(--blue)" },
  energy: { label: "Energy & utilities", short: "Energy", icon: Zap, color: "var(--amber)" },
  healthcare: { label: "Healthcare operations", short: "Healthcare", icon: HeartPulse, color: "var(--color-healthcare)" },
  water: { label: "Water management", short: "Water", icon: Droplets, color: "var(--blue)" },
};

const formatNumber = (value: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(value);
const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const tickLabel = (tick: number) => `T+${String(tick).padStart(3, "0")}`;
const facilityLabel = (kind: string) => kind === "hospital" ? "Hospital" : kind === "substation" ? "Power substation" : "Water pump";
const conditionClass = (value: number) => value < 35 ? "danger" : value < 75 ? "warning" : "";
const REQUEST_TIMEOUT_MS = 12_000;

function CityZeroMark({ size = 30 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" fill="none">
    <path d="M16 2 29 9.5v13L16 30 3 22.5v-13L16 2Z" stroke="currentColor" strokeWidth="1.5" />
    <path d="m8.5 12 7.5-4.5 7.5 4.5v8L16 24.5 8.5 20v-8Z" fill="currentColor" opacity=".2" />
    <path d="m9 12 7 4 7-4M16 16v8M16 7v5M9 20l4-2M23 20l-4-2" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="16" cy="16" r="2.3" fill="currentColor" />
  </svg>;
}

function Metric({ label, value, unit, icon: Icon, hint, warning = "" }: {
  label: string; value: string; unit?: string; icon: ElementType; hint: string; warning?: string;
}) {
  return <section className="metric-card" aria-label={label}>
    <div className="metric-top"><span>{label}</span><Icon size={15} strokeWidth={1.5} className="metric-icon" aria-hidden="true" /></div>
    <div className="metric-main"><span className="metric-value">{value}</span>{unit && <span className="metric-unit">{unit}</span>}</div>
    <div className={`metric-bottom ${warning}`}><span className="status-dot" />{hint}</div>
  </section>;
}

export function CommandCentre() {
  const [city, setCity] = useState<CityState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<SimulationCommand["type"] | "refresh" | null>(null);
  const [needsReconciliation, setNeedsReconciliation] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [districtId, setDistrictId] = useState("");
  const [severity, setSeverity] = useState<FloodSeverity>(2);
  const [showFlood, setShowFlood] = useState(true);
  const [selectedAgent, setSelectedAgent] = useState<RuntimeAgentKind | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const cityRef = useRef<CityState | null>(null);
  const busyRef = useRef(false);
  const reconciliationRef = useRef(false);
  const requestsRef = useRef(new Set<AbortController>());
  const aliveRef = useRef(true);
  const [announcement, setAnnouncement] = useState("");

  const requestSnapshot = useCallback(async (url: string, options: RequestInit = {}, parentSignal?: AbortSignal) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (parentSignal?.aborted) controller.abort();
    else parentSignal?.addEventListener("abort", abort, { once: true });
    requestsRef.current.add(controller);
    let timedOut = false;
    const deadline = window.setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, { ...options, cache: "no-store", signal: controller.signal });
      const body = await response.json() as SimulationApiResponse;
      return { status: response.status, body };
    } catch (reason) {
      if (timedOut) throw new Error("The city took too long to respond. Please try again.");
      throw reason;
    } finally {
      window.clearTimeout(deadline);
      requestsRef.current.delete(controller);
      parentSignal?.removeEventListener("abort", abort);
    }
  }, []);

  const applySnapshot = useCallback((state: CityState) => {
    reconciliationRef.current = false;
    setNeedsReconciliation(false);
    cityRef.current = state;
    setCity(state);
    try { sessionStorage.setItem("cityzero:run-id", state.runId); } catch { /* Storage is optional. */ }
    setDistrictId((value) => state.districts.some((district) => district.id === value) ? value : state.districts[0]?.id ?? "");
    setSelectedId((value) => value && [...state.facilities, ...state.districts, ...state.roads].some((entity) => entity.id === value) ? value : null);
  }, []);

  const refresh = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setPending("refresh");
    setError(null);
    try {
      const run = cityRef.current?.runId;
      let response = await requestSnapshot(`/api/simulation${run ? `?runId=${encodeURIComponent(run)}` : "?geography=leeds"}`);
      if (response.status === 404 && run) response = await requestSnapshot("/api/simulation?geography=leeds");
      if (!aliveRef.current) return;
      const { body } = response;
      if (!body.ok) throw new Error(body.error.message);
      applySnapshot(body.state);
      setAnnouncement("City state refreshed.");
    } catch (reason) {
      if (aliveRef.current) setError(reason instanceof Error ? reason.message : "Could not refresh the city. Please try again.");
    } finally {
      busyRef.current = false;
      if (aliveRef.current) {
        setPending(null);
        setLoading(false);
      }
    }
  }, [applySnapshot, requestSnapshot]);

  useEffect(() => {
    aliveRef.current = true;
    const controller = new AbortController();
    async function initialise() {
      let rememberedRun: string | null = null;
      try { rememberedRun = sessionStorage.getItem("cityzero:run-id"); } catch { /* Start a fresh run if storage is disabled. */ }
      try {
        let response = await requestSnapshot(`/api/simulation${rememberedRun ? `?runId=${encodeURIComponent(rememberedRun)}` : "?geography=leeds"}`, {}, controller.signal);
        if (response.status === 404 && rememberedRun) response = await requestSnapshot("/api/simulation?geography=leeds", {}, controller.signal);
        const { body } = response;
        if (!body.ok) throw new Error(body.error.message);
        if (aliveRef.current && !controller.signal.aborted) applySnapshot(body.state);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "The simulation could not be reached.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void initialise();
    return () => {
      aliveRef.current = false;
      controller.abort();
      requestsRef.current.forEach((request) => request.abort());
    };
  }, [applySnapshot, requestSnapshot]);

  const send = useCallback(async (input: CommandInput) => {
    const current = cityRef.current;
    if (!current || busyRef.current || (reconciliationRef.current && input.type !== "reset")) return;
    busyRef.current = true;
    setPending(input.type);
    setError(null);
    const command: SimulationCommand = {
      ...input, id: `ui-${crypto.randomUUID()}`, runId: current.runId, expectedRevision: current.revision,
    };
    let authoritativeError = false;
    try {
      const { body } = await requestSnapshot("/api/simulation", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command),
      });
      if (!aliveRef.current) return;
      if (!body.ok) {
        if (body.state) applySnapshot(body.state);
        authoritativeError = true;
        throw new Error(body.error.message);
      }
      applySnapshot(body.state);
      if (input.type !== "step") {
        const applied = body.outcomes.filter((outcome) => outcome.status === "applied").length;
        setAnnouncement(input.type === "coordinate" ? `Response coordinated. ${applied} actions applied.` : `City updated: ${input.type}.`);
      }
    } catch (reason) {
      if (aliveRef.current) {
        if (!authoritativeError) {
          reconciliationRef.current = true;
          setNeedsReconciliation(true);
        }
        setError(authoritativeError && reason instanceof Error ? reason.message : "The city did not confirm this command. Refresh before continuing.");
      }
    } finally {
      busyRef.current = false;
      if (aliveRef.current) setPending(null);
    }
  }, [applySnapshot, requestSnapshot]);

  // A single timeout follows each authoritative response. No command overlaps,
  // and render timers never advance state without a validated server command.
  useEffect(() => {
    if (city?.status !== "running" || pending || error || needsReconciliation) return;
    const timer = window.setTimeout(() => { void send({ type: "step", ticks: 1 }); }, 1800);
    return () => window.clearTimeout(timer);
  }, [city?.status, city?.revision, pending, error, needsReconciliation, send]);

  if (loading || !city) return <main className="loading-screen">
    <div className="loading-content">
      <div className="rail-brand"><CityZeroMark size={46} /></div>
      <p className="eyebrow">CITYZERO / COMMAND CENTRE</p>
      <h1>{error ? "Connection interrupted" : "Bringing the city online"}</h1>
      <p>{error ?? "Preparing a synthetic city and its five response agents. Every decision starts with the same city state."}</p>
      {!error && <div className="loading-line" aria-label="Loading simulation"><span /></div>}
      {error && <button className="button primary" onClick={() => void refresh()} disabled={!!pending}><RefreshCw size={14}  aria-hidden="true" />Reconnect to city</button>}
    </div>
  </main>;

  const population = city.districts.reduce((sum, district) => sum + district.population, 0);
  const evacuated = city.districts.reduce((sum, district) => sum + district.evacuated, 0);
  const infrastructureHealth = average(city.facilities.map((facility) => facility.health));
  const operational = city.facilities.filter((facility) => facility.status === "operational").length;
  const openRoads = city.roads.filter((road) => road.status === "open").length;
  const availableResources = city.resources.filter((resource) => resource.status === "available").length;
  const mobility = city.mobility;
  const vehicleDemand = mobility?.flows.reduce((sum, flow) => sum + flow.vehicleDemandPerTick, 0) ?? 0;
  const vehicleCapacity = mobility?.flows.reduce((sum, flow) => sum + flow.vehicleCapacityPerTick, 0) ?? 0;
  const vehicleServed = mobility?.flows.reduce((sum, flow) => sum + flow.vehicleServedPerTick, 0) ?? 0;
  const pedestrianDemand = mobility?.flows.reduce((sum, flow) => sum + flow.pedestrianDemandPerTick, 0) ?? 0;
  const pedestrianCapacity = mobility?.flows.reduce((sum, flow) => sum + flow.pedestrianCapacityPerTick, 0) ?? 0;
  const pedestrianServed = mobility?.flows.reduce((sum, flow) => sum + flow.pedestrianServedPerTick, 0) ?? 0;
  const pedestrianUnserved = mobility?.flows.reduce((sum, flow) => sum + flow.pedestrianUnservedPerTick, 0) ?? 0;
  const mobilityReport = [...city.agentReports].reverse().find((entry) => entry.agentId === "transport");
  const activeIncidents = city.incidents.filter((incident) => incident.status === "active");
  const affectedDistricts = city.districts.filter((district) => district.floodLevel > 0);
  const selectedFacility = city.facilities.find((facility) => facility.id === selectedId);
  const selectedDistrict = city.districts.find((district) => district.id === selectedId);
  const selectedRoad = city.roads.find((road) => road.id === selectedId);
  const report = selectedAgent ? [...city.agentReports].reverse().find((entry) => entry.agentId === selectedAgent) : null;
  const targetName = (id: string) => city.facilities.find((item) => item.id === id)?.name
    ?? city.districts.find((item) => item.id === id)?.name
    ?? city.roads.find((item) => item.id === id)?.name ?? id;
  const recentEvents = city.events.slice(-8).reverse();
  const busy = !!pending;
  const mutationBlocked = busy || needsReconciliation;

  return <div className="app-shell">
    <a href="#main-content" className="skip-link">Skip to command centre</a>
    <div className="sr-only" aria-live="polite" role="status">{announcement}</div>
    <aside className="rail" aria-label="Workspace navigation">
      <a href="#main-content" className="rail-brand" aria-label="CityZero home"><CityZeroMark /></a>
      <nav className="rail-nav">
        <a href="#main-content" className="rail-link active" aria-label="Command centre" title="Command centre"><LayoutDashboard size={19} strokeWidth={1.6}  aria-hidden="true" /></a>
        <a href="#digital-twin" className="rail-link" aria-label="City digital twin" title="City digital twin"><Map size={19} strokeWidth={1.6}  aria-hidden="true" /></a>
        <a href="#infrastructure" className="rail-link" aria-label="Infrastructure" title="Infrastructure"><Network size={19} strokeWidth={1.6}  aria-hidden="true" /></a>
        <a href="#agents" className="rail-link" aria-label="Response agents" title="Response agents"><Bot size={19} strokeWidth={1.6}  aria-hidden="true" /></a>
        <a href="#timeline" className="rail-link" aria-label="Event timeline" title="Event timeline"><Activity size={19} strokeWidth={1.6}  aria-hidden="true" /></a>
      </nav>
      <div className="rail-bottom mono">LOCAL ENVIRONMENT · V0.1</div>
      <button className="rail-link" aria-label="About this simulation" aria-expanded={showInfo} onClick={() => setShowInfo(!showInfo)}><CircleHelp size={19} strokeWidth={1.6}  aria-hidden="true" /></button>
    </aside>

    <div className="workspace">
      <header className="topbar">
        <div className="wordmark">CITY<span>ZERO</span><div className="topbar-path">/<span>Workspace</span><ChevronRight size={11}  aria-hidden="true" /><b>Command centre</b></div></div>
        <div className="topbar-right"><div className="environment-label"><span className="status-dot" />LOCAL SIMULATION</div><div className="operator"><div className="operator-avatar mono">OP</div><span>Operator</span></div></div>
      </header>

      <main className="main-content" id="main-content">
        <div className="heading-row">
          <div><p className="eyebrow">CITYZERO / URBAN INTELLIGENCE</p><h1>Urban resilience, in operation</h1><p className="page-description">A source-derived view of Leeds, linked to a deterministic city simulation. Inspect infrastructure, test incidents, and trace every validated response.</p></div>
          <div className="heading-actions"><span className="run-badge"><span className="status-dot" />{city.status === "running" ? "Simulation running" : city.status === "paused" ? "Simulation paused" : "City ready"}</span><button className="button" onClick={() => void send({ type: "reset", seed: city.seed })} disabled={busy}><RotateCcw size={13}  aria-hidden="true" />Reset city</button></div>
        </div>

        {showInfo && <div className="info-banner"><Info size={17}  aria-hidden="true" /><span>This is a synthetic city with deterministic, offline response policies. Running the city advances logical time; floods and recovery update real simulation state. No live services or paid AI providers are connected.</span><button className="detail-dismiss" aria-label="Close simulation information" onClick={() => setShowInfo(false)}><X size={16}  aria-hidden="true" /></button></div>}
        {(error || needsReconciliation) && <div className="error-banner" role="alert"><Info size={17}  aria-hidden="true" /><span>{error ?? "Refresh the city before continuing."}</span><button onClick={() => void refresh()} disabled={busy}>Refresh state</button>{error && <button aria-label="Dismiss error" onClick={() => setError(null)}><X size={14}  aria-hidden="true" /></button>}</div>}

        <div className="geographic-mode-note"><Info size={16} aria-hidden="true" /><span>{city.geography ? "Leeds-linked exercise. Geography is source-derived; population, resources, utility networks and operational conditions are synthetic simulation values." : "Preserved lab run. The Leeds map shows real geography, but this run has no geographic incident links."}</span>{!city.geography && <button className="button" disabled={busy || needsReconciliation} onClick={() => void send({ type: "enable_leeds" })}>Enable Leeds context</button>}</div>

        <div className="metrics-row">
          <Metric label="City population" value={formatNumber(population)} unit="residents" icon={Users} hint={evacuated ? `${formatNumber(evacuated)} residents evacuated` : `${city.districts.length} districts connected`} />
          <Metric label="Infrastructure health" value={`${Math.round(infrastructureHealth)}%`} icon={Activity} hint={`${operational} of ${city.facilities.length} facilities operational`} warning={conditionClass(infrastructureHealth)} />
          <Metric label="Road availability" value={`${city.roads.length ? Math.round(openRoads / city.roads.length * 100) : 0}%`} icon={Route} hint={`${city.roads.length - openRoads} restricted or blocked routes`} warning={openRoads < city.roads.length ? "warning" : ""} />
          <Metric label="Response resources" value={String(availableResources)} unit={`/ ${city.resources.length} available`} icon={ShieldCheck} hint={`${city.resources.length - availableResources} units deployed`} warning={availableResources === 0 ? "warning" : ""} />
        </div>

        <div className="operations-grid">
          <div className="map-column">
            <section className="panel map-panel" id="digital-twin" aria-labelledby="map-title">
              <div className="panel-heading"><h2 className="panel-title" id="map-title"><Layers size={15}  aria-hidden="true" />City digital twin</h2><div className="map-tools"><div className="map-segment" aria-label="Map display"><button aria-pressed={!showFlood} onClick={() => setShowFlood(false)}>Infrastructure</button><button aria-pressed={showFlood} onClick={() => setShowFlood(true)}>Flood overlay</button></div><span className="panel-note live"><span className="status-dot" />LIVE STATE</span></div></div>
              <CityMap state={city} selectedId={selectedId} onSelect={setSelectedId} showFlood={showFlood} />
              <div className="map-legend"><span className="legend-item" style={{ color: "var(--teal)" }}><span className="legend-symbol" />Operational</span><span className="legend-item" style={{ color: "var(--amber)" }}><span className="legend-symbol" />Degraded</span><span className="legend-item" style={{ color: "var(--red)" }}><span className="legend-symbol" />Offline</span><span className="legend-item"><span className="legend-symbol water" />Flood coverage</span><span className="legend-item legend-last mono">{city.districts.length} DISTRICTS / {city.facilities.length} FACILITIES</span></div>
              <div className="map-footer"><div className="playback-controls"><button className={`button ${city.status !== "running" ? "primary" : ""}`} disabled={mutationBlocked} onClick={() => void send({ type: city.status === "running" ? "pause" : "start" })}>{pending === "start" || pending === "pause" ? <LoaderCircle size={12}  aria-hidden="true" /> : city.status === "running" ? <Pause size={12}  aria-hidden="true" /> : <Play size={12}  aria-hidden="true" />}{city.status === "running" ? "Pause" : "Run simulation"}</button><button className="button" disabled={mutationBlocked} onClick={() => void send({ type: "step", ticks: 1 })}><SkipForward size={12}  aria-hidden="true" />Step</button></div><div className="simulation-clock mono"><Clock3 size={13}  aria-hidden="true" /><span className="clock-caption">SIMULATION TIME</span>{tickLabel(city.tick)}<span className="clock-caption">/ REV {city.revision}</span></div></div>
            </section>

          </div>

          <div className="side-column">
            <section className="panel scenario-panel" aria-labelledby="scenario-title"><div className="panel-heading"><h2 className="panel-title" id="scenario-title"><Waves size={15}  aria-hidden="true" />Scenario controls</h2><span className="panel-note mono">SCN / 001</span></div><div className="scenario-body">
              <div className="scenario-name"><div><span className="scenario-label">River flood</span><span className="scenario-subtitle">Test the city under pressure</span></div><span className="scenario-icon"><Waves size={19} strokeWidth={1.4}  aria-hidden="true" /></span></div>
              {activeIncidents.length > 0 && <div className="incident-banner"><strong>{activeIncidents.length} active flood {activeIncidents.length === 1 ? "incident" : "incidents"}</strong><br />{affectedDistricts.length} districts affected. Agents coordinate after each running step.</div>}
              <label htmlFor="flood-district" className="field-label">Target district<span> {city.districts.length} available</span></label><select className="scenario-select" id="flood-district" name="flood-district" value={districtId} onChange={(event) => setDistrictId(event.target.value)} disabled={busy}>{city.districts.map((district) => <option key={district.id} value={district.id}>{district.name}</option>)}</select>
              <label htmlFor="flood-severity" className="field-label">Incident severity<strong>{severity === 1 ? "Critical · P1" : severity === 2 ? "Moderate · P2" : "Minor · P3"}</strong></label><input id="flood-severity" name="flood-severity" className="severity-control" type="range" min="1" max="3" step="1" value={4 - severity} aria-valuetext={severity === 1 ? "Critical severity 1" : severity === 2 ? "Moderate severity 2" : "Minor severity 3"} onChange={(event) => setSeverity((4 - Number(event.target.value)) as FloodSeverity)} disabled={busy} /><div className="range-caption"><span>MINOR</span><span>MODERATE</span><span>CRITICAL</span></div>
              <div className="scenario-buttons"><button className="button danger" disabled={mutationBlocked || !districtId} onClick={() => void send({ type: "flood", districtId, severity })}><Waves size={14}  aria-hidden="true" />{pending === "flood" ? "Triggering flood…" : "Trigger flood event"}<ArrowRight size={13}  aria-hidden="true" /></button><button className="button cascade" disabled={mutationBlocked} onClick={() => void send({ type: "cascade" })}><Siren size={14} aria-hidden="true" />{pending === "cascade" ? "Starting cascade…" : "Trigger cascade scenario"}</button><p className="cascade-note">Two simultaneous flood sources test connected roads, power, water and healthcare. Agents assess the resulting state.</p><button className="button primary" disabled={mutationBlocked} onClick={() => void send({ type: "coordinate" })}><Network size={14}  aria-hidden="true" />{pending === "coordinate" ? "Coordinating…" : "Coordinate response"}</button><button className="button ghost" disabled={mutationBlocked} onClick={() => void send({ type: "recover" })}><RefreshCw size={12}  aria-hidden="true" />Advance recovery</button></div>
              <div className="mobility-control">
                <label htmlFor="mobility-scenario" className="field-label">Urban movement scenario</label>
                <select id="mobility-scenario" name="mobility-scenario" className="scenario-select" value={mobility?.scenarioId ?? ""} disabled={mutationBlocked} onChange={(event) => void send({ type: "set_mobility_scenario", scenarioId: (event.target.value || null) as MobilityScenarioId | null })}>
                  <option value="">Baseline city movement</option>
                  {MOBILITY_SCENARIOS.map((scenario) => <option value={scenario.id} key={scenario.id}>{scenario.name}</option>)}
                </select>
                {mobility?.scenarioId ? <>
                  <p className="mobility-focus">{MOBILITY_SCENARIOS.find((scenario) => scenario.id === mobility.scenarioId)?.focus} · {mobility.phase} · {tickLabel(mobility.assessedAtTick)}</p>
                  <div className="mobility-metrics" aria-label="Synthetic mobility scenario estimates">
                    <div><span>Vehicles per tick</span><strong className="mono">{formatNumber(vehicleDemand)} demand / {formatNumber(vehicleServed)} served</strong><small>Estimated movement · modeled capacity {formatNumber(vehicleCapacity)}</small></div>
                    <div><span>Pedestrians per tick</span><strong className="mono">{formatNumber(pedestrianDemand)} demand / {formatNumber(pedestrianServed)} served</strong><small>Estimated movement · modeled capacity {formatNumber(pedestrianCapacity)}</small></div>
                  </div>
                  {pedestrianUnserved > 0 && <p className="mobility-unserved">{formatNumber(pedestrianUnserved)} pedestrian movements exceed the modeled corridor capacity this tick.</p>}
                  <p className="mobility-provenance">Scenario estimates only. Demand is synthetic and deterministic; corridors are coarse simulation links, not measured Leeds counts or street-level forecasts.</p>
                  <button className="button mobility-coordinate" disabled={mutationBlocked} onClick={() => void send({ type: "coordinate" })}><Route size={13} aria-hidden="true" />{pending === "coordinate" ? "Coordinating agents…" : "Coordinate response · actions may apply"}</button>
                  <p className="mobility-provenance">Valid agent proposals may change simulation state. Review applied and rejected outcomes in the Response agents panel.</p>
                  {mobilityReport && <div className="mobility-advice" aria-live="polite"><strong>Transport agent · corridor advice</strong><p>{mobilityReport.summary}</p>{mobilityReport.observations.filter((observation) => observation.includes("synthetic scenario estimate") || observation.includes("heuristic")).map((observation, index) => <p key={index}>{observation}</p>)}{mobilityReport.proposals.filter((proposal) => proposal.agentId === "transport").map((proposal) => <div className="mobility-proposal" key={proposal.id}><b>Proposed {proposal.kind.replaceAll("_", " ")}</b><p>{proposal.reason}</p><p>{proposal.expectedImpact}</p></div>)}</div>}
                </> : <p className="mobility-provenance">Select a scenario to compare synthetic pedestrian and vehicle pressure on the city’s modelled corridors.</p>}
              </div>
              <div className="scenario-footnote"><Info size={12}  aria-hidden="true" /><span>Simulation only. Floods affect roads, utilities and healthcare. Every response is validated before it changes the city.</span></div>
            </div></section>

            <section className="panel" id="agents" aria-labelledby="agents-title"><div className="panel-heading"><h2 className="panel-title" id="agents-title"><Bot size={15}  aria-hidden="true" />Response agents</h2><span className="panel-note live"><span className="status-dot" />5 READY</span></div><div className="agent-roster">{RUNTIME_AGENT_KINDS.map((kind) => {
              const meta = agentMeta[kind];
              const Icon = meta.icon;
              const activity = [...city.agentActivity].reverse().find((entry) => entry.agentId === kind);
              const stateLabel = activity?.status === "applied" ? "Applied" : activity?.status === "proposed" ? "Proposed" : activity?.status === "rejected" ? "Rejected" : activity?.status === "observing" ? "Observing" : "Standby";
              return <div key={kind}><button className={`agent-row agent-row-button${selectedAgent === kind ? " selected" : ""}`} aria-expanded={selectedAgent === kind} aria-controls={`agent-report-${kind}`} onClick={() => setSelectedAgent(selectedAgent === kind ? null : kind)}><span className="agent-avatar" style={{ color: meta.color }}><Icon size={15} strokeWidth={1.6}  aria-hidden="true" /></span><span className="agent-main"><span className="agent-name">{meta.short}<ChevronRight size={9}  aria-hidden="true" /></span><span className="agent-role">{activity ? activity.message : meta.label}</span></span><span className={`agent-state${activity?.status === "applied" ? " active" : activity?.status === "rejected" ? " blocked" : ""}`}><span className="status-dot" />{stateLabel}</span></button>{selectedAgent === kind && <div className="agent-report" id={`agent-report-${kind}`}><p>{report?.summary ?? "Monitoring the city. Trigger a flood or coordinate a response to generate an assessment."}</p>{report?.dependencies.map((dependency, index) => <p className="dependency-note" key={`${dependency.agentId}-${index}`}><ArrowRight size={10}  aria-hidden="true" /><span>{agentMeta[dependency.agentId].short}: {dependency.reason}</span></p>)}{report && <>
                  <p className="assessment-context">Latest assessment: {tickLabel(report.tick)}. Expected impacts are proposals, not measured results.</p>
                  {report.proposals.length > 0 ? <ol className="proposal-list" aria-label={`${meta.short} action proposals`}>{report.proposals.slice(0, 3).map((proposal) => {
                    const outcome = [...city.actionOutcomes].reverse().find((entry) => entry.actionId === proposal.id);
                    return <li className="proposal-detail" key={proposal.id}>
                      <div className="proposal-heading"><strong>{proposal.kind.replaceAll("_", " ")}</strong><span className="proposal-priority">Priority {proposal.priority}</span></div>
                      <p><span className="proposal-label">Target</span>{targetName(proposal.targetId)}</p>
                      <p><span className="proposal-label">Reason</span>{proposal.reason}</p>
                      <p><span className="proposal-label">Expected impact</span>{proposal.expectedImpact}</p>
                      <div className={`proposal-outcome${outcome?.status === "rejected" ? " rejected" : !outcome ? " pending" : ""}`}>
                        <strong>{outcome ? outcome.status === "applied" ? "Applied by simulation" : "Rejected by simulation" : "Not applied / awaiting validation"}</strong>
                        <p>{outcome ? outcome.message : "No committed outcome is available for this proposal; application is unconfirmed."}</p>
                        {outcome && <span className="mono">{outcome.code} / {tickLabel(outcome.tick)} / Revision {outcome.revision}</span>}
                      </div>
                    </li>;
                  })}</ol> : <p>No action proposed in this assessment.</p>}
                  {report.proposals.length > 3 && <p>Showing 3 of {report.proposals.length} proposals in this assessment.</p>}
                </>}</div>}</div>;
            })}</div><div className="agent-footer"><span>Deterministic offline policies</span><span className="mono">SHARED STATE</span></div></section>

            <section className="panel city-networks" aria-labelledby="networks-title"><div className="panel-heading"><h2 className="panel-title" id="networks-title"><Radio size={14}  aria-hidden="true" />Network availability</h2><span className="panel-note">DISTRICT AVG</span></div><div className="network-bars">{[
              { label: "Electricity", icon: Zap, value: average(city.districts.map((district) => district.power)), color: "var(--amber)" },
              { label: "Water supply", icon: Droplets, value: average(city.districts.map((district) => district.water)), color: "var(--blue)" },
              { label: "Healthcare", icon: HeartPulse, value: average(city.districts.map((district) => district.healthcare)), color: "var(--color-healthcare)" },
            ].map(({ label, icon: Icon, value, color }) => <div className="network-row" key={label}><div><span><Icon size={12} style={{ color }}  aria-hidden="true" />{label}</span><strong className="mono">{Math.round(value)}%</strong></div><meter min="0" max="100" value={value} aria-label={`${label} availability`} style={{ accentColor: color }} /></div>)}</div></section>
          </div>
          <div className="map-details">
            <section className="panel infrastructure-panel" id="infrastructure" aria-labelledby="infrastructure-title">
              <div className="panel-heading"><h2 className="panel-title" id="infrastructure-title"><Network size={15}  aria-hidden="true" />Infrastructure status</h2><span className="panel-note">Select a facility to inspect</span></div>
              <div className="asset-table-scroll" tabIndex={0} role="region" aria-label="Infrastructure facilities, scroll horizontally for all columns"><table className="asset-table"><thead><tr><th scope="col">Facility</th><th scope="col">Network</th><th scope="col">Condition</th><th scope="col">Health</th></tr></thead><tbody>{city.facilities.map((facility) => {
                const Icon = facility.kind === "hospital" ? HeartPulse : facility.kind === "substation" ? Zap : Droplets;
                return <tr key={facility.id}><td><button className={`asset-name-button${selectedId === facility.id ? " selected" : ""}`} onClick={() => setSelectedId(selectedId === facility.id ? null : facility.id)} aria-pressed={selectedId === facility.id}><Icon size={12}  aria-hidden="true" />{facility.name}</button></td><td className="table-muted">{facilityLabel(facility.kind)}</td><td><span className={`status-tag ${facility.status === "offline" ? "danger" : facility.status === "degraded" || facility.status === "recovering" ? "warning" : ""}`}><span className="status-dot" />{facility.status}</span></td><td className={`mono ${conditionClass(facility.health)}`}><span className="health-track" style={{ color: facility.health < 35 ? "var(--red)" : facility.health < 75 ? "var(--amber)" : "var(--teal)" }}><span style={{ width: `${facility.health}%` }} /></span>{Math.round(facility.health)}%</td></tr>;
              })}</tbody></table></div>
              {selectedFacility && <div className="asset-detail"><div><strong>{selectedFacility.name}</strong> · {city.districts.find((district) => district.id === selectedFacility.districtId)?.name}<br />Load: {formatNumber(selectedFacility.load)} / {formatNumber(selectedFacility.capacity)} {selectedFacility.kind === "hospital" ? "beds" : selectedFacility.kind === "substation" ? "MW" : "ML/day"} · {selectedFacility.dependencyIds.length} upstream dependencies</div><button className="detail-dismiss" aria-label="Close facility details" onClick={() => setSelectedId(null)}><X size={14}  aria-hidden="true" /></button></div>}
              {selectedDistrict && <div className="asset-detail"><div><strong>{selectedDistrict.name}</strong> · {formatNumber(selectedDistrict.population)} residents<br />Flood {Math.round(selectedDistrict.floodLevel)}% · Power {Math.round(selectedDistrict.power)}% · Water {Math.round(selectedDistrict.water)}% · Healthcare {Math.round(selectedDistrict.healthcare)}%</div><button className="detail-dismiss" aria-label="Close district details" onClick={() => setSelectedId(null)}><X size={14}  aria-hidden="true" /></button></div>}
              {selectedRoad && <div className="asset-detail"><div><strong>{selectedRoad.name}</strong> · {selectedRoad.status}<br />Congestion {Math.round(selectedRoad.congestion)}% · {selectedRoad.load} / {selectedRoad.capacity} vehicles per tick · Travel {selectedRoad.travelTime} ticks</div><button className="detail-dismiss" aria-label="Close road details" onClick={() => setSelectedId(null)}><X size={14}  aria-hidden="true" /></button></div>}
            </section>

            <section className="panel" id="timeline" aria-labelledby="timeline-title"><div className="panel-heading timeline-heading"><h2 className="panel-title" id="timeline-title"><Activity size={15}  aria-hidden="true" />City event timeline</h2><span className="event-count mono">{city.events.length} EVENTS</span></div><div className="timeline-list">{recentEvents.length ? recentEvents.map((event) => <div className="timeline-event" key={event.id}><time className="event-time mono">{tickLabel(event.tick)}</time><span className={`event-node ${event.severity === "critical" ? "danger" : event.severity === "warning" ? "warning" : ""}`}>{event.severity === "critical" || event.severity === "warning" ? <Info size={9}  aria-hidden="true" /> : <Check size={9}  aria-hidden="true" />}</span><div><p className="event-title">{event.message}</p><div className="event-source">{event.agentId ? agentMeta[event.agentId].label : `${event.type.charAt(0).toUpperCase() + event.type.slice(1)} event`}{event.actionId ? " · validated action" : ""}</div></div></div>) : <div className="timeline-empty">The city is ready. Start the simulation or trigger a flood to see its response unfold.</div>}</div></section>
          </div>
        </div>

        <footer className="app-footer"><span className="footer-label"><ShieldCheck size={11}  aria-hidden="true" />Synthetic environment · No live city data · Offline agent policies</span><span className="mono">RUN {city.runId.slice(-8).toUpperCase()} / SEED {city.seed} / CONTRACT {city.schemaVersion}</span></footer>
      </main>
    </div>
  </div>;
}
