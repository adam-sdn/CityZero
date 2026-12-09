"use client";

import { useState, type KeyboardEvent } from "react";
import dynamic from "next/dynamic";
import { Crosshair, Minus, Navigation2, Plus } from "lucide-react";
import type { CityState, FacilityKind, Point } from "../contracts";

interface CityMapProps {
  state: CityState;
  selectedId: string | null;
  onSelect: (id: string) => void;
  showFlood: boolean;
}

const points = (value: Point[]) => value.map((p) => `${p.x},${p.y}`).join(" ");
const conditionColor = (health: number) => health < 35 ? "var(--red)" : health < 75 ? "var(--amber)" : "var(--teal)";

function activate(event: KeyboardEvent<SVGGElement>, callback: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    callback();
  }
}

function FacilitySymbol({ kind }: { kind: FacilityKind }) {
  if (kind === "hospital") return <path d="M-2-7h4v5h5v4H2v5h-4V2h-5v-4h5z" fill="currentColor" stroke="none" />;
  if (kind === "substation") return <path d="m1-9-7 11h5l-1 7 8-12H1l2-6Z" fill="currentColor" stroke="none" />;
  return <><path d="M0-8C-2-5-6-1-6 3a6 6 0 0 0 12 0C6-1 2-5 0-8Z" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M-3 4a3 3 0 0 0 3 2" fill="none" stroke="currentColor" strokeWidth="1.3" /></>;
}

function SimulationSchematic({ state, selectedId, onSelect, showFlood }: CityMapProps) {
  const [zoom, setZoom] = useState(1);
  const width = state.scenario.mapWidth;
  const height = state.scenario.mapHeight;
  const viewWidth = width / zoom;
  const viewHeight = height / zoom;
  const activeFlood = state.districts.some((district) => district.floodLevel > 0);

  return <div className="map-stage">
    <svg className="city-map" viewBox={`${(width - viewWidth) / 2} ${(height - viewHeight) / 2} ${viewWidth} ${viewHeight}`} role="group" aria-label="Interactive city infrastructure map">
      <title>City infrastructure digital twin</title>
      <desc>Select a district, road or facility to inspect its current condition. The infrastructure list below provides the same facilities in a table.</desc>
      <defs>
        <pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="var(--color-map-district-border)" strokeWidth=".6" opacity=".32" /></pattern>
        <pattern id="flood-hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="12" stroke="var(--color-map-flood-line)" strokeWidth="1" opacity=".5" /></pattern>
        <linearGradient id="river-fill" x1="0" x2="1"><stop offset="0" stopColor="var(--color-map-river)" /><stop offset="1" stopColor="var(--color-map-river)" /></linearGradient>
      </defs>
      <rect width={width} height={height} fill="var(--color-map-background)" />
      <rect width={width} height={height} fill="url(#map-grid)" />

      {/* The river is a visual landmark. Flood coverage below uses district state. */}
      <path d={`M${width * .77} -25 C${width * .7} ${height * .17},${width * .91} ${height * .21},${width * .82} ${height * .39} S${width * .69} ${height * .65},${width * .88} ${height + 25}`} fill="none" stroke="var(--color-map-river-edge)" strokeWidth="68" />
      <path d={`M${width * .77} -25 C${width * .7} ${height * .17},${width * .91} ${height * .21},${width * .82} ${height * .39} S${width * .69} ${height * .65},${width * .88} ${height + 25}`} fill="none" stroke="url(#river-fill)" strokeWidth="63" />
      <text className="river-label" transform={`translate(${width * .825},${height * .3}) rotate(63)`}>RIVER CORRIDOR</text>

      {state.districts.map((district, districtIndex) => <g key={district.id}>
        <clipPath id={`clip-${district.id}`}><polygon points={points(district.polygon)} /></clipPath>
        <g role="button" tabIndex={0} aria-pressed={selectedId === district.id} aria-label={`${district.name}, flood ${Math.round(district.floodLevel)} percent. Inspect district.`} onClick={() => onSelect(district.id)} onKeyDown={(event) => activate(event, () => onSelect(district.id))} className={`map-asset${selectedId === district.id ? " selected" : ""}`}>
          <polygon className={`map-district${district.floodLevel > 15 ? " impacted" : ""}`} points={points(district.polygon)} style={selectedId === district.id ? { stroke: "var(--teal)", strokeWidth: 2 } : undefined} />
          <g clipPath={`url(#clip-${district.id})`} pointerEvents="none">
            {Array.from({ length: 30 }, (_, index) => {
              const minX = Math.min(...district.polygon.map((p) => p.x));
              const maxX = Math.max(...district.polygon.map((p) => p.x));
              const minY = Math.min(...district.polygon.map((p) => p.y));
              const maxY = Math.max(...district.polygon.map((p) => p.y));
              const x = minX + 19 + (index % 6) * (maxX - minX - 28) / 6;
              const y = minY + 20 + Math.floor(index / 6) * (maxY - minY - 28) / 5;
              return <rect key={index} x={x} y={y} width={15 + ((index * 7 + districtIndex) % 11)} height={11 + ((index * 3) % 13)} rx="1.5" className={index % 3 === 0 ? "map-building-alt" : "map-building"} />;
            })}
            {showFlood && district.floodLevel > 0 && <>
              <polygon points={points(district.polygon)} fill="var(--color-map-flood)" opacity={Math.min(.18 + district.floodLevel / 220, .65)} />
              <polygon points={points(district.polygon)} fill="url(#flood-hatch)" opacity={Math.min(district.floodLevel / 55, 1)} />
            </>}
          </g>
          <text x={district.position.x} y={district.position.y + 50} className="district-label" textAnchor="middle" pointerEvents="none">{district.name.toUpperCase()}</text>
          {showFlood && district.floodLevel > 0 && <text x={district.position.x} y={district.position.y + 67} fill="var(--color-map-flood-line)" fontSize="9" textAnchor="middle" fontFamily="var(--font-mono)" pointerEvents="none">FLOOD {Math.round(district.floodLevel)}%</text>}
        </g>
      </g>)}

      {state.roads.map((road) => <g key={road.id} className="map-asset" role="button" tabIndex={0} aria-pressed={selectedId === road.id} aria-label={`${road.name}, ${road.status}, congestion ${Math.round(road.congestion)} percent. Inspect road.`} onClick={() => onSelect(road.id)} onKeyDown={(event) => activate(event, () => onSelect(road.id))}>
        <polyline className="map-road-base" points={points(road.points)} />
        <polyline className={`map-road${road.status === "blocked" ? " closed" : road.status === "restricted" || road.congestion > 60 ? " congested" : ""}`} points={points(road.points)} style={selectedId === road.id ? { stroke: "var(--color-selection)", strokeWidth: 6 } : undefined} />
        {road.status === "open" && <polyline className="map-road-line" points={points(road.points)} />}
        <polyline points={points(road.points)} fill="none" stroke="transparent" strokeWidth="19" />
        <title>{road.name}: {road.status}</title>
      </g>)}

      {state.facilities.map((facility) => <g key={facility.id} className={`map-asset${selectedId === facility.id ? " selected" : ""}`} role="button" tabIndex={0} aria-pressed={selectedId === facility.id} aria-label={`${facility.name}, ${facility.status}, health ${Math.round(facility.health)} percent. Inspect facility.`} onClick={() => onSelect(facility.id)} onKeyDown={(event) => activate(event, () => onSelect(facility.id))} transform={`translate(${facility.position.x},${facility.position.y})`} style={{ color: facility.status === "offline" ? "var(--red)" : facility.status === "degraded" || facility.status === "recovering" ? "var(--amber)" : conditionColor(facility.health) }}>
        <circle r="24" fill="currentColor" opacity=".1" />
        <circle className="asset-selection" r="27" />
        <rect className="asset-outer" x="-16" y="-16" width="32" height="32" rx="7" />
        <FacilitySymbol kind={facility.kind} />
        <circle cx="13" cy="-13" r="3.5" fill="currentColor" stroke="var(--color-map-district)" strokeWidth="1.5" />
        <text className="asset-label" x="0" y="34">{facility.name}</text>
        <title>{facility.name} — {facility.status}</title>
      </g>)}
    </svg>

    <div className="map-coordinates mono"><span>GRID / {width} × {height}</span><span>SCENARIO {state.scenario.version}</span></div>
    <div className="map-corner-label mono">{activeFlood ? "FLOOD IMPACT DETECTED" : "ALL DISTRICTS MONITORED"}</div>
    <div className="north-marker"><span>N</span><Navigation2 size={18} strokeWidth={1.3}  aria-hidden="true" /></div>
    <div className="map-scale mono"><div className="map-scale-line" />SYNTHETIC CITY GRID</div>
    <div className="map-navigation" aria-label="Map zoom">
      <button className="icon-button" aria-label="Zoom in" disabled={zoom >= 1.8} onClick={() => setZoom((value) => Math.min(1.8, value + .2))}><Plus size={14}  aria-hidden="true" /></button>
      <button className="icon-button" aria-label="Zoom out" disabled={zoom <= .8} onClick={() => setZoom((value) => Math.max(.8, value - .2))}><Minus size={14}  aria-hidden="true" /></button>
      <button className="icon-button" aria-label="Fit city to map" onClick={() => setZoom(1)}><Crosshair size={14}  aria-hidden="true" /></button>
    </div>
  </div>;
}


const LeedsMap = dynamic(() => import("./leeds-map").then((module) => module.LeedsMap), {
  ssr: false,
  loading: () => <div className="leeds-map-stage leeds-map-placeholder" role="status">Preparing the Leeds 3D map…</div>,
});

export function CityMap(props: CityMapProps) {
  const [view, setView] = useState<"leeds" | "schematic">("leeds");
  return <div className="city-map-environment">
    <div className="map-environment-switch" role="group" aria-label="Map environment">
      <button className="button" aria-pressed={view === "leeds"} onClick={() => setView("leeds")}>Leeds 3D</button>
      <button className="button" aria-pressed={view === "schematic"} onClick={() => setView("schematic")}>Simulation schematic</button>
      <span>{view === "leeds" ? "Source-derived geography" : "Synthetic lab geometry; not a Leeds street map"}</span>
    </div>
    {view === "leeds" ? <LeedsMap state={props.state} onSelect={props.onSelect} showFlood={props.showFlood} /> : <SimulationSchematic {...props} />}
  </div>;
}
