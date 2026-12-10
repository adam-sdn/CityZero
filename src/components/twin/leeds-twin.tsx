"use client";

import dynamic from "next/dynamic";
import { Bot, Building2, Droplets, FileText, Flame, Layers3, Pause, Play, Plane, RotateCcw, Route, Tag, TrafficCone, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LonLat } from "../../leeds/geo";
import type { Briefing } from "../../agents/briefing";
import { clock } from "../../mobility/scenario";
import type { DayType, Hotspot, Mode, RouteResult, Scenario, Snapshot } from "../../mobility/types";
import { api, type CityMeta, type Suggestion } from "./api";
import { schematicBuildings, type Building, type CityContext, type HeatMode, type MapLayers } from "./map-data";
import { AgentFeed, BriefingPanel, ChatPanel, HotspotList, RoutePanel, ScenarioPanel, ScorecardPanel, type ChatItem } from "./panels";

const TwinMap = dynamic(() => import("./twin-map").then((m) => m.TwinMap), {
  ssr: false,
  loading: () => <div className="tw-map-loading">Loading 3D Leeds…</div>,
});

type Tab = "agents" | "route" | "briefing";
const DAY_LABEL: Record<DayType, string> = { weekday: "Weekday", saturday: "Saturday", sunday: "Sunday" };

function withoutFixes(s: Scenario): Scenario { return { ...s, interventions: [] }; }
const key = (s: Scenario) => JSON.stringify(s);

export function LeedsTwin() {
  const [meta, setMeta] = useState<CityMeta | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [context, setContext] = useState<CityContext | null>(null);
  const [scenario, setScenario] = useState<Scenario>({ minute: 495, day: "weekday", events: [], interventions: [] });
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [baseline, setBaseline] = useState<Snapshot | null>(null);
  const [layers, setLayers] = useState<MapLayers>({ heat: "people", traffic: true, flood: true, buildings: true, labels: true });
  const [tab, setTab] = useState<Tab>("agents");
  const [playing, setPlaying] = useState(false);
  const [tourToken, setTourToken] = useState(0);
  const [homeToken, setHomeToken] = useState(0);
  const [tourLabel, setTourLabel] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ at: LonLat; token: number } | null>(null);
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [asking, setAsking] = useState(false);
  const [routeForm, setRouteForm] = useState<{ from: string; to: string; mode: Mode }>({ from: "leeds-station", to: "lgi", mode: "drive" });
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [pickMode, setPickMode] = useState<"from" | "to" | null>(null);
  const pickedPoints = useRef<Record<string, LonLat>>({});
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [briefingBusy, setBriefingBusy] = useState(false);
  const [presetId, setPresetId] = useState<string | null>("weekday");

  // ---- Load the city -------------------------------------------------------
  useEffect(() => {
    let live = true;
    api.meta().then((m) => {
      if (!live) return;
      setMeta(m);
      const first = m.presets.find((p) => p.id === "weekday") ?? m.presets[0];
      if (first) setScenario(first.scenario);
      fetch("/data/leeds/buildings.json").then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d: { buildings: Building[] }) => { if (live) setBuildings(d.buildings); })
        .catch(() => { if (live) setBuildings(schematicBuildings(m.network)); });
      fetch("/data/leeds/context.json").then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d: CityContext) => { if (live) setContext(d); }).catch(() => undefined);
    }).catch((e: Error) => live && setLoadError(e.message));
    return () => { live = false; };
  }, []);

  // ---- Simulate on every scenario change -----------------------------------
  const scenarioKey = key(scenario);
  useEffect(() => {
    if (!meta) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      api.snapshot(scenario, ctrl.signal).then(setSnapshot).catch(() => undefined);
      if (scenario.interventions.length) api.snapshot(withoutFixes(scenario), ctrl.signal).then(setBaseline).catch(() => undefined);
      else setBaseline(null);
    }, 90);
    return () => { clearTimeout(timer); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, scenarioKey]);

  // Measured fixes are stale once the events change.
  const eventsKey = JSON.stringify([scenario.events, scenario.day]);
  useEffect(() => { setSuggestions(null); }, [eventsKey]);

  // ---- Time-lapse ------------------------------------------------------------
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setScenario((s) => ({ ...s, minute: s.minute >= 1435 ? 300 : s.minute + 10 })), 650);
    return () => clearInterval(timer);
  }, [playing]);

  // ---- Routes ---------------------------------------------------------------
  const endpoint = useCallback((v: string): string | [number, number] => (v.startsWith("@") ? (pickedPoints.current[v] as [number, number]) : v), []);
  const findRoute = useCallback(async (s = scenario, form = routeForm) => {
    setRouteBusy(true); setRouteError(null);
    try { setRoute(await api.route(s, endpoint(form.from), endpoint(form.to), form.mode)); }
    catch (e) { setRouteError((e as Error).message); setRoute(null); }
    finally { setRouteBusy(false); }
  }, [scenario, routeForm, endpoint]);

  // Keep a shown route live as conditions change (but not while time-lapsing).
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    if (!routeRef.current || playing) return;
    const timer = setTimeout(() => {
      const r = routeRef.current;
      if (!r) return;
      api.route(scenario, endpoint(routeForm.from), endpoint(routeForm.to), routeForm.mode).then(setRoute).catch(() => undefined);
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioKey, playing]);

  const onPick = useCallback((at: LonLat) => {
    if (!pickMode) return;
    const id = `@${pickMode}`;
    pickedPoints.current[id] = at;
    const next = { ...routeForm, [pickMode]: id };
    setRouteForm(next);
    setPickMode(null);
    setTab("route");
    if (!next.from.startsWith("@") || pickedPoints.current[next.from]) findRoute(scenario, next);
  }, [pickMode, routeForm, findRoute, scenario]);

  // ---- Agents ---------------------------------------------------------------
  const ask = useCallback(async (message: string) => {
    setTab("agents");
    const history = chat.slice(-6).map(({ role, content }) => ({ role, content }));
    setChat((c) => [...c, { role: "user", content: message }]);
    setAsking(true);
    try {
      const res = await api.ask(scenario, message, history);
      setChat((c) => [...c, { role: "assistant", content: res.reply, meta: { actions: res.actions, source: res.source, model: res.model, fallbackReason: res.fallbackReason } }]);
      setPresetId(null);
      setScenario(res.scenario);
      if (res.suggestions) setSuggestions(res.suggestions);
      if (res.route) {
        setRoute(res.route);
        const byName = (name: string) => meta?.places.find((p) => p.name === name)?.id;
        setRouteForm({ from: byName(res.route.from) ?? routeForm.from, to: byName(res.route.to) ?? routeForm.to, mode: res.route.mode });
      }
    } catch (e) {
      setChat((c) => [...c, { role: "assistant", content: `Sorry, that failed: ${(e as Error).message}` }]);
    } finally { setAsking(false); }
  }, [chat, scenario, meta, routeForm]);

  const measure = useCallback(async () => {
    setMeasuring(true);
    try { setSuggestions(await api.suggest(withoutFixes(scenario))); } catch { setSuggestions([]); } finally { setMeasuring(false); }
  }, [scenario]);

  const writeBriefing = useCallback(async () => {
    setBriefingBusy(true);
    try { setBriefing(await api.briefing(scenario)); } catch (e) { setBriefing({ title: "Briefing unavailable", markdown: (e as Error).message, source: "rules" }); } finally { setBriefingBusy(false); }
  }, [scenario]);

  const loadPreset = useCallback((id: string) => {
    const p = meta?.presets.find((x) => x.id === id);
    if (!p) return;
    setPresetId(id); setPlaying(false); setScenario(p.scenario); setBriefing(null);
  }, [meta]);

  const focusHotspot = useCallback((h: Hotspot) => setFocus({ at: h.at, token: Date.now() }), []);

  const streets = useMemo(() => {
    if (!meta) return [];
    return [...new Set(meta.network.edges.map((e) => e.name).filter(Boolean))].sort();
  }, [meta]);

  const heatTotal = useMemo(() => {
    if (!snapshot) return 0;
    const arr = layers.heat === "vehicles" ? snapshot.vehicles : snapshot.people;
    return Math.round(arr.reduce((a, b) => a + b, 0));
  }, [snapshot, layers.heat]);

  if (loadError) return <main className="tw-fatal"><h1>CITYZERO could not load Leeds</h1><p>{loadError}</p></main>;

  const liveEvents = scenario.events.filter((e) => scenario.minute >= e.start - 120 && scenario.minute < e.end + 60);
  const setLayer = <K extends keyof MapLayers>(k: K, v: MapLayers[K]) => setLayers((l) => ({ ...l, [k]: v }));

  return (
    <div className="tw-shell">
      <a className="skip-link" href="#tw-controls">Skip to controls</a>
      <header className="tw-header">
        <div className="tw-brand">
          <span className="tw-logo" aria-hidden="true"><Building2 size={18} /></span>
          <div><b>CITYZERO</b><span>Leeds digital twin</span></div>
        </div>
        <nav className="tw-nav" aria-label="Views">
          <a href="/" aria-current="page">Leeds twin</a>
          <a href="/operations">Emergency operations</a>
        </nav>
        <div className="tw-badges">
          <span className="tw-badge" title={meta?.network.attribution}><Layers3 size={12} />{snapshot?.dataSource === "openstreetmap" ? "OpenStreetMap Leeds" : "Leeds street model"}</span>
          <span className={`tw-badge ${meta?.ai.reachable ? "ok" : ""}`} title={!meta?.ai.enabled ? "No model key set: the agents use built-in rules" : meta.ai.reachable ? `${meta.ai.provider ?? ""} ${meta.ai.model ?? ""}` : `${meta.ai.reason ?? "Model unreachable"} The agents use built-in rules.`}><Bot size={12} />{meta?.ai.reachable ? `AI agents · ${(meta.ai.model ?? "model").replace(/^openai\//, "")}` : "Agents · built-in rules"}</span>
        </div>
      </header>

      <div className="tw-body">
        <aside className="tw-left" id="tw-controls" aria-label="Scenario controls">
          <section className="tw-panel tw-clock" aria-labelledby="clock-title">
            <h2 className="tw-title" id="clock-title"><Tag size={14} />Time in Leeds</h2>
            <div className="tw-clock-row">
              <strong className="mono tw-time">{clock(scenario.minute)}</strong>
              <span className="tw-clock-day">{DAY_LABEL[scenario.day]}</span>
            </div>
            <div className="tw-seg small" role="group" aria-label="Day">
              {(Object.keys(DAY_LABEL) as DayType[]).map((d) => <button key={d} aria-pressed={scenario.day === d} onClick={() => setScenario({ ...scenario, day: d })}>{DAY_LABEL[d]}</button>)}
            </div>
            <div className="tw-slider-row">
              <button className="tw-icon-btn" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause time-lapse" : "Play time-lapse"}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
              <label className="sr-only" htmlFor="tw-time">Time of day</label>
              <input id="tw-time" type="range" min={300} max={1435} step={5} value={scenario.minute} onChange={(e) => setScenario({ ...scenario, minute: Number(e.target.value) })} />
            </div>
            <div className="tw-ticks mono" aria-hidden="true"><span>05:00</span><span>12:00</span><span>18:00</span><span>23:55</span></div>
          </section>
          {meta && (
            <ScenarioPanel meta={meta} scenario={scenario} onChange={(s) => { setPresetId(null); setScenario(s); }} onPreset={loadPreset}
              suggestions={suggestions} onMeasure={measure} measuring={measuring} streets={streets} />
          )}
          {presetId && <p className="tw-preset-note">Scenario: {meta?.presets.find((p) => p.id === presetId)?.label}</p>}
        </aside>

        <main className="tw-centre" aria-label="3D map of Leeds">
          <div className="tw-map">
            {meta ? (
              <TwinMap network={meta.network} places={meta.places} buildings={buildings} context={context} snapshot={snapshot} layers={layers}
                route={route} pickMode={pickMode} onPick={onPick} tourToken={tourToken} onTourStep={setTourLabel} focus={focus} homeToken={homeToken} />
            ) : <div className="tw-map-loading">Loading Leeds…</div>}
            {snapshot?.dataSource === "openstreetmap" && (
              <a className="tw-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
            )}
          </div>

          <div className="tw-map-top">
            <div className="tw-overlay tw-layers" role="group" aria-label="Map layers">
              <div className="tw-seg small" role="group" aria-label="Heat map">
                {(["people", "vehicles", "off"] as HeatMode[]).map((h) => (
                  <button key={h} aria-pressed={layers.heat === h} onClick={() => setLayer("heat", h)}>
                    {h === "people" ? <><Users size={13} />People</> : h === "vehicles" ? <><TrafficCone size={13} />Vehicles</> : "Off"}
                  </button>
                ))}
              </div>
              <button className="tw-toggle" aria-pressed={layers.traffic} onClick={() => setLayer("traffic", !layers.traffic)}><Route size={13} />Traffic</button>
              <button className="tw-toggle" aria-pressed={layers.flood} onClick={() => setLayer("flood", !layers.flood)}><Droplets size={13} />Flood</button>
              <button className="tw-toggle" aria-pressed={layers.buildings} onClick={() => setLayer("buildings", !layers.buildings)}><Building2 size={13} />Buildings</button>
              <button className="tw-toggle" aria-pressed={layers.labels} onClick={() => setLayer("labels", !layers.labels)}><Tag size={13} />Labels</button>
            </div>
            <div className="tw-overlay tw-camera">
              <button className="tw-toggle" onClick={() => setTourToken((t) => t + 1)}><Plane size={13} />Fly-through</button>
              <button className="tw-toggle" onClick={() => { setHomeToken((t) => t + 1); setFocus(null); }} aria-label="Reset view"><RotateCcw size={13} /></button>
            </div>
          </div>

          {tourLabel && <div className="tw-tour-label" aria-live="polite">{tourLabel}</div>}
          {pickMode && <div className="tw-tour-label pick">Click the map to set the {pickMode === "from" ? "start" : "destination"}</div>}

          <div className="tw-map-bottom">
            <div className="tw-overlay tw-status">
              <span className="mono tw-status-time">{DAY_LABEL[scenario.day]} {clock(scenario.minute)}</span>
              {liveEvents.length ? liveEvents.map((e) => (
                <span key={e.id} className={`tw-pill ${e.kind}`}>{e.kind === "flood" ? <Droplets size={11} /> : e.kind === "roadworks" ? <TrafficCone size={11} /> : <Flame size={11} />}
                  {e.kind === "roadworks" ? e.street : meta?.events[e.kind].label}</span>
              )) : <span className="tw-pill quiet">No live events</span>}
            </div>
            <div className="tw-overlay tw-legend" aria-label="Legend">
              {layers.heat !== "off" && (
                <div><span>{layers.heat === "people" ? "People" : "Vehicles"} per 100 m</span><i className={`tw-ramp ${layers.heat}`} /><small className="mono">{heatTotal.toLocaleString("en-GB")} in view</small></div>
              )}
              {layers.traffic && <div><span>Traffic</span><i className="tw-ramp traffic" /><small>free · slow · jammed · <b className="closed">closed</b></small></div>}
            </div>
          </div>
        </main>

        <aside className="tw-right" aria-label="City status and agents">
          <ScorecardPanel card={snapshot?.scorecard ?? null} baseline={baseline?.scorecard ?? null} />
          <section className="tw-panel tw-tabs-panel">
            <div className="tw-tabs" role="tablist" aria-label="Tools">
              <button role="tab" aria-selected={tab === "agents"} onClick={() => setTab("agents")}><Bot size={14} />Ask the agents</button>
              <button role="tab" aria-selected={tab === "route"} onClick={() => setTab("route")}><Route size={14} />Route planner</button>
              <button role="tab" aria-selected={tab === "briefing"} onClick={() => setTab("briefing")}><FileText size={14} />Briefing</button>
            </div>
            <div className="tw-tab-body" role="tabpanel">
              {tab === "agents" && <ChatPanel items={chat} onSend={ask} busy={asking} aiEnabled={!!meta?.ai.reachable} />}
              {tab === "route" && meta && (
                <RoutePanel places={meta.places} form={routeForm} setForm={setRouteForm} onFind={() => findRoute()} onClear={() => setRoute(null)}
                  route={route} busy={routeBusy} pickMode={pickMode} setPickMode={setPickMode} error={routeError} />
              )}
              {tab === "briefing" && <BriefingPanel briefing={briefing} onWrite={writeBriefing} busy={briefingBusy} />}
            </div>
          </section>
          <AgentFeed notes={snapshot?.agents ?? []} />
          <HotspotList hotspots={snapshot?.hotspots ?? []} onFocus={focusHotspot} />
        </aside>
      </div>
    </div>
  );
}
