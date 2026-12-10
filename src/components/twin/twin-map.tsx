"use client";

import { AmbientLight, DirectionalLight, FlyToInterpolator, LightingEffect, type MapViewState, type PickingInfo } from "@deck.gl/core";
import { ColumnLayer, PathLayer, PolygonLayer, ScatterplotLayer, SolidPolygonLayer, TextLayer } from "@deck.gl/layers";
import DeckGL from "@deck.gl/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { LEEDS_LIVERPOOL_CANAL, RIVER_AIRE, type Place } from "../../leeds/places";
import type { LonLat } from "../../leeds/geo";
import type { NetworkView, RouteResult, Snapshot } from "../../mobility/types";

import type { Building, CityContext, MapLayers } from "./map-data";

const HOMES = new Set(["house", "detached", "semidetached_house", "terrace", "residential", "bungalow"]);
/** Leeds is a red-brick city: terraces and houses get a muted brick tone, towers and offices stay stone grey. */
function buildingColour(d: Building): [number, number, number, number] {
  if (d.k === "pitch") return [44, 104, 70, 255];
  if (d.k === "landmark") return [214, 222, 226, 255];
  if (d.h > 40) return [158, 172, 182, 255];
  if (d.k && HOMES.has(d.k)) return [124, 98, 90, 255];
  if (d.k === "university" || d.k === "college" || d.k === "school") return [112, 112, 136, 255];
  if (d.k === "industrial" || d.k === "warehouse") return [92, 104, 108, 255];
  return [108, 124, 135, 255];
}

export const HOME_VIEW: MapViewState = { longitude: -1.5505, latitude: 53.7962, zoom: 13.9, pitch: 56, bearing: -18 };

/** Camera stops for the guided fly-through. */
export const TOUR: { label: string; view: MapViewState; hold: number }[] = [
  { label: "Leeds city centre", view: { longitude: -1.5455, latitude: 53.7978, zoom: 15.4, pitch: 62, bearing: 18 }, hold: 1600 },
  { label: "Leeds Station and the River Aire", view: { longitude: -1.5482, latitude: 53.7944, zoom: 16.1, pitch: 66, bearing: -32 }, hold: 1600 },
  { label: "Kirkstall Road floodplain", view: { longitude: -1.5715, latitude: 53.8028, zoom: 15.2, pitch: 58, bearing: 62 }, hold: 1600 },
  { label: "University quarter", view: { longitude: -1.5535, latitude: 53.8062, zoom: 15.5, pitch: 60, bearing: 140 }, hold: 1600 },
  { label: "Elland Road", view: { longitude: -1.5705, latitude: 53.7792, zoom: 15.3, pitch: 60, bearing: -110 }, hold: 1600 },
  { label: "Leeds", view: HOME_VIEW, hold: 0 },
];

const lighting = new LightingEffect({
  ambient: new AmbientLight({ color: [255, 255, 255], intensity: 1.15 }),
  sun: new DirectionalLight({ color: [255, 244, 228], intensity: 1.6, direction: [-2.5, -4, -6] }),
});

type RGBA = [number, number, number, number];
const PEOPLE_RAMP: [number, RGBA][] = [[60, [40, 120, 120, 0]], [250, [48, 160, 150, 150]], [700, [120, 205, 150, 190]], [1300, [240, 205, 95, 215]], [2200, [245, 140, 65, 230]], [3500, [232, 72, 72, 240]]];
const VEHICLE_RAMP: [number, RGBA][] = [[1, [60, 90, 160, 0]], [6, [80, 120, 210, 150]], [18, [120, 120, 235, 190]], [40, [190, 110, 230, 220]], [80, [240, 95, 170, 235]]];

function ramp(value: number, stops: [number, RGBA][]): RGBA {
  if (value <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (value <= stops[i][0]) {
      const [a, ca] = stops[i - 1];
      const [b, cb] = stops[i];
      const t = (value - a) / (b - a);
      return ca.map((c, k) => Math.round(c + (cb[k] - c) * t)) as RGBA;
    }
  }
  return stops[stops.length - 1][1];
}

function congestionColour(x: number, closed: boolean): RGBA {
  if (closed) return [214, 92, 230, 255];
  if (x < 0.45) return [70, 118, 128, 170];
  if (x < 0.75) return [92, 200, 150, 220];
  if (x < 0.95) return [238, 196, 92, 235];
  if (x < 1.2) return [242, 136, 70, 245];
  return [236, 72, 72, 255];
}

const GROUND: LonLat[][] = [[[-1.62, 53.76], [-1.49, 53.76], [-1.49, 53.84], [-1.62, 53.84]]];

/** Nudges labels of neighbouring places apart. */
const LABEL_ANCHOR: Record<string, "start" | "end"> = { "leeds-station": "end", trinity: "start", lgi: "end", "kirkgate-market": "start", briggate: "end", arena: "start" };
const LABEL_LIFT: Record<string, number> = { "millennium-square": 18, "uni-leeds": -4 };

const ROAD_WIDTH = [16, 13, 10, 8, 6.5, 4, 3];

interface Props {
  network: NetworkView;
  places: Place[];
  buildings: Building[];
  context: CityContext | null;
  snapshot: Snapshot | null;
  layers: MapLayers;
  route: RouteResult | null;
  pickMode: "from" | "to" | null;
  onPick: (at: LonLat) => void;
  tourToken: number;
  onTourStep?: (label: string | null) => void;
  focus?: { at: LonLat; token: number } | null;
  homeToken?: number;
}

export function TwinMap({ network, places, buildings, context, snapshot, layers, route, pickMode, onPick, tourToken, onTourStep, focus, homeToken }: Props) {
  const [viewState, setViewState] = useState<MapViewState>(HOME_VIEW);
  const [tick, setTick] = useState(0);
  const timers = useRef<number[]>([]);
  const closed = useMemo(() => new Set(snapshot?.closed ?? []), [snapshot]);

  // Animation clock for pulsing hotspots and the moving route marker.
  useEffect(() => {
    if (!route && !snapshot?.hotspots.length) return;
    let frame = 0;
    let last = 0;
    const loop = (t: number) => {
      if (t - last > 50) { setTick(t); last = t; }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [route, snapshot?.hotspots.length]);

  // Guided fly-through.
  useEffect(() => {
    if (!tourToken) return;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    let delay = 0;
    TOUR.forEach((stop, i) => {
      const duration = i === 0 ? 3000 : 3400;
      timers.current.push(window.setTimeout(() => {
        onTourStep?.(stop.label);
        setViewState({ ...stop.view, transitionDuration: duration, transitionInterpolator: new FlyToInterpolator({ curve: 1.3 }) });
      }, delay));
      delay += duration + stop.hold;
    });
    timers.current.push(window.setTimeout(() => onTourStep?.(null), delay));
    return () => timers.current.forEach((t) => window.clearTimeout(t));
  }, [tourToken, onTourStep]);

  useEffect(() => {
    if (!homeToken) return;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    onTourStep?.(null);
    setViewState({ ...HOME_VIEW, transitionDuration: 1800, transitionInterpolator: new FlyToInterpolator() });
  }, [homeToken, onTourStep]);

  useEffect(() => {
    if (!focus) return;
    setViewState((v) => ({ ...v, longitude: focus.at[0], latitude: focus.at[1], zoom: Math.max(v.zoom, 15), transitionDuration: 1600, transitionInterpolator: new FlyToInterpolator() }));
  }, [focus]);

  const cells = useMemo(() => {
    if (!snapshot) return [] as { at: LonLat; v: number; depth: number; i: number }[];
    const g = snapshot.grid;
    const out: { at: LonLat; v: number; depth: number; i: number }[] = [];
    const src = layers.heat === "vehicles" ? snapshot.vehicles : snapshot.people;
    for (let i = 0; i < src.length; i++) {
      const v = src[i];
      if (v < (layers.heat === "vehicles" ? 1.5 : 70) && !snapshot.flood[i]) continue;
      out.push({ at: [g.west + ((i % g.cols) + 0.5) * g.dLon, g.south + (Math.floor(i / g.cols) + 0.5) * g.dLat], v, depth: snapshot.flood[i], i });
    }
    return out;
  }, [snapshot, layers.heat]);

  const floodCells = useMemo(() => {
    if (!snapshot) return [];
    const g = snapshot.grid;
    const out: { poly: LonLat[]; depth: number }[] = [];
    snapshot.flood.forEach((d, i) => {
      if (!d) return;
      const x = g.west + (i % g.cols) * g.dLon;
      const y = g.south + Math.floor(i / g.cols) * g.dLat;
      out.push({ depth: d, poly: [[x, y], [x + g.dLon, y], [x + g.dLon, y + g.dLat], [x, y + g.dLat]] });
    });
    return out;
  }, [snapshot]);

  const routePath = route?.smart.path ?? null;
  const marker = useMemo(() => {
    if (!routePath || routePath.length < 2) return null;
    const lens = [0];
    for (let i = 1; i < routePath.length; i++) lens.push(lens[i - 1] + Math.hypot(routePath[i][0] - routePath[i - 1][0], (routePath[i][1] - routePath[i - 1][1]) * 1.7));
    return { lens, total: lens[lens.length - 1] };
  }, [routePath]);
  let markerAt: LonLat | null = null;
  if (routePath && marker) {
    const d = ((tick / 7000) % 1) * marker.total;
    let i = 1;
    while (i < marker.lens.length - 1 && marker.lens[i] < d) i++;
    const t = (d - marker.lens[i - 1]) / Math.max(1e-9, marker.lens[i] - marker.lens[i - 1]);
    markerAt = [routePath[i - 1][0] + (routePath[i][0] - routePath[i - 1][0]) * t, routePath[i - 1][1] + (routePath[i][1] - routePath[i - 1][1]) * t];
  }
  const pulse = (Math.sin(tick / 260) + 1) / 2;

  // Stable data arrays: a new array makes deck.gl recompute that layer's attributes, and the
  // animation clock re-renders this component about 20 times a second.
  const major = useMemo(() => places.filter((p) => ["station", "hospital", "campus", "stadium", "venue", "civic", "retail", "landmark"].includes(p.kind)), [places]);
  const waterways = useMemo(() => (context?.waterways.length ? context.waterways : [{ p: RIVER_AIRE as LonLat[], k: "river" }, { p: LEEDS_LIVERPOOL_CANAL as LonLat[], k: "canal" }]), [context]);
  const heatCells = useMemo(() => cells.filter((c) => c.v > (layers.heat === "vehicles" ? 1.5 : 70)), [cells, layers.heat]);
  const routeData = useMemo(() => (route ? { naive: [route.naive], smart: [route.smart], ends: [route.smart.path[0], route.smart.path[route.smart.path.length - 1]] } : null), [route]);

  const layerList = [
    new SolidPolygonLayer({ id: "ground", data: GROUND, getPolygon: (d: LonLat[]) => d, getFillColor: [13, 21, 25, 255], pickable: true }),
    !!context?.parks.length && new SolidPolygonLayer({ id: "parks", data: context.parks, getPolygon: (d: LonLat[]) => d, getFillColor: [22, 44, 36, 255] }),
    !!context?.water.length && new SolidPolygonLayer({ id: "water", data: context.water, getPolygon: (d: LonLat[]) => d, getFillColor: [26, 70, 98, 255] }),
    new PathLayer({
      id: "waterways", data: waterways,
      getPath: (d: { p: LonLat[] }) => d.p, getWidth: (d: { k: string }) => (d.k === "river" ? 34 : 14), widthUnits: "meters", getColor: [38, 96, 132, 255], jointRounded: true, capRounded: true,
    }),
    new PathLayer({
      id: "roads", data: network.edges, pickable: true, widthUnits: "meters", jointRounded: true, capRounded: true,
      getPath: (d: NetworkView["edges"][number]) => d.path,
      getWidth: (d: NetworkView["edges"][number]) => ROAD_WIDTH[d.cls] ?? 3,
      getColor: (_d: unknown, { index }: { index: number }) => (layers.traffic && snapshot ? congestionColour(snapshot.congestion[index] ?? 0, closed.has(index)) : [52, 66, 74, 255]),
      updateTriggers: { getColor: [snapshot, layers.traffic] },
      parameters: { depthTest: false },
    }),
    layers.flood && floodCells.length > 0 && new SolidPolygonLayer({
      id: "flood", data: floodCells, extruded: true, getPolygon: (d: { poly: LonLat[] }) => d.poly, getElevation: (d: { depth: number }) => d.depth * 3.2,
      getFillColor: (d: { depth: number }) => [46, 132, 214, Math.min(225, 120 + d.depth * 45)], material: false,
    }),
    layers.buildings && buildings.length > 0 && new PolygonLayer({
      id: "buildings", data: buildings, extruded: true, pickable: true, wireframe: false, stroked: false,
      getPolygon: (d: Building) => d.p, getElevation: (d: Building) => d.h,
      getFillColor: buildingColour,
      material: { ambient: 0.35, diffuse: 0.6, shininess: 24, specularColor: [60, 64, 70] },
      opacity: layers.heat === "off" ? 1 : 0.88,
    }),
    layers.heat !== "off" && new ColumnLayer({
      id: "heat", data: heatCells, diskResolution: 4, radius: 40, angle: 45, opacity: 0.92, extruded: true, pickable: true,
      getPosition: (d: { at: LonLat }) => d.at,
      getElevation: (d: { v: number }) => (layers.heat === "vehicles" ? Math.min(260, d.v * 2.4) : Math.min(300, d.v * 0.06)),
      getFillColor: (d: { v: number }) => ramp(d.v, layers.heat === "vehicles" ? VEHICLE_RAMP : PEOPLE_RAMP),
      material: { ambient: 0.6, diffuse: 0.5 }, updateTriggers: { getFillColor: [layers.heat], getElevation: [layers.heat] },
      transitions: { getElevation: 500 },
    }),
    routeData && new PathLayer({ id: "route-usual", data: routeData.naive, getPath: (d: { path: LonLat[] }) => d.path, getWidth: 9, widthUnits: "meters", widthMinPixels: 3, getColor: [236, 241, 243, 150], jointRounded: true, capRounded: true, parameters: { depthTest: false } }),
    routeData && new PathLayer({ id: "route-casing", data: routeData.smart, getPath: (d: { path: LonLat[] }) => d.path, getWidth: 30, widthUnits: "meters", widthMinPixels: 9, getColor: [6, 12, 16, 210], jointRounded: true, capRounded: true, parameters: { depthTest: false } }),
    routeData && new PathLayer({ id: "route-smart", data: routeData.smart, getPath: (d: { path: LonLat[] }) => d.path, getWidth: 16, widthUnits: "meters", widthMinPixels: 5, getColor: [96, 228, 255, 255], jointRounded: true, capRounded: true, parameters: { depthTest: false } }),
    markerAt && new ScatterplotLayer({ id: "route-marker", data: [markerAt], getPosition: (d: LonLat) => d, getRadius: 26, radiusMinPixels: 7, getFillColor: [255, 255, 255, 255], stroked: true, getLineColor: [96, 228, 255, 255], lineWidthMinPixels: 3, parameters: { depthTest: false } }),
    routeData && new ScatterplotLayer({ id: "route-ends", data: routeData.ends, getPosition: (d: LonLat) => d, getRadius: 30, radiusMinPixels: 8, getFillColor: (_d: LonLat, { index }: { index: number }) => (index === 0 ? [96, 228, 255, 255] : [255, 196, 92, 255]), stroked: true, getLineColor: [10, 16, 21, 255], lineWidthMinPixels: 2, parameters: { depthTest: false } }),
    snapshot && new ScatterplotLayer({
      id: "hotspots", data: snapshot.hotspots, getPosition: (d: Snapshot["hotspots"][number]) => d.at, stroked: true, filled: false,
      getRadius: (d: Snapshot["hotspots"][number]) => (d.severity === "critical" ? 150 : 110), radiusScale: 0.7 + pulse * 0.5, lineWidthMinPixels: 2.5,
      getLineColor: (d: Snapshot["hotspots"][number]) => (d.severity === "critical" ? [238, 92, 86, 230] : d.severity === "warning" ? [240, 186, 96, 220] : [139, 223, 206, 180]),
      parameters: { depthTest: false },
    }),
    layers.labels && new TextLayer({
      id: "labels", data: major, getPosition: (d: Place) => [...d.at, 60] as unknown as LonLat, getText: (d: Place) => d.name, getSize: 13, sizeUnits: "pixels",
      getColor: [236, 241, 243, 255], fontFamily: "Inter, 'Segoe UI', Arial, sans-serif", fontWeight: 600, outlineWidth: 3, outlineColor: [10, 16, 21, 230],
      fontSettings: { sdf: true, fontSize: 64, buffer: 6 }, getTextAnchor: (d: Place) => LABEL_ANCHOR[d.id] ?? "middle", getAlignmentBaseline: "bottom",
      getPixelOffset: (d: Place) => [LABEL_ANCHOR[d.id] === "end" ? -6 : LABEL_ANCHOR[d.id] === "start" ? 6 : 0, LABEL_LIFT[d.id] ?? 0], billboard: true, parameters: { depthTest: false },
      characterSet: "auto",
    }),
  ].filter(Boolean);

  const getTooltip = (info: PickingInfo) => {
    if (!info.object) return null;
    const style = { background: "#10181e", color: "#ecf1f3", border: "1px solid #253039", borderRadius: "8px", fontSize: "12px", padding: "8px 10px" };
    if (info.layer?.id === "heat") {
      const c = info.object as { v: number; depth: number };
      return { text: layers.heat === "vehicles" ? `About ${Math.round(c.v)} vehicles in this 100 m square` : `About ${Math.round(c.v).toLocaleString("en-GB")} people per hectare${c.depth ? `\nFlood water ${c.depth.toFixed(1)} m` : ""}`, style };
    }
    if (info.layer?.id === "roads") {
      const e = info.object as NetworkView["edges"][number];
      const x = snapshot?.congestion[info.index] ?? 0;
      return { text: `${e.name || "Unnamed road"}\n${closed.has(info.index) ? "Closed to traffic" : `${Math.round(x * 100)}% of capacity`}`, style };
    }
    if (info.layer?.id === "buildings") {
      const b = info.object as Building;
      return { text: `${b.n || "Building"} · ${Math.round(b.h)} m`, style };
    }
    return null;
  };

  return (
    <DeckGL
      viewState={viewState}
      onViewStateChange={({ viewState: next }) => setViewState(next as MapViewState)}
      controller={{ dragRotate: true, touchRotate: true, inertia: true }}
      layers={layerList}
      effects={[lighting]}
      getTooltip={getTooltip}
      getCursor={({ isDragging }) => (pickMode ? "crosshair" : isDragging ? "grabbing" : "grab")}
      onClick={(info) => { if (pickMode && info.coordinate) onPick([info.coordinate[0], info.coordinate[1]]); }}
      style={{ position: "absolute", inset: "0" }}
    />
  );
}
