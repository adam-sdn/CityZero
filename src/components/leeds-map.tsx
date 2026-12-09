"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Feature, FeatureCollection, Geometry, GeoJsonProperties } from "geojson";
import type { GeoJSONSource, Map as LibreMap, MapGeoJSONFeature, StyleSpecification } from "maplibre-gl";
import type { CityState } from "../contracts";
import { buildGeographicContext } from "../geospatial";
import { buildAgentMapAssignments, groupAgentMapAssignments } from "../geospatial/agent-markers";

type Collection = FeatureCollection<Geometry, GeoJsonProperties>;
type LayerName = "buildings" | "roads" | "railways" | "water" | "parks" | "facilities";
interface Manifest {
  attributions?: string[];
  flood_risk?: { public_features?: number };
  bounds?: [number, number, number, number];
  detail_bounds?: [number, number, number, number];
  terrain?: { tiles?: string[]; minzoom?: number; maxzoom?: number; bounds?: [number, number, number, number]; encoding?: "mapbox" | "terrarium"; tileSize?: number };
}
interface TileMetadata { tiles: string[]; minzoom?: number; maxzoom?: number; bounds?: [number, number, number, number] }
interface Geography { manifest: Manifest; boundary: Collection; layers: Record<LayerName, Collection>; vectorTiles?: TileMetadata; floodRisk: Collection | null }
export interface GeographicOverlays {
  responseZones: Collection;
  affectedRoads: Collection;
  affectedFacilities: Collection;
  syntheticUtilities: Collection;
}
export interface LeedsMapProps {
  state: CityState;
  showFlood: boolean;
  onSelect: (id: string) => void;
  overlays?: GeographicOverlays;
}

type MobilityMode = "vehicles" | "pedestrians";
const MOBILITY_HOTSPOTS: Record<string, { label: string; route?: [number, number][]; points: [number, number][]; pointLabels?: string[]; note: string }> = {
  "university-induction": { label: "University induction", points: [[-1.554, 53.807], [-1.548, 53.801]], pointLabels: ["University of Leeds · approximate", "Leeds Beckett · approximate"], note: "Approximate campus focus · synthetic arrivals" },
  "otley-run": { label: "Otley Run", route: [[-1.579, 53.818], [-1.566, 53.812], [-1.557, 53.807], [-1.549, 53.802]], points: [[-1.579, 53.818], [-1.566, 53.812], [-1.557, 53.807], [-1.549, 53.802]], pointLabels: ["Assumed corridor", "", "", ""], note: "Assumed Headingley-to-centre corridor · illustrative only" },
  "leeds-united-matchday": { label: "Leeds United matchday", points: [[-1.572, 53.777]], pointLabels: ["Elland Road · approximate"], note: "Approximate Elland Road focus · synthetic arrivals and dispersal" },
  "arena-event": { label: "First Direct Arena event", points: [[-1.535, 53.803]], pointLabels: ["Arena area · approximate"], note: "Approximate arena focus · synthetic arrivals and dispersal" },
};

// These are the synthetic scenario sectors used by the simulation. They are
// intentionally not interpreted as real campus/street catchments.
const MOBILITY_FOCUS_DISTRICTS: Record<string, readonly string[]> = {
  "university-induction": ["northbank", "old-town", "civic-centre"],
  "otley-run": ["west-end", "northbank", "old-town", "civic-centre"],
  "leeds-united-matchday": ["west-end", "southbank", "east-market"],
  "arena-event": ["northbank", "old-town", "civic-centre", "east-market"],
};

function mobilityPressure(state: CityState, mode: MobilityMode): number | null {
  const scenarioId = state.mobility?.scenarioId;
  const focusDistricts = scenarioId ? MOBILITY_FOCUS_DISTRICTS[scenarioId] : undefined;
  if (!scenarioId || !focusDistricts) return null;
  const roadIds = new Set(state.roads
    .filter((road) => focusDistricts.includes(road.fromDistrictId) || focusDistricts.includes(road.toDistrictId))
    .map((road) => road.id));
  const relevant = state.mobility!.flows.filter((flow) => roadIds.has(flow.roadId));
  if (!relevant.length) return 0;
  const field = mode === "vehicles" ? "vehicleCongestion" : "pedestrianCongestion";
  return relevant.reduce((sum, flow) => sum + flow[field], 0) / relevant.length;
}

function mobilityFeatures(state: CityState, mode: MobilityMode): Collection {
  const mobility = state.mobility;
  const hotspot = mobility?.scenarioId ? MOBILITY_HOTSPOTS[mobility.scenarioId] : undefined;
  if (!mobility?.scenarioId || !hotspot) return EMPTY;
  const pressure = mobilityPressure(state, mode) ?? 0;
  const features: Feature<Geometry, GeoJsonProperties>[] = hotspot.points.map((coordinates, index) => ({
    type: "Feature", id: `mobility-${mobility.scenarioId}-${mode}-${index}`,
    geometry: { type: "Point", coordinates },
    properties: { mode, pressure, label: hotspot.label, markerLabel: hotspot.pointLabels?.[index] ?? hotspot.label, note: hotspot.note, synthetic: true },
  }));
  if (hotspot.route) features.push({
    type: "Feature", id: `mobility-${mobility.scenarioId}-${mode}-route`,
    geometry: { type: "LineString", coordinates: hotspot.route },
    properties: { mode, pressure, label: hotspot.label, note: hotspot.note, synthetic: true },
  });
  return { type: "FeatureCollection", features };
}

const DETAIL_BOUNDS: [number, number, number, number] = [-1.58, 53.775, -1.50, 53.825];
const BOROUGH_BOUNDS: [number, number, number, number] = [-1.8005, 53.6989, -1.2903, 53.9459];
const LAYER_NAMES: LayerName[] = ["parks", "water", "roads", "railways", "buildings", "facilities"];
const EMPTY: Collection = { type: "FeatureCollection", features: [] };
const layerLabels: Record<LayerName, string> = { buildings: "3D buildings", roads: "Roads", railways: "Railways", water: "Rivers and waterways", parks: "Parks and green space", facilities: "Mapped emergency facilities" };
const heightSources: Record<string, string> = { osm_height: "OSM height tag", osm_levels_estimate: "Estimated from OSM levels", dsm_dtm_estimate: "Estimated from LiDAR surface minus ground", default_estimate: "Default height estimate" };
const property = (feature: Feature | MapGeoJSONFeature | null, key: string) => feature?.properties?.[key];
const featureName = (feature: Feature | MapGeoJSONFeature) => String(property(feature, "name") || `${(property(feature, "kind") === "yes" ? "Building" : property(feature, "kind")) || "Mapped feature"} ${property(feature, "source_id") || property(feature, "osm_id") || feature.id || ""}`);
const sourceId = (feature: Feature | MapGeoJSONFeature) => String(property(feature, "source_id") || property(feature, "osm_id") || feature.id || "Not supplied");
const numberText = (value: unknown, unit: string) => typeof value === "number" && Number.isFinite(value) ? `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value)} ${unit}` : "Not available";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// URL normalisation escapes braces; MapLibre substitutes only literal tile tokens.
const absoluteTileTemplate = (template: string) => new URL(template, window.location.origin).href
  .replace(/%7B(z|x|y)%7D/gi, (_, token: string) => `{${token.toLowerCase()}}`);


function centre(feature: Feature | MapGeoJSONFeature): [number, number] | null {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  function visit(coordinates: unknown) {
    if (!Array.isArray(coordinates)) return;
    if (typeof coordinates[0] === "number" && typeof coordinates[1] === "number") {
      west = Math.min(west, coordinates[0]); east = Math.max(east, coordinates[0]);
      south = Math.min(south, coordinates[1]); north = Math.max(north, coordinates[1]);
    } else coordinates.forEach(visit);
  }
  if (feature.geometry.type !== "GeometryCollection") visit(feature.geometry.coordinates);
  return Number.isFinite(west) ? [(west + east) / 2, (south + north) / 2] : null;
}

function mapStyle(data: Geography): StyleSpecification {
  const computed = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => computed.getPropertyValue(name).trim() || fallback;
  const sources: StyleSpecification["sources"] = { boundary: { type: "geojson", data: data.boundary } };
  for (const name of LAYER_NAMES) sources[name] = data.vectorTiles
    ? { type: "vector", tiles: data.vectorTiles.tiles.map((tile) => absoluteTileTemplate(`${tile.replace("{layer}", name)}${tile.includes("?") ? "&" : "?"}delivery=mvt1`)), minzoom: data.vectorTiles.minzoom ?? 10, maxzoom: data.vectorTiles.maxzoom ?? 14, bounds: data.vectorTiles.bounds, promoteId: "source_id" }
    : { type: "geojson", data: data.layers[name], generateId: true };
  sources["official-risk"] = { type: "geojson", data: data.floodRisk ?? EMPTY };
  sources.heritage = { type: "geojson", data: EMPTY };
  sources.overview = { type: "geojson", data: new URL("/geospatial/overview.geojson", window.location.origin).href, generateId: true };
  for (const name of ["responseZones", "affectedRoads", "affectedFacilities", "syntheticUtilities", "mobility-demand"]) sources[name] = { type: "geojson", data: EMPTY };
  const terrain = data.manifest.terrain;
  if (terrain?.tiles?.length) sources["leeds-terrain"] = { type: "raster-dem", tiles: terrain.tiles.map((tile) => absoluteTileTemplate(tile)), tileSize: terrain.tileSize ?? 256, minzoom: terrain.minzoom ?? 11, maxzoom: terrain.maxzoom ?? 13, bounds: terrain.bounds, encoding: terrain.encoding ?? "mapbox" };
  const style: StyleSpecification = {
    version: 8,
    sources,
    light: { anchor: "viewport", color: token("--color-text", "#E8F1F5"), intensity: .45, position: [1.5, 200, 45] },
    layers: [
      { id: "background", type: "background", paint: { "background-color": token("--color-map-background", "#17191A") } },
      { id: "borough-fill", type: "fill", source: "boundary", paint: { "fill-color": token("--color-map-district", "#25292B"), "fill-opacity": .6 } },
      { id: "overview-parks", type: "fill", source: "overview", maxzoom: 10, filter: ["all", ["==", ["get", "source_layer"], "parks"], ["==", ["geometry-type"], "Polygon"]], paint: { "fill-color": token("--color-map-park", "#244B48"), "fill-opacity": .8 } },
      { id: "overview-water-area", type: "fill", source: "overview", maxzoom: 10, filter: ["all", ["==", ["get", "source_layer"], "water"], ["==", ["geometry-type"], "Polygon"]], paint: { "fill-color": token("--color-map-water", "#3D9FAC"), "fill-opacity": .65 } },
      { id: "overview-water", type: "line", source: "overview", maxzoom: 10, filter: ["==", ["get", "source_layer"], "water"], paint: { "line-color": token("--color-map-water", "#3D9FAC"), "line-width": 1.5 } },
      { id: "overview-roads", type: "line", source: "overview", maxzoom: 10, filter: ["==", ["get", "source_layer"], "roads"], paint: { "line-color": token("--color-map-road", "#648798"), "line-width": .9, "line-opacity": .85 } },
      { id: "overview-railways", type: "line", source: "overview", maxzoom: 10, filter: ["==", ["get", "source_layer"], "railways"], paint: { "line-color": token("--color-healthcare", "#C7BAEB"), "line-width": 1.2, "line-dasharray": [3, 2] } },
      { id: "parks", type: "fill", source: "parks", filter: ["in", ["geometry-type"], ["literal", ["Polygon", "MultiPolygon"]]], paint: { "fill-color": token("--color-map-park", "#244B48"), "fill-opacity": .8 } },
      { id: "water-area", type: "fill", source: "water", filter: ["in", ["geometry-type"], ["literal", ["Polygon", "MultiPolygon"]]], paint: { "fill-color": token("--color-map-water", "#3D9FAC"), "fill-opacity": .65 } },
      { id: "water", type: "line", source: "water", paint: { "line-color": token("--color-map-water", "#3D9FAC"), "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1.5, 17, 9] } },
      { id: "official-risk", type: "fill", source: "official-risk", layout: { visibility: "none" }, paint: { "fill-color": token("--color-blue", "#9BCBE9"), "fill-opacity": .25, "fill-outline-color": token("--color-blue", "#9BCBE9") } },
      { id: "responseZones", type: "fill", source: "responseZones", paint: { "fill-color": token("--color-map-flood", "#3994AF"), "fill-opacity": ["interpolate", ["linear"], ["coalesce", ["get", "floodLevel"], ["get", "flood_level"], 0], 0, 0, 100, .45] } },
      { id: "roads", type: "line", source: "roads", paint: { "line-color": token("--color-map-road", "#648798"), "line-width": ["interpolate", ["linear"], ["zoom"], 11, .5, 16, 3.5, 19, 9] } },
      { id: "mobility-route", type: "line", source: "mobility-demand", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": ["match", ["get", "mode"], "vehicles", token("--color-map-warning", "#F0C48A"), token("--color-map-highlight", "#B7E5E5")], "line-width": 4, "line-opacity": .88, "line-dasharray": [2, 1] } },
      { id: "mobility-hotspots", type: "circle", source: "mobility-demand", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-color": ["match", ["get", "mode"], "vehicles", token("--color-map-warning", "#F0C48A"), token("--color-map-highlight", "#B7E5E5")], "circle-radius": ["interpolate", ["linear"], ["coalesce", ["get", "pressure"], 0], 0, 7, 50, 10, 100, 16, 150, 22, 200, 26], "circle-opacity": ["interpolate", ["linear"], ["coalesce", ["get", "pressure"], 0], 0, .18, 200, .5], "circle-stroke-color": token("--color-map-background", "#17191A"), "circle-stroke-width": 2 } },
      { id: "mobility-labels", type: "symbol", source: "mobility-demand", filter: ["all", ["==", ["geometry-type"], "Point"], ["!=", ["get", "markerLabel"], ""]], layout: { "text-field": ["get", "markerLabel"], "text-size": 10, "text-offset": [0, 1.5], "text-anchor": "top", "text-allow-overlap": true }, paint: { "text-color": "#FFFFFF", "text-halo-color": token("--color-map-background", "#17191A"), "text-halo-width": 1.5 } },
      { id: "railways", type: "line", source: "railways", paint: { "line-color": token("--color-healthcare", "#C7BAEB"), "line-width": 2, "line-dasharray": [3, 2] } },
      { id: "affectedRoads", type: "line", source: "affectedRoads", paint: { "line-color": ["match", ["get", "status"], "blocked", token("--color-danger", "#F2A59A"), token("--color-warning", "#F0C48A")], "line-width": 5, "line-dasharray": [2, 1] } },
      { id: "syntheticUtilities", type: "circle", source: "syntheticUtilities", paint: { "circle-color": token("--color-warning", "#F0C48A"), "circle-radius": 5, "circle-stroke-color": token("--color-map-background", "#17191A"), "circle-stroke-width": 2 } },
      { id: "buildings", type: "fill-extrusion", source: "buildings", minzoom: 12, paint: { "fill-extrusion-color": ["case", ["boolean", ["feature-state", "selected"], false], token("--color-highlight", "#B7E5E5"), ["boolean", ["get", "height_is_estimated"], true], token("--color-map-building-estimated", "#477787"), token("--color-map-building-tagged", "#719CAB")], "fill-extrusion-height": ["coalesce", ["get", "height_m"], 0], "fill-extrusion-base": 0, "fill-extrusion-opacity": .95 } },
      { id: "facilities-area", type: "fill", source: "facilities", filter: ["in", ["geometry-type"], ["literal", ["Polygon", "MultiPolygon"]]], paint: { "fill-color": token("--color-healthcare", "#C7BAEB"), "fill-opacity": .6 } },
      { id: "facilities", type: "circle", source: "facilities", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-color": token("--color-highlight", "#B4E816"), "circle-radius": 6, "circle-stroke-color": token("--color-map-background", "#17191A"), "circle-stroke-width": 2 } },
      { id: "affectedFacilities", type: "circle", source: "affectedFacilities", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-color": ["match", ["get", "status"], "operational", token("--color-highlight", "#B4E816"), "offline", token("--color-danger", "#B3261E"), token("--color-warning", "#895600")], "circle-radius": 9, "circle-stroke-color": token("--color-map-background", "#17191A"), "circle-stroke-width": 2 } },
      { id: "heritage", type: "circle", source: "heritage", layout: { visibility: "none" }, paint: { "circle-color": token("--color-warning", "#895600"), "circle-radius": 5, "circle-stroke-color": token("--color-map-background", "#17191A"), "circle-stroke-width": 1 } },
      { id: "borough-boundary", type: "line", source: "boundary", paint: { "line-color": token("--color-highlight", "#B7E5E5"), "line-width": 2, "line-dasharray": [4, 3] } },
    ],
  };
  for (const layer of style.layers) {
    if (data.vectorTiles && "source" in layer && LAYER_NAMES.includes(layer.source as LayerName)) Object.assign(layer, { "source-layer": layer.source });
  }
  return style;
}

export function LeedsMap({ state, showFlood, onSelect, overlays }: LeedsMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LibreMap | null>(null);
  const selectionRef = useRef<{ source: string; id: string | number; sourceLayer?: string } | null>(null);
  const onSelectRef = useRef(onSelect);
  const [geography, setGeography] = useState<Geography | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rendererDiagnostic, setRendererDiagnostic] = useState<string | null>(null);
  const [terrainError, setTerrainError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<Feature | MapGeoJSONFeature | null>(null);
  const [query, setQuery] = useState("");
  const [featureKind, setFeatureKind] = useState<"buildings" | "facilities">("buildings");
  const [visible, setVisible] = useState<Record<string, boolean>>({ buildings: true, roads: true, railways: true, water: true, parks: true, facilities: true, terrain: true, syntheticUtilities: false, "official-risk": false, heritage: false });
  const [riskError, setRiskError] = useState<string | null>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [heritageError, setHeritageError] = useState<string | null>(null);
  const [terrainElevation, setTerrainElevation] = useState<number | null>(null);
  const [camera, setCamera] = useState({ bearing: -25, pitch: 55, zoom: 14.8 });
  const [selectedAgentGroupId, setSelectedAgentGroupId] = useState<string | null>(null);
  const [mobilityMode, setMobilityMode] = useState<MobilityMode>("pedestrians");
  const agentAssignments = useMemo(() => buildAgentMapAssignments(state), [state]);
  const agentAssignmentGroups = useMemo(() => groupAgentMapAssignments(agentAssignments), [agentAssignments]);
  const selectedAgentGroup = agentAssignmentGroups.find((group) => group.id === selectedAgentGroupId) ?? null;
  onSelectRef.current = onSelect;

  useEffect(() => {
    const abort = new AbortController();
    let disposed = false;
    let renderFailed = false;
    let observer: ResizeObserver | undefined;
    setReady(false); setError(null); setRendererDiagnostic(null); setTerrainError(false); selectionRef.current = null; setSelected(null);
    const timeout = window.setTimeout(() => abort.abort(), 30_000);
    async function load() {
      try {
        const readJSON = async (path: string, optional = false) => {
          const response = await fetch(`/geospatial/${path}`, { signal: abort.signal });
          if (!response.ok) { if (optional && response.status === 404) return null; throw new Error(`The local ${path} dataset could not load (${response.status}).`); }
          return response.json();
        };
        const [manifest, boundary, vectorTiles] = await Promise.all([
          readJSON("manifest.json"), readJSON("leeds-boundary.geojson"), readJSON("vector-tiles.json", true),
        ]);
        let layers: Record<LayerName, Collection>;
        if (vectorTiles?.tiles?.length) {
          const catalog = await readJSON("feature-catalog.json", true);
          layers = Object.fromEntries(LAYER_NAMES.map((name) => [name, catalog?.layers?.[name] ?? EMPTY])) as Geography["layers"];
        } else {
          const files = await Promise.all(LAYER_NAMES.map((name) => readJSON(`${name}.geojson`)));
          layers = Object.fromEntries(LAYER_NAMES.map((name, index) => [name, files[index]])) as Geography["layers"];
        }
        if (disposed) return;
        const data: Geography = { manifest, boundary, vectorTiles: vectorTiles?.tiles?.length ? vectorTiles : undefined, floodRisk: null, layers };
        for (const collection of [data.boundary, ...Object.values(data.layers)]) {
          if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) throw new Error("A local geographic dataset has an invalid format.");
        }
        setGeography(data);
        const libre = await import("maplibre-gl");
        if (disposed || !container.current) return;
        // Next bundles the library away from its adjacent ESM worker. Serve the
        // unmodified, version-matched package worker from the prepared local asset.
        const workerUrl = new URL(`/vendor/maplibre/${libre.getVersion()}/maplibre-gl-worker.mjs`, window.location.origin);
        libre.setWorkerUrl(workerUrl.href);
        const map = new libre.Map({ container: container.current, style: mapStyle(data), center: [-1.548, 53.798], zoom: 14.8, pitch: 55, bearing: -25, minZoom: 9, maxZoom: 19, maxPitch: 75, maxBounds: [[-1.9, 53.63], [-1.2, 54.02]], canvasContextAttributes: { antialias: true }, attributionControl: false });
        mapRef.current = map;
        map.getCanvas().setAttribute("aria-label", "Leeds 3D geographic map. Arrow keys pan; plus and minus zoom. Use camera controls for rotation and tilt, or the geographic feature list for selection.");
        map.addControl(new libre.NavigationControl({ visualizePitch: true }), "top-right");
        map.on("load", () => {
          if (disposed) return;
          if (data.manifest.terrain?.tiles?.length) map.setTerrain({ source: "leeds-terrain", exaggeration: 1 });
          // Readiness is confirmed on idle after the terrain source has loaded.
        });
        map.on("error", (event) => {
          if (disposed) return;
          const source = "sourceId" in event ? String(event.sourceId ?? "unspecified") : "unspecified";
          const message = String(event.error?.message ?? "Unspecified MapLibre error").slice(0, 600);
          const diagnostic = `Source ${source}: ${message}`;
          console.error("[CITYZERO Leeds map] source/render failure", diagnostic);
          setRendererDiagnostic(diagnostic);
          renderFailed = true;
          setReady(false);
          if (String(event.error?.message).includes("terrain") || ("sourceId" in event && event.sourceId === "leeds-terrain")) {
            setTerrainError(true);
            setError("Local terrain could not render. Retry the Leeds map; displayed elevations are not verified.");
          } else setError("A map layer could not render. Retry the map or use the geographic feature list / simulation schematic.");
        });
        map.on("idle", () => {
          if (disposed) return;
          setTerrainElevation(map.queryTerrainElevation(map.getCenter()));
          if (!renderFailed && map.areTilesLoaded() && (!data.manifest.terrain?.tiles?.length || map.isSourceLoaded("leeds-terrain"))) setReady(true);
        });
        map.on("moveend", () => { if (!disposed) setCamera({ bearing: map.getBearing(), pitch: map.getPitch(), zoom: map.getZoom() }); });
        map.on("click", (event) => {
          const layers = ["heritage", "affectedFacilities", "facilities", "facilities-area", "buildings", "affectedRoads", "roads", "overview-roads", "overview-railways", "overview-water", "overview-parks"].filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
          const feature = map.queryRenderedFeatures(event.point, { layers })[0];
          if (!feature) return;
          if (selectionRef.current) map.setFeatureState(selectionRef.current, { selected: false });
          if (feature.id !== undefined) { selectionRef.current = { source: feature.source, id: feature.id, ...(feature.sourceLayer ? { sourceLayer: feature.sourceLayer } : {}) }; map.setFeatureState({ ...selectionRef.current, ...(feature.sourceLayer ? { sourceLayer: feature.sourceLayer } : {}) }, { selected: true }); }
          setSelected(feature);
          if (typeof feature.properties?.simulation_id === "string") onSelectRef.current(feature.properties.simulation_id);
        });
        observer = new ResizeObserver(() => map.resize());
        observer.observe(container.current);
      } catch (reason) {
        if (!disposed) setError(reason instanceof Error && reason.name !== "AbortError" ? reason.message : "The Leeds datasets took too long to load. Retry or use the simulation schematic.");
      } finally { window.clearTimeout(timeout); }
    }
    void load();
    return () => { disposed = true; abort.abort(); window.clearTimeout(timeout); observer?.disconnect(); mapRef.current?.remove(); mapRef.current = null; };
  }, [retry]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const name of LAYER_NAMES) {
      const ids = name === "water" ? ["water", "water-area", "overview-water", "overview-water-area"]
        : name === "facilities" ? ["facilities", "facilities-area"]
        : name === "buildings" ? [name] : [name, `overview-${name}`];
      for (const id of ids) map.setLayoutProperty(id, "visibility", visible[name] ? "visible" : "none");
    }
    map.setLayoutProperty("official-risk", "visibility", visible["official-risk"] ? "visible" : "none");
    map.setLayoutProperty("heritage", "visibility", visible.heritage ? "visible" : "none");
    map.setLayoutProperty("syntheticUtilities", "visibility", visible.syntheticUtilities ? "visible" : "none");
    map.setLayoutProperty("responseZones", "visibility", showFlood ? "visible" : "none");
    if (geography?.manifest.terrain?.tiles?.length) map.setTerrain(visible.terrain ? { source: "leeds-terrain", exaggeration: 1 } : null);
  }, [ready, visible, showFlood, geography]);

  const geographicContext = useMemo(() => overlays ?? buildGeographicContext(state), [state, overlays]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const name of ["responseZones", "affectedRoads", "affectedFacilities", "syntheticUtilities"] as const) (map.getSource(name) as GeoJSONSource | undefined)?.setData(geographicContext[name] as Collection);
  }, [ready, geographicContext]);

  const mobilityOverlay = useMemo(() => mobilityFeatures(state, mobilityMode), [state.mobility, mobilityMode]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource("mobility-demand") as GeoJSONSource | undefined)?.setData(mobilityOverlay);
  }, [ready, mobilityOverlay]);

  useEffect(() => {
    const scenarioId = state.mobility?.scenarioId;
    const map = mapRef.current;
    if (!map || !ready || !scenarioId) return;
    const hotspot = MOBILITY_HOTSPOTS[scenarioId];
    if (!hotspot) return;
    const points = hotspot.route ?? hotspot.points;
    if (points.length === 1) map.easeTo({ center: points[0], zoom: 15, duration: reducedMotion() ? 0 : 450 });
    else {
      const west = Math.min(...points.map(([longitude]) => longitude));
      const east = Math.max(...points.map(([longitude]) => longitude));
      const south = Math.min(...points.map(([, latitude]) => latitude));
      const north = Math.max(...points.map(([, latitude]) => latitude));
      map.fitBounds([[west, south], [east, north]], { padding: 88, maxZoom: 15, duration: reducedMotion() ? 0 : 450 });
    }
  }, [ready, state.mobility?.scenarioId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || agentAssignmentGroups.length === 0) return;
    let cancelled = false;
    const markers: Array<{ remove: () => void }> = [];
    void import("maplibre-gl").then(({ Marker }) => {
      if (cancelled || mapRef.current !== map) return;
      for (const group of agentAssignmentGroups) {
        const element = document.createElement("button");
        element.type = "button";
        element.className = "leeds-agent-dot leeds-agent-dot--" + group.status;
        element.textContent = group.markerLabel;
        element.setAttribute("aria-label", group.accessibleLabel);
        element.title = group.accessibleLabel;
        element.addEventListener("click", (event) => {
          event.stopPropagation();
          setSelectedAgentGroupId(group.id);
          onSelectRef.current(group.assignments[0].targetId);
        });
        markers.push(new Marker({ element, anchor: "center" }).setLngLat(group.coordinates).addTo(map));
      }
    });
    return () => {
      cancelled = true;
      for (const marker of markers) marker.remove();
    };
  }, [ready, agentAssignmentGroups]);

  useEffect(() => {
    if (!ready || !visible["official-risk"]) return;
    const abort = new AbortController();
    setRiskLoading(true); setRiskError(null);
    void fetch("/geospatial/flood-risk.geojson", { signal: abort.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Official EA planning zones could not load.");
      const data = await response.json() as Collection;
      if (data.type !== "FeatureCollection") throw new Error("EA planning dataset format is invalid.");
      if (!abort.signal.aborted) (mapRef.current?.getSource("official-risk") as GeoJSONSource | undefined)?.setData(data);
    }).catch((reason) => { if (!abort.signal.aborted) setRiskError(reason instanceof Error ? reason.message : "Official planning risk unavailable."); })
      .finally(() => { if (!abort.signal.aborted) setRiskLoading(false); });
    return () => { abort.abort(); setRiskLoading(false); };
  }, [ready, visible["official-risk"]]);

  useEffect(() => {
    if (!ready || !visible.heritage) return;
    const abort = new AbortController();
    void fetch("/geospatial/heritage.geojson", { signal: abort.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Historic England listing points could not load.");
      const data = await response.json() as Collection;
      if (data.type !== "FeatureCollection") throw new Error("Historic England dataset format is invalid.");
      (mapRef.current?.getSource("heritage") as GeoJSONSource | undefined)?.setData(data);
      setHeritageError(null);
    }).catch((reason) => { if (!abort.signal.aborted) setHeritageError(reason instanceof Error ? reason.message : "Heritage layer unavailable."); });
    return () => abort.abort();
  }, [ready, visible.heritage]);

  const features = useMemo(() => {
    const text = query.trim().toLocaleLowerCase("en-GB");
    return (geography?.layers[featureKind].features ?? []).filter((feature) => !text || `${featureName(feature)} ${sourceId(feature)}`.toLocaleLowerCase("en-GB").includes(text));
  }, [geography, featureKind, query]);

  const selectFeature = (feature: Feature) => {
    setSelected(feature);
    const map = mapRef.current;
    if (map && ready) {
      if (selectionRef.current) map.setFeatureState(selectionRef.current, { selected: false });
      const id = geography?.vectorTiles ? sourceId(feature) : feature.id ?? geography?.layers[featureKind].features.indexOf(feature);
      if (id !== undefined) {
        selectionRef.current = { source: featureKind, id, ...(geography?.vectorTiles ? { sourceLayer: featureKind } : {}) };
        map.setFeatureState(selectionRef.current, { selected: true });
      }
    }
    const location = centre(feature);
    if (location) mapRef.current?.easeTo({ center: location, zoom: Math.max(mapRef.current.getZoom(), 16.5), duration: reducedMotion() ? 0 : 450 });
  };
  const changeCamera = (changes: { bearing?: number; pitch?: number }) => mapRef.current?.easeTo({ ...changes, duration: reducedMotion() ? 0 : 350 });
  const fit = (bounds: [number, number, number, number], pitch: number) => mapRef.current?.fitBounds(bounds, { padding: 48, pitch, duration: reducedMotion() ? 0 : 550 });

  return <div className="leeds-geography" data-map-ready={ready} data-map-error={rendererDiagnostic ?? undefined}>
    <div className="leeds-map-stage" role="region" aria-label="Interactive 3D map of Leeds" aria-describedby="leeds-map-summary">
      <div ref={container} className="leeds-map-canvas" />
      <div className="leeds-map-label"><strong>Leeds, United Kingdom</strong><span>{geography?.vectorTiles ? "Real geography / borough vector coverage" : "Real geography / centre detail coverage"}</span></div>
      {state.mobility?.scenarioId && <div className="leeds-mobility-tools" role="group" aria-label="Synthetic mobility map layer"><span>Coarse scenario pressure estimate</span><div><button type="button" aria-pressed={mobilityMode === "pedestrians"} onClick={() => setMobilityMode("pedestrians")}>Pedestrians</button><button type="button" aria-pressed={mobilityMode === "vehicles"} onClick={() => setMobilityMode("vehicles")}>Vehicles</button></div><small>Circle size and opacity show about {Math.round(mobilityPressure(state, mobilityMode) ?? 0)}% {mobilityMode === "vehicles" ? "vehicle" : "pedestrian"} congestion across the scenario’s associated synthetic corridors. They do not show local measured density. {MOBILITY_HOTSPOTS[state.mobility.scenarioId]?.note}; locations are approximate or assumed.</small></div>}
      {!ready && !error && <div className="leeds-map-message" role="status">Loading Leeds geography and 3D renderer…</div>}
      {error && <div className="leeds-map-message" role="alert"><strong>Map unavailable</strong><p>{error}</p>{rendererDiagnostic && <p className="leeds-map-diagnostic">{rendererDiagnostic}</p>}<button className="button" onClick={() => setRetry((value) => value + 1)}>Retry Leeds map</button></div>}
      {ready && <div className="leeds-camera-tools" aria-label="Map camera controls">
        <button className="button" onClick={() => fit(geography?.manifest.detail_bounds ?? DETAIL_BOUNDS, 55)}>Centre detail</button>
        <button className="button" onClick={() => fit(geography?.manifest.bounds ?? BOROUGH_BOUNDS, 0)}>Leeds boundary</button>
        <button className="button" aria-label="Rotate map left" onClick={() => changeCamera({ bearing: camera.bearing - 30 })}>Rotate −30°</button>
        <button className="button" aria-label="Rotate map right" onClick={() => changeCamera({ bearing: camera.bearing + 30 })}>Rotate +30°</button>
        <button className="button" onClick={() => changeCamera({ pitch: camera.pitch > 10 ? 0 : 55 })}>{camera.pitch > 10 ? "Top-down view" : "Tilt to 3D"}</button>
      </div>}
      <div className="leeds-agent-map-key" role="status" aria-live="polite">
        <strong>Simulated response assignments</strong>
        <span>{agentAssignments.length > 0
          ? agentAssignments.length + " assigned agent" + (agentAssignments.length === 1 ? "" : "s") + " · " + agentAssignmentGroups.length + " target dot" + (agentAssignmentGroups.length === 1 ? "" : "s")
          : "No current map assignments. Dots appear when a proposal has a map-linked target."}</span>
        <span>Dots mark task targets, not agent positions.</span>
        <span>ER emergency · TR transport · EN energy · HC healthcare · WA water</span>
        <span>Badge: … proposed · ✓ applied · ! rejected</span>
      </div>
      {selectedAgentGroup && <aside className="leeds-agent-map-detail" aria-label="Selected response agent assignment" aria-live="polite">
        <div className="leeds-agent-map-detail-heading">
          <strong>{selectedAgentGroup.assignments.length === 1 ? "Response assignment" : selectedAgentGroup.assignments.length + " agents share this target"}</strong>
          <button type="button" className="leeds-agent-map-close" onClick={() => setSelectedAgentGroupId(null)}>Close</button>
        </div>
        <p className="leeds-agent-map-caveat">The dot marks a simulated task target, not an agent’s physical location.</p>
        <ul>{selectedAgentGroup.assignments.map((assignment) => <li key={assignment.id}>
          <strong>{assignment.agentName}</strong>
          <span>{assignment.actionLabel} · {assignment.status}</span>
          <span>{assignment.targetName} · {assignment.targetProvenance}</span>
          <span>{assignment.reason}</span>
        </li>)}</ul>
      </aside>}
      <output className="leeds-camera-readout mono" aria-label="Map camera position">Zoom {camera.zoom.toFixed(1)} / Bearing {Math.round(camera.bearing)}° / Tilt {Math.round(camera.pitch)}° / Ground {visible.terrain ? numberText(terrainElevation, "m") : "off"}</output>
    </div>
    <p id="leeds-map-summary" className="leeds-map-summary">{geography?.vectorTiles ? "Full Leeds metropolitan district boundary and borough-wide source vector tiles. The search catalog is a bounded borough sample; LiDAR building-height enrichment is limited to the centre study area (−1.58 to −1.50 longitude, 53.775 to 53.825 latitude)." : "Full Leeds metropolitan district boundary; buildings and infrastructure detail covers the city-centre study area only (−1.58 to −1.50 longitude, 53.775 to 53.825 latitude)."} The borough overview uses generalized source roads, railways, water and parks below zoom 10; detailed tiles appear from zoom 10 and buildings from zoom 12. Simple footprint extrusions, not photorealistic buildings. Simulation incidents and response zones are synthetic exercises on real geography. No verified utility-network model is claimed.</p>
    <div className="leeds-attribution" aria-label="Geographic data attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · <a href="https://www.ons.gov.uk/methodology/geography/licences" target="_blank" rel="noreferrer">Source: Office for National Statistics — OGL v3</a> · <a href="https://environment.data.gov.uk/DefraDataDownload/?Mode=survey" target="_blank" rel="noreferrer">Environment Agency LiDAR / flood planning data, OGL</a>{visible.heritage && <> · <a href="https://historicengland.org.uk/listing/the-list/data-downloads/" target="_blank" rel="noreferrer">Historic England listing points, OGL</a><span> · © Historic England 2026. Contains Ordnance Survey data © Crown copyright and database right 2026.</span></>}</div>
    <details className="leeds-source-credits"><summary>Dataset attribution and coverage</summary><ul>{geography?.manifest.attributions?.map((credit) => <li key={credit}>{credit}</li>)}</ul><p>OSM: ODbL. ONS boundary and Environment Agency: Open Government Licence v3.0. Source datasets retain their own licences. Local terrain is downsampled from the EA 2022 LiDAR composite, not a new survey.</p></details>
    <details className="leeds-map-options">
      <summary>Map layers and geographic features</summary>
      <fieldset className="leeds-layer-controls"><legend>Visible geographic layers</legend>{LAYER_NAMES.map((name) => <label key={name}><input type="checkbox" checked={visible[name]} onChange={(event) => setVisible((value) => ({ ...value, [name]: event.target.checked }))} />{layerLabels[name]}</label>)}<label><input type="checkbox" checked={visible.terrain} disabled={!geography?.manifest.terrain?.tiles?.length} onChange={(event) => setVisible((value) => ({ ...value, terrain: event.target.checked }))} />LiDAR terrain</label><label><input type="checkbox" checked={visible.syntheticUtilities} onChange={(event) => setVisible((value) => ({ ...value, syntheticUtilities: event.target.checked }))} />Synthetic utility nodes (not surveyed)</label><label><input type="checkbox" checked={visible["official-risk"]} disabled={!ready} onChange={(event) => setVisible((value) => ({ ...value, "official-risk": event.target.checked }))} />Official EA flood planning zones</label><label><input type="checkbox" checked={visible.heritage} onChange={(event) => setVisible((value) => ({ ...value, heritage: event.target.checked }))} />Historic England listing points</label></fieldset>
      <p className="leeds-data-note">{terrainError ? "Terrain tiles failed to load; elevations are not verified in this view." : geography?.manifest.terrain?.tiles?.length ? "Terrain uses the local LiDAR DTM tile set at true 1× elevation." : "No terrain tile set is available. Flat rendering does not demonstrate terrain."} Flood overlays show hypothetical 350m river/canal scenario exposure, not an official flood-risk forecast. Official EA planning zones are a separate static layer, not a live warning.{riskLoading && " Loading official EA planning zones…"}{riskError && ` ${riskError}`}{heritageError && ` ${heritageError}`} Heritage markers are listing points, not building footprints.</p>
      <div className="leeds-feature-search"><label htmlFor="geographic-feature-kind">Feature type<select id="geographic-feature-kind" name="geographic-feature-kind" value={featureKind} onChange={(event) => { setFeatureKind(event.target.value as "buildings" | "facilities"); setQuery(""); }}><option value="buildings">Buildings</option><option value="facilities">Mapped facilities</option></select></label><label htmlFor="geographic-feature-search">Find by name or source ID<input id="geographic-feature-search" name="geographic-feature-search" autoComplete="off" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Building name or OSM ID…" /></label></div>
      <p className="leeds-data-note">{geography ? `${features.length.toLocaleString("en-GB")} matching ${featureKind} in the ${geography.vectorTiles ? "bounded borough catalog" : "loaded dataset"}; showing up to 20. Refine your search or select other features directly on the map.` : "Geographic list is unavailable until the local datasets load."}{!visible[featureKind] ? " This map layer is hidden; the list remains available." : ""}</p>
      <ul className="leeds-feature-list" aria-label="Geographic feature alternative">{features.slice(0, 20).map((feature, index) => <li key={`${sourceId(feature)}-${index}`}><button className="asset-name-button" onClick={() => selectFeature(feature)}>{featureName(feature)}<span className="mono">{sourceId(feature)}</span></button></li>)}</ul>
      {geography && features.length === 0 && <p>No matching features. Try a different name or source ID.</p>}
    </details>
    {selected && <section className="leeds-feature-detail" aria-label="Selected geographic feature"><div className="leeds-feature-heading"><h3>{featureName(selected)}</h3><button className="button" onClick={() => setSelected(null)}>Close feature details</button></div><dl><div><dt>Source identifier</dt><dd>{sourceId(selected)}</dd></div><div><dt>Source</dt><dd>{String(property(selected, "source") || "OpenStreetMap")}</dd></div><div><dt>Feature type</dt><dd>{String(property(selected, "kind") || selected.geometry.type)}</dd></div>{property(selected, "height_m") !== undefined && <><div><dt>Building height</dt><dd>{numberText(property(selected, "height_m"), "m")} <span className="height-badge">{property(selected, "height_is_estimated") ? "Estimated" : "OSM tagged height — not independently surveyed"}</span></dd></div><div><dt>Height source</dt><dd>{heightSources[String(property(selected, "height_source"))] ?? String(property(selected, "height_source") || "Not supplied")}</dd></div><div><dt>Building levels</dt><dd>{String(property(selected, "levels") ?? "Not supplied")}</dd></div><div><dt>Ground elevation</dt><dd>{numberText(property(selected, "ground_elevation_m"), "m")} / {String(property(selected, "ground_elevation_source") || "source not supplied")}</dd></div><div><dt>Surface elevation</dt><dd>{numberText(property(selected, "surface_elevation_m"), "m")}</dd></div></>}{property(selected, "simulation_id") && <div><dt>Operational overlay</dt><dd>Synthetic simulation state; verified geometry does not establish real-world service condition.</dd></div>}</dl></section>}
    <span className="sr-only" role="status" aria-live="polite">{ready ? `Leeds map ready. ${geography?.layers.buildings.features.length ?? 0} ${geography?.vectorTiles ? "catalog building records; borough-wide vectors available" : "real building footprints loaded"}. Simulation tick ${state.tick}.` : ""}</span>
  </div>;
}
