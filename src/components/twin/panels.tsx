"use client";

import { Activity, Ambulance, Bike, Bot, Building2, Bus, Car, Check, Clock3, Copy, Droplets, Footprints, HeartPulse, Leaf, MapPin, Route, Send, Siren, TrafficCone, Trash2, Users, Accessibility, X, Zap } from "lucide-react";
import { useState, type ElementType, type ReactNode } from "react";
import type { Place } from "../../leeds/places";
import { clock } from "../../mobility/scenario";
import type { AgentId, AgentNote, EventKind, Hotspot, InterventionKind, Mode, RouteResult, Scenario, ScenarioEvent, Scorecard } from "../../mobility/types";
import type { AssistantResponse, CityMeta, Suggestion } from "./api";

export const AGENTS: Record<AgentId, { label: string; icon: ElementType; colour: string }> = {
  transport: { label: "Transport", icon: TrafficCone, colour: "var(--amber)" },
  emergency: { label: "Emergency", icon: Siren, colour: "var(--red)" },
  healthcare: { label: "Healthcare", icon: HeartPulse, colour: "#f3a6c8" },
  energy: { label: "Energy", icon: Zap, colour: "#f1d16b" },
  water: { label: "Water", icon: Droplets, colour: "var(--blue)" },
};

export const MODE_META: Record<Mode, { label: string; icon: ElementType }> = {
  drive: { label: "Drive", icon: Car }, bus: { label: "Bus", icon: Bus }, cycle: { label: "Cycle", icon: Bike },
  walk: { label: "Walk", icon: Footprints }, "step-free": { label: "Step-free", icon: Accessibility }, emergency: { label: "Ambulance", icon: Ambulance },
};

const fmt = (n: number) => n.toLocaleString("en-GB");

// ---------------------------------------------------------------------------

export function ScorecardPanel({ card, baseline }: { card: Scorecard | null; baseline: Scorecard | null }) {
  const items: { key: keyof Scorecard; label: string; unit?: string; icon: ElementType; better: "lower" | "higher"; format?: (n: number) => string }[] = [
    { key: "peopleInCore", label: "People in the city core", icon: Users, better: "lower" },
    { key: "peakCrowdPerHectare", label: "Peak crowd", unit: "/ha", icon: Activity, better: "lower" },
    { key: "averageDelayPercent", label: "Average trip delay", unit: "%", icon: Clock3, better: "lower" },
    { key: "hospitalAccessPercent", label: "Ambulance 8-min cover", unit: "%", icon: HeartPulse, better: "higher" },
    { key: "congestedRoadKm", label: "Congested roads", unit: "km", icon: TrafficCone, better: "lower", format: (n) => n.toFixed(1) },
    { key: "floodedBuildings", label: "Buildings in flood water", icon: Building2, better: "lower" },
    { key: "co2TonnesPerHour", label: "Traffic CO₂", unit: "t/h", icon: Leaf, better: "lower", format: (n) => n.toFixed(1) },
    { key: "closedRoadKm", label: "Roads closed", unit: "km", icon: X, better: "lower", format: (n) => n.toFixed(1) },
  ];
  return (
    <section className="tw-panel" aria-labelledby="scorecard-title">
      <h2 className="tw-title" id="scorecard-title"><Activity size={14} />City scorecard{baseline && <span className="tw-note">vs no fixes</span>}</h2>
      <div className="tw-kpis">
        {items.map(({ key, label, unit, icon: Icon, better, format }) => {
          const v = card?.[key] ?? 0;
          const b = baseline?.[key];
          const delta = b === undefined ? 0 : v - b;
          const good = better === "lower" ? delta < 0 : delta > 0;
          return (
            <div className="tw-kpi" key={key} data-kpi={key}>
              <span className="tw-kpi-label"><Icon size={12} />{label}</span>
              <strong className="mono">{card ? (format ? format(v) : fmt(v)) : "–"}<small>{unit}</small></strong>
              {b !== undefined && Math.abs(delta) > 0.05 && <span className={`tw-delta ${good ? "good" : "bad"}`}>{delta > 0 ? "+" : ""}{format ? format(delta) : fmt(Math.round(delta))}{unit} </span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function AgentFeed({ notes }: { notes: AgentNote[] }) {
  return (
    <section className="tw-panel" aria-labelledby="agents-title">
      <h2 className="tw-title" id="agents-title"><Bot size={14} />Specialist agents<span className="tw-note live"><span className="tw-dot" />5 watching</span></h2>
      <ul className="tw-agents">
        {(Object.keys(AGENTS) as AgentId[]).map((id) => {
          const note = notes.find((n) => n.agent === id);
          const { label, icon: Icon, colour } = AGENTS[id];
          return (
            <li key={id} className={`tw-agent ${note?.severity ?? "info"}`}>
              <span className="tw-agent-icon" style={{ color: colour }}><Icon size={15} /></span>
              <div><b>{label}</b><p>{note?.message ?? "Standing by."}</p></div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function HotspotList({ hotspots, onFocus }: { hotspots: Hotspot[]; onFocus: (h: Hotspot) => void }) {
  return (
    <section className="tw-panel" aria-labelledby="hotspots-title">
      <h2 className="tw-title" id="hotspots-title"><Siren size={14} />Hotspots<span className="tw-note mono">{hotspots.length}</span></h2>
      {hotspots.length ? (
        <ul className="tw-hotspots">
          {hotspots.map((h) => (
            <li key={h.id}><button className={`tw-hotspot ${h.severity}`} onClick={() => onFocus(h)}><span className="tw-sev">{h.severity}</span><span><b>{h.title}</b><small>{h.detail}</small></span><MapPin size={14} /></button></li>
          ))}
        </ul>
      ) : <p className="tw-empty">No hotspots right now.</p>}
    </section>
  );
}

// ---------------------------------------------------------------------------

const KIND_ICON: Record<EventKind, ElementType> = { "open-day": Users, "match-day": Activity, roadworks: TrafficCone, concert: Activity, "christmas-market": Users, flood: Droplets };

export function ScenarioPanel({ meta, scenario, onChange, onPreset, suggestions, onMeasure, measuring, streets }: {
  meta: CityMeta; scenario: Scenario; onChange: (s: Scenario) => void; onPreset: (id: string) => void;
  suggestions: Suggestion[] | null; onMeasure: () => void; measuring: boolean; streets: string[];
}) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<EventKind>("match-day");
  const profile = meta.events[kind];
  const [placeId, setPlaceId] = useState(profile.defaultPlace);
  const [street, setStreet] = useState("The Headrow");
  const [start, setStart] = useState(clock(profile.defaultStart));
  const [end, setEnd] = useState(clock(profile.defaultEnd % 1440));
  const [intensity, setIntensity] = useState<1 | 2 | 3>(3);
  const places = profile.places.length ? meta.places.filter((p) => profile.places.includes(p.id)) : meta.places;

  const pickKind = (k: EventKind) => {
    const p = meta.events[k];
    setKind(k); setPlaceId(p.defaultPlace); setStart(clock(p.defaultStart)); setEnd(clock(p.defaultEnd % 1440)); setIntensity(k === "roadworks" ? 2 : 3);
  };
  const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const add = () => {
    let s = toMin(start);
    let e = toMin(end);
    if (kind === "roadworks" && start === "00:00" && end === "00:00") { s = 0; e = 1440; }
    if (e <= s) e += 1440;
    let id = kind === "roadworks" ? `works-${street.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}` : kind;
    for (let i = 2; scenario.events.some((x) => x.id === id); i++) id = `${id.replace(/-\d+$/, "")}-${i}`;
    const event: ScenarioEvent = { id, kind, placeId, start: s, end: e, intensity, ...(kind === "roadworks" ? { street } : {}) };
    onChange({ ...scenario, events: [...scenario.events, event] });
    setAdding(false);
  };
  const toggle = (k: InterventionKind) => onChange({
    ...scenario, interventions: scenario.interventions.some((v) => v.kind === k) ? scenario.interventions.filter((v) => v.kind !== k) : [...scenario.interventions, { id: k, kind: k }],
  });
  const relevant = (Object.keys(meta.interventions) as InterventionKind[]).filter((k) => meta.interventions[k].appliesTo.some((a) => scenario.events.some((e) => e.kind === a)) || scenario.interventions.some((v) => v.kind === k));

  return (
    <>
      <section className="tw-panel" aria-labelledby="presets-title">
        <h2 className="tw-title" id="presets-title"><Route size={14} />Scenarios</h2>
        <div className="tw-presets">
          {meta.presets.map((p) => <button key={p.id} className="tw-chip" title={p.description} onClick={() => onPreset(p.id)}>{p.label}</button>)}
        </div>
      </section>
      <section className="tw-panel" aria-labelledby="events-title">
        <h2 className="tw-title" id="events-title"><Activity size={14} />Events in Leeds<span className="tw-note mono">{scenario.events.length}</span></h2>
        {scenario.events.length ? (
          <ul className="tw-events">
            {scenario.events.map((e) => {
              const Icon = KIND_ICON[e.kind];
              const live = scenario.minute >= e.start - 120 && scenario.minute < e.end + 60;
              return (
                <li key={e.id} className={`tw-event ${live ? "live" : ""}`}>
                  <Icon size={15} />
                  <div>
                    <b>{e.kind === "roadworks" ? `Roadworks: ${e.street}` : meta.events[e.kind].label}</b>
                    <small>{e.kind === "roadworks" ? ["Lane restriction", "Heavy restrictions", "Full closure"][e.intensity - 1] : meta.places.find((p) => p.id === e.placeId)?.name} · {e.start === 0 && e.end >= 1440 ? "all day" : `${clock(e.start)}–${clock(e.end)}`}{live ? " · live" : ""}</small>
                  </div>
                  <button className="tw-icon-btn" aria-label={`Remove ${e.kind}`} onClick={() => onChange({ ...scenario, events: scenario.events.filter((x) => x.id !== e.id) })}><Trash2 size={14} /></button>
                </li>
              );
            })}
          </ul>
        ) : <p className="tw-empty">A normal day. Add an event or pick a scenario.</p>}
        {adding ? (
          <div className="tw-form">
            <label>Event<select value={kind} onChange={(e) => pickKind(e.target.value as EventKind)}>{(Object.keys(meta.events) as EventKind[]).map((k) => <option key={k} value={k}>{meta.events[k].label}</option>)}</select></label>
            {kind === "roadworks" ? (
              <label>Street<input list="tw-streets" value={street} onChange={(e) => setStreet(e.target.value)} /><datalist id="tw-streets">{streets.map((s) => <option key={s} value={s} />)}</datalist></label>
            ) : (
              <label>Where<select value={placeId} onChange={(e) => setPlaceId(e.target.value)}>{places.map((p: Place) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            )}
            <div className="tw-row"><label>From<input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label><label>To<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label></div>
            <div className="tw-seg" role="group" aria-label="Intensity">{([1, 2, 3] as const).map((i) => <button key={i} aria-pressed={intensity === i} onClick={() => setIntensity(i)}>{kind === "roadworks" ? ["Lane", "Heavy", "Closed"][i - 1] : ["Small", "Typical", "Major"][i - 1]}</button>)}</div>
            <p className="tw-hint">{profile.description}</p>
            <div className="tw-row"><button className="tw-btn primary" onClick={add}><Check size={14} />Add event</button><button className="tw-btn ghost" onClick={() => setAdding(false)}>Cancel</button></div>
          </div>
        ) : <button className="tw-btn" onClick={() => setAdding(true)}>+ Add an event</button>}
      </section>
      <section className="tw-panel" aria-labelledby="fixes-title">
        <h2 className="tw-title" id="fixes-title"><Check size={14} />What-if planning</h2>
        {relevant.length ? (
          <ul className="tw-fixes">
            {relevant.map((k) => {
              const on = scenario.interventions.some((v) => v.kind === k);
              const measured = suggestions?.find((s) => s.kind === k);
              return (
                <li key={k}>
                  <label className="tw-switch">
                    <input type="checkbox" checked={on} onChange={() => toggle(k)} />
                    <span className="tw-switch-ui" aria-hidden="true" />
                    <span><b>{meta.interventions[k].label}</b><small>{meta.interventions[k].description}</small>{measured && !on && <em className={measured.gains ? "good" : ""}>{measured.benefit}</em>}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : <p className="tw-empty">Fixes appear when an event needs them.</p>}
        {relevant.length > 0 && <button className="tw-btn" onClick={onMeasure} disabled={measuring}>{measuring ? "Measuring…" : "Measure each fix"}</button>}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------

export interface ChatItem { role: "user" | "assistant"; content: string; meta?: Pick<AssistantResponse, "actions" | "source" | "model" | "fallbackReason"> }

/** Renders **bold** and _italic_ markers as elements; everything else stays text. */
function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|_([^_]+)_/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if ((m.index ?? 0) > last) parts.push(text.slice(last, m.index));
    parts.push(m[1] ? <b key={parts.length}>{m[1]}</b> : <em key={parts.length}>{m[2]}</em>);
    last = (m.index ?? 0) + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}><Inline text={l} /></li>)}</ul>); list = []; } };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (/^#{1,3}\s/.test(line)) { flush(); blocks.push(<h3 key={blocks.length}><Inline text={line.replace(/^#{1,3}\s/, "")} /></h3>); }
    else if (/^[-*]\s/.test(line)) list.push(line.slice(2));
    else if (line.trim()) { flush(); blocks.push(<p key={blocks.length}><Inline text={line} /></p>); }
    else flush();
  }
  flush();
  return <div className="tw-md">{blocks}</div>;
}

export const EXAMPLES = [
  "What happens if Leeds United play at home on Saturday and The Headrow is closed?",
  "Fastest ambulance route from Leeds Station to St James's Hospital",
  "Storm Eva hits the River Aire. What should we do?",
  "Step-free route from Leeds Station to the University of Leeds during the open day",
];

export function ChatPanel({ items, onSend, busy, aiEnabled }: { items: ChatItem[]; onSend: (text: string) => void; busy: boolean; aiEnabled: boolean }) {
  const [text, setText] = useState("");
  const send = () => { const t = text.trim(); if (!t || busy) return; onSend(t); setText(""); };
  return (
    <div className="tw-chat">
      <div className="tw-messages" aria-live="polite">
        {!items.length && (
          <div className="tw-welcome">
            <p>Ask the five agents anything about Leeds: a what-if, a route, or what to do next. They change the scenario only through checked engine tools.</p>
            <div className="tw-examples">{EXAMPLES.map((e) => <button key={e} className="tw-example" onClick={() => onSend(e)} disabled={busy}>{e}</button>)}</div>
          </div>
        )}
        {items.map((m, i) => (
          <div key={i} className={`tw-msg ${m.role}`}>
            {m.role === "assistant" ? <Markdown text={m.content} /> : <p>{m.content}</p>}
            {m.meta && (
              <div className="tw-msg-meta">
                {m.meta.actions.filter((a) => a.tool !== "city_status").map((a, k) => {
                  const A = AGENTS[a.agent];
                  return <span key={k} className={`tw-action ${a.ok ? "" : "failed"}`} title={a.summary}><A.icon size={11} style={{ color: A.colour }} />{A.label} · {a.tool.replace(/_/g, " ")}</span>;
                })}
                <span className="tw-source" title={m.meta.fallbackReason ?? m.meta.model ?? ""}>{m.meta.source === "model" ? "AI model" : "Rule-based agents"}</span>
              </div>
            )}
          </div>
        ))}
        {busy && <div className="tw-msg assistant pending"><span className="tw-typing"><i /><i /><i /></span>Agents are working…</div>}
      </div>
      <form className="tw-ask" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label className="sr-only" htmlFor="tw-ask-input">Ask the agents</label>
        <textarea id="tw-ask-input" rows={2} maxLength={600} placeholder={aiEnabled ? "Ask the agents…" : "Ask the agents (offline mode)…"} value={text}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="tw-btn primary" type="submit" disabled={busy || !text.trim()} aria-label="Send"><Send size={15} /></button>
      </form>
    </div>
  );
}

export function RoutePanel({ places, form, setForm, onFind, onClear, route, busy, pickMode, setPickMode, error }: {
  places: Place[]; form: { from: string; to: string; mode: Mode }; setForm: (f: { from: string; to: string; mode: Mode }) => void;
  onFind: () => void; onClear: () => void; route: RouteResult | null; busy: boolean; pickMode: "from" | "to" | null; setPickMode: (m: "from" | "to" | null) => void; error: string | null;
}) {
  const select = (key: "from" | "to") => (
    <div className="tw-route-field">
      <label htmlFor={`tw-${key}`}>{key === "from" ? "From" : "To"}</label>
      <select id={`tw-${key}`} value={form[key].startsWith("@") ? "" : form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
        {form[key].startsWith("@") && <option value="">Point on the map</option>}
        {places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button className={`tw-icon-btn ${pickMode === key ? "active" : ""}`} aria-label={`Pick ${key} on the map`} aria-pressed={pickMode === key} onClick={() => setPickMode(pickMode === key ? null : key)}><MapPin size={14} /></button>
    </div>
  );
  return (
    <div className="tw-route">
      {select("from")}
      {select("to")}
      <div className="tw-modes" role="group" aria-label="Travel mode">
        {(Object.keys(MODE_META) as Mode[]).map((m) => { const M = MODE_META[m]; return <button key={m} aria-pressed={form.mode === m} onClick={() => setForm({ ...form, mode: m })}><M.icon size={14} />{M.label}</button>; })}
      </div>
      {pickMode && <p className="tw-hint">Click the map to set the {pickMode === "from" ? "start" : "destination"}.</p>}
      <div className="tw-row"><button className="tw-btn primary" onClick={onFind} disabled={busy}><Route size={14} />{busy ? "Planning…" : "Find the best route"}</button>{route && <button className="tw-btn ghost" onClick={onClear}>Clear</button>}</div>
      {error && <p className="tw-error" role="alert">{error}</p>}
      {route && (
        <div className="tw-route-card">
          <div className="tw-route-head">
            <div><small>Smart route</small><strong className="mono">{route.smart.minutes}<span>min</span></strong></div>
            <div><small>Usual route now</small><strong className="mono muted">{route.naive.minutes}<span>min</span></strong></div>
            <div><small>Saved</small><strong className={`mono ${route.minutesSaved >= 1 ? "good" : ""}`}>{route.minutesSaved}<span>min</span></strong></div>
          </div>
          <p className="tw-route-line"><b>{route.from}</b> → <b>{route.to}</b> · {MODE_META[route.mode].label} · {(route.smart.metres / 1000).toFixed(1)} km</p>
          <p>{route.explanation}</p>
          {route.smart.streets.length > 0 && <p className="tw-via">Via {route.smart.streets.slice(0, 6).join(" → ")}</p>}
          <div className="tw-legend-row"><span className="tw-swatch smart" />Smart route<span className="tw-swatch usual" />Usual route</div>
        </div>
      )}
    </div>
  );
}

export function BriefingPanel({ briefing, onWrite, busy }: { briefing: { title: string; markdown: string; source: string; fallbackReason?: string } | null; onWrite: () => void; busy: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!briefing) return;
    try { await navigator.clipboard.writeText(`${briefing.title}\n\n${briefing.markdown}`); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setCopied(false); }
  };
  return (
    <div className="tw-briefing">
      <div className="tw-row"><button className="tw-btn primary" onClick={onWrite} disabled={busy}>{busy ? "Writing…" : briefing ? "Rewrite for this scenario" : "Write a council briefing"}</button>{briefing && <button className="tw-btn ghost" onClick={copy}><Copy size={14} />{copied ? "Copied" : "Copy"}</button>}</div>
      {briefing ? (
        <article className="tw-brief-doc">
          <h3 className="tw-brief-title">{briefing.title}</h3>
          <Markdown text={briefing.markdown} />
          <p className="tw-source-line">{briefing.source === "model" ? "Written by the AI model from engine figures." : briefing.fallbackReason ?? "Built-in template."}</p>
        </article>
      ) : <p className="tw-empty">A one-page summary of the current scenario for council officers: situation, impact, hotspots and the fixes with the biggest measured effect.</p>}
    </div>
  );
}
