"""Bounded, repeatable Leeds ingestion. Run with .venv-geospatial/Scripts/python.

No proprietary keys, no national extracts, no source geometry fabricated here.
Raw downloads and full borough intermediate GeoJSON stay outside version control.
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import re
from urllib.parse import urlparse, parse_qs

import numpy as np
import osmium
from PIL import Image
from pyproj import Transformer
import rasterio
from rasterio.fill import fillnodata
from rasterio.transform import from_bounds
from rasterio.warp import reproject, Resampling
import requests
from shapely import make_valid, normalize
from shapely.geometry import box, shape, mapping, Point
from shapely.ops import transform
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data/geospatial/raw"
PROCESSED = ROOT / "data/geospatial/processed"
PUBLIC = ROOT / "public/geospatial"
DETAIL_BOUNDS = [-1.58, 53.775, -1.50, 53.825]
ONS = "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_DEC_2025_Boundaries_UK_BFE/FeatureServer/0/query"
EA_BASE = "https://environment.data.gov.uk/spatialdata/"
FLOOD_BASE = "https://environment.data.gov.uk/geoservices/datasets/04532375-a198-476e-985e-0579a0a11b47/ogc/features/v1/collections/Flood_Zones_2_3_Rivers_and_Sea/items"
EA_PRODUCTS = {
    "dtm": ("lidar-composite-digital-terrain-model-dtm-1m", "13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m"),
    "dsm": ("lidar-composite-digital-surface-model-last-return-dsm-1m", "9ba4d5ac-d596-445a-9056-dae3ddec0178__Lidar_Composite_Elevation_LZ_DSM_1m"),
}
LAYERS = ["buildings", "roads", "railways", "water", "parks", "facilities"]
TO_BNG = Transformer.from_crs(4326, 27700, always_xy=True)
LOG: list[dict] = []


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")


def fetch(url: str, path: Path, params=None, maximum_bytes=65_000_000) -> Path:
    """Cache first; bounded streaming and HTTPS-only origin/redirect chain."""
    if path.exists():
        source_url = requests.Request("GET", url, params=params).prepare().url
        LOG.append({"operation": "cache", "url": source_url, "path": str(path.relative_to(ROOT)), "sha256": sha256(path)})
        return path
    if urlparse(url).scheme != "https":
        raise ValueError("Only HTTPS data origins are permitted")
    path.parent.mkdir(parents=True, exist_ok=True)
    response = requests.get(url, params=params, timeout=(15, 120), stream=True, allow_redirects=False)
    # Reject unreviewed redirects rather than silently downgrading transport.
    response.raise_for_status()
    if 300 <= response.status_code < 400:
        raise ValueError(f"Review redirect before download: {response.headers.get('Location')}")
    if int(response.headers.get("Content-Length", 0)) > maximum_bytes:
        raise ValueError("Download exceeds the configured bound")
    temporary = path.with_suffix(path.suffix + ".part")
    size = 0
    try:
        with temporary.open("wb") as output:
            for chunk in response.iter_content(1024 * 128):
                size += len(chunk)
                if size > maximum_bytes:
                    raise ValueError("Streaming download exceeded configured bound")
                output.write(chunk)
        temporary.replace(path)
    except Exception:
        if temporary.exists():
            temporary.unlink()
        raise
    LOG.append({"operation": "download", "url": response.url, "path": str(path.relative_to(ROOT)), "bytes": size, "sha256": sha256(path)})
    return path


def collection(features: list[dict], **metadata) -> dict:
    return {"type": "FeatureCollection", **metadata, "features": features}


def boundary() -> object:
    path = fetch(ONS, RAW / "leeds-boundary.geojson", {
        "where": "LAD25CD='E08000035'", "outFields": "LAD25CD,LAD25NM", "outSR": 4326, "f": "geojson",
    })
    data = json.loads(path.read_text(encoding="utf-8"))
    assert len(data["features"]) == 1
    feature = data["features"][0]
    assert feature["properties"]["LAD25CD"] == "E08000035"
    polygon = make_valid(shape(feature["geometry"]))
    assert polygon.is_valid and not polygon.is_empty and polygon.geom_type in ("Polygon", "MultiPolygon")
    feature = {"type": "Feature", "id": "E08000035", "geometry": mapping(polygon), "properties": {
        "source_id": "E08000035", "source": "Office for National Statistics", "name": "Leeds",
        "code": "E08000035", "boundary_vintage": "December 2025", "generalisation": "BFE full extent",
        "licence": "Open Government Licence v3.0", "source_crs": "EPSG:27700", "output_crs": "EPSG:4326",
        "attribution": "Contains OS data © Crown copyright and database right 2026; contains National Statistics data © Crown copyright and database right 2026",
    }}
    write_json(PUBLIC / "leeds-boundary.geojson", collection([feature], bbox=list(polygon.bounds)))
    return polygon


def download_raster(kind: str, name: str, bounds: tuple, size=1024) -> Path:
    product, coverage = EA_PRODUCTS[kind]
    params = [("service", "WCS"), ("version", "2.0.1"), ("request", "GetCoverage"),
              ("coverageId", coverage), ("subset", f"E({bounds[0]},{bounds[2]})"),
              ("subset", f"N({bounds[1]},{bounds[3]})"), ("scalesize", f"i({size}),j({size})"), ("format", "image/tiff")]
    path = fetch(EA_BASE + product + "/wcs", RAW / name, params)
    with rasterio.open(path) as src:
        assert src.crs.to_epsg() == 27700 and src.width == size and src.height == size
        values = src.read(1, masked=True)
        assert values.count() > 0 and np.isfinite(values.compressed()).all()
        LOG.append({"operation": "validate_raster", "path": str(path.relative_to(ROOT)), "crs": str(src.crs),
                    "width": src.width, "height": src.height, "resolution_m": list(src.res),
                    "elevation_min_m": float(values.min()), "elevation_max_m": float(values.max()),
                    "valid_fraction": round(float(values.count() / values.size), 5)})
    return path


class Elevation:
    def __init__(self, path: Path):
        with rasterio.open(path) as src:
            self.values = src.read(1, masked=True)
            self.transform = src.transform
            self.bounds = src.bounds

    def sample(self, x: float, y: float):
        if not (self.bounds.left <= x < self.bounds.right and self.bounds.bottom < y <= self.bounds.top):
            return None
        col, row = ~self.transform * (x, y)
        row, col = int(row), int(col)
        if not (0 <= row < self.values.shape[0] and 0 <= col < self.values.shape[1]):
            return None
        value = self.values[row, col]
        return None if np.ma.is_masked(value) or not np.isfinite(value) else round(float(value), 2)


def numeric(value, units=False):
    if value is None:
        return None
    text = str(value).strip().lower()
    # Do not turn ambiguous multi-values/ranges into surveyed heights.
    match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*(m|metres|meters|ft|')?", text)
    if not match:
        return None
    result = float(match.group(1))
    if match.group(2) in ("ft", "'"):
        result *= 0.3048
    return result if 0 < result <= (500 if units else 150) else None


class OsmLayers(osmium.SimpleHandler):
    def __init__(self, clip, dtm: Elevation, dsm: Elevation):
        super().__init__()
        self.clip, self.prepared = clip, prep(clip)
        self.dtm, self.dsm = dtm, dsm
        self.factory = osmium.geom.GeoJSONFactory()
        self.layers = {name: [] for name in LAYERS}
        self.seen = {name: {} for name in LAYERS}
        self.stats = Counter()

    def emit(self, layer, geometry, tags, osm_type, osm_id):
        if geometry.is_empty or not self.prepared.intersects(geometry):
            return
        if not geometry.is_valid:
            geometry = make_valid(geometry)
            self.stats["repaired_invalid"] += 1
        clipped = geometry.intersection(self.clip)
        if clipped.is_empty:
            return
        # Preserve only layer-relevant geometry, not intersection artefact points.
        if layer in ("buildings", "parks") and clipped.geom_type not in ("Polygon", "MultiPolygon"):
            self.stats["discarded_geometry_type"] += 1
            return
        if layer in ("roads", "railways") and clipped.geom_type not in ("LineString", "MultiLineString"):
            self.stats["discarded_geometry_type"] += 1
            return
        source_id = f"osm/{osm_type}/{osm_id}"
        key = normalize(clipped).wkb
        if key in self.seen[layer]:
            # Retain all source identities when identical geometry is collapsed.
            self.seen[layer][key]["properties"].setdefault("duplicate_source_ids", []).append(source_id)
            self.stats[f"duplicates_{layer}"] += 1
            return
        properties = {**tags, "source_id": source_id, "osm_id": str(osm_id), "osm_type": osm_type,
                      "source": "OpenStreetMap", "source_layer": layer, "licence": "ODbL-1.0",
                      "name": tags.get("name", ""), "verified_geography": True,
                      "kind": tags.get("highway") or tags.get("railway") or tags.get("waterway") or tags.get("amenity") or tags.get("emergency") or tags.get("building") or tags.get("leisure") or tags.get("landuse") or tags.get("natural") or layer}
        if layer == "buildings":
            point = clipped.representative_point()
            x, y = TO_BNG.transform(point.x, point.y)
            ground, surface = self.dtm.sample(x, y), self.dsm.sample(x, y)
            levels = numeric(tags.get("building:levels"))
            height = numeric(tags.get("height"), units=True)
            height_source = "osm_height" if height is not None else "osm_levels_estimate" if levels is not None else "default_estimate"
            if height is None:
                height = round(levels * 3, 2) if levels is not None else 9
                if levels is None and surface is not None and ground is not None and 2 <= surface - ground <= 200:
                    height, height_source = round(surface - ground, 2), "dsm_dtm_estimate"
            properties.update({"height_m": round(height, 2), "height_source": height_source,
                               "height_is_estimated": height_source != "osm_height", "levels": levels,
                               "ground_elevation_m": ground, "ground_elevation_source": "ea_lidar_dtm_2022" if ground is not None else "unavailable",
                               "surface_elevation_m": surface, "surface_elevation_source": "ea_lidar_dsm_2022" if surface is not None else "unavailable",
                               "height_measurement_status": "OSM crowdsourced tag; survey provenance unknown" if height_source == "osm_height" else "approximation, not a surveyed measurement"})
        if layer == "facilities" and clipped.geom_type != "Point":
            clipped = clipped.representative_point()
            properties["geometry_derivation"] = "representative interior point of source footprint"
        feature = {"type": "Feature", "id": source_id, "geometry": mapping(clipped), "properties": properties}
        self.layers[layer].append(feature)
        self.seen[layer][key] = feature

    def node(self, node):
        tags = dict(node.tags)
        if tags.get("amenity") in ("hospital", "clinic", "fire_station", "police", "ambulance_station") or tags.get("emergency") in ("ambulance_station", "fire_station"):
            if node.location.valid():
                self.emit("facilities", Point(node.location.lon, node.location.lat), tags, "node", node.id)

    def way(self, way):
        tags = dict(way.tags)
        selected = []
        if tags.get("highway"):
            selected.append("roads")
        if tags.get("railway") in ("rail", "light_rail", "tram", "subway", "narrow_gauge"):
            selected.append("railways")
        if tags.get("waterway") in ("river", "stream", "canal", "drain", "ditch"):
            selected.append("water")
        if not selected:
            return
        try:
            geometry = shape(json.loads(self.factory.create_linestring(way)))
            for layer in selected:
                self.emit(layer, geometry, tags, "way", way.id)
        except (RuntimeError, ValueError) as exc:
            self.stats["invalid_way"] += 1

    def area(self, area):
        tags = dict(area.tags)
        selected = []
        if tags.get("building") and tags["building"] != "no":
            selected.append("buildings")
        if tags.get("leisure") in ("park", "garden", "recreation_ground", "nature_reserve", "pitch", "golf_course") or tags.get("landuse") in ("grass", "forest", "recreation_ground", "village_green", "meadow") or tags.get("natural") in ("wood", "grassland"):
            selected.append("parks")
        if tags.get("natural") == "water" or tags.get("waterway") == "riverbank" or tags.get("landuse") == "reservoir":
            selected.append("water")
        if tags.get("amenity") in ("hospital", "clinic", "fire_station", "police", "ambulance_station") or tags.get("emergency") in ("ambulance_station", "fire_station"):
            selected.append("facilities")
        if not selected:
            return
        try:
            geometry = shape(json.loads(self.factory.create_multipolygon(area)))
            for layer in selected:
                self.emit(layer, geometry, tags, "way" if area.from_way() else "relation", area.orig_id())
        except (RuntimeError, ValueError):
            self.stats["invalid_area"] += 1


def deduplicate_features(features: list[dict]) -> tuple[list[dict], int]:
    """Clipping may make distinct source geometries identical at the AOI edge."""
    unique = {}
    duplicates = 0
    for feature in sorted(features, key=lambda item: str(item["id"])):
        key = normalize(shape(feature["geometry"])).wkb
        if key not in unique:
            unique[key] = {**feature, "properties": dict(feature["properties"])}
            continue
        retained = unique[key]["properties"]
        identities = set(retained.get("duplicate_source_ids", []))
        identities.add(feature["properties"]["source_id"])
        identities.update(feature["properties"].get("duplicate_source_ids", []))
        identities.discard(retained["source_id"])
        retained["duplicate_source_ids"] = sorted(identities)
        duplicates += 1
    return list(unique.values()), duplicates


def process_vectors(pbf: Path, polygon, dtm: Elevation, dsm: Elevation) -> dict:
    handler = OsmLayers(polygon, dtm, dsm)
    handler.apply_file(str(pbf), locations=True, idx="flex_mem")
    detail = box(*DETAIL_BOUNDS).intersection(polygon)
    stats = {}
    for name, features in handler.layers.items():
        features.sort(key=lambda feature: feature["properties"]["source_id"])
        write_json(PROCESSED / f"{name}.geojson", collection(features, coverage="Leeds metropolitan district, ONS E08000035"))
        public = []
        for feature in features:
            geometry = shape(feature["geometry"])
            if geometry.intersects(detail):
                clipped = geometry.intersection(detail)
                expected = ("Polygon", "MultiPolygon") if name in ("buildings", "parks") else ("LineString", "MultiLineString") if name in ("roads", "railways") else None
                if not clipped.is_empty and (expected is None or clipped.geom_type in expected):
                    public.append({**feature, "geometry": mapping(clipped)})
        public, duplicates_after_clip = deduplicate_features(public)
        write_json(PUBLIC / f"{name}.geojson", collection(public, bbox=DETAIL_BOUNDS, coverage="City-centre detail AOI; not the full borough"))
        stats[name] = {"count": len(public), "borough_features": len(features), "public_detail_features": len(public),
                       "duplicates_removed_after_detail_clip": duplicates_after_clip,
                       "borough_bytes": (PROCESSED / f"{name}.geojson").stat().st_size,
                       "public_bytes": (PUBLIC / f"{name}.geojson").stat().st_size}
        LOG.append({"operation": "process_osm", "layer": name, **stats[name]})
        print(name, stats[name], flush=True)
    stats["processing"] = dict(handler.stats)
    write_json(PROCESSED / "vector-statistics.json", stats)
    return stats


def existing_vector_stats() -> dict:
    """Recover finished stages after a later network failure without reparsing PBF."""
    path = PROCESSED / "vector-statistics.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))

    def count(path):
        total, tail = 0, b""
        pattern = b'"type":"Feature",'
        with path.open("rb") as stream:
            for block in iter(lambda: stream.read(1024 * 1024), b""):
                data = tail + block
                total += data.count(pattern)
                tail = data[-len(pattern) + 1:]
        return total

    stats = {}
    for layer in LAYERS:
        full, detail = PROCESSED / f"{layer}.geojson", PUBLIC / f"{layer}.geojson"
        if not full.exists() or not detail.exists():
            raise ValueError(f"Cannot skip incomplete vectors: {layer}")
        count_detail = count(detail)
        stats[layer] = {"count": count_detail, "borough_features": count(full), "public_detail_features": count_detail,
                        "borough_bytes": full.stat().st_size, "public_bytes": detail.stat().st_size}
    stats["processing"] = {"recovered_completed_outputs": True, "prior_repair_duplicate_counts": "not retained by interrupted initial run"}
    write_json(path, stats)
    return stats


def flood_risk(polygon) -> dict:
    bounds = polygon.bounds
    features, page = [], 0
    url, params = FLOOD_BASE, {"bbox": ",".join(map(str, bounds)), "limit": 1000, "f": "json"}
    page_signatures, retrieved_ids = set(), set()
    matched = None
    while True:
        # First page acquired before the offset correction remains reusable.
        cache_name = "flood-risk-0.geojson" if page == 0 else f"flood-risk-start-{page * 1000}.geojson"
        path = fetch(url, RAW / cache_name, params, maximum_bytes=30_000_000)
        payload = json.loads(path.read_text(encoding="utf-8"))
        assert payload.get("type") == "FeatureCollection", "Flood API must return GeoJSON"
        current_ids = tuple(str(feature.get("id")) for feature in payload.get("features", []))
        if current_ids in page_signatures:
            raise ValueError("Flood service repeated a page; pagination is incomplete")
        page_signatures.add(current_ids)
        retrieved_ids.update(current_ids)
        matched = payload.get("numberMatched", matched)
        for feature in payload.get("features", []):
            geometry = make_valid(shape(feature["geometry"]))
            if not geometry.intersects(polygon):
                continue
            clipped = geometry.intersection(polygon)
            if clipped.is_empty:
                continue
            properties = feature.get("properties", {})
            source_id = str(feature.get("id", properties.get("OBJECTID", len(features))))
            features.append({"type": "Feature", "id": f"ea-flood/{source_id}", "geometry": mapping(clipped), "properties": {
                **properties, "source_id": source_id, "source": "Environment Agency", "licence": "OGL-UK-3.0",
                "kind": "official_flood_planning_zone", "planning_risk_not_live_extent": True,
                "description": "Present-day river/sea planning flood zones ignore flood defences; not a live flood forecast or property assessment",
            }})
        next_links = [link["href"] for link in payload.get("links", []) if link.get("rel") == "next"]
        if not next_links:
            break
        url, params = next_links[0], None
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.netloc != "environment.data.gov.uk" or not parsed.path.startswith(urlparse(FLOOD_BASE).path):
            raise ValueError("Unexpected flood pagination origin")
        if int(parse_qs(parsed.query).get("startIndex", [0])[0]) <= page * 1000:
            raise ValueError("Flood pagination did not advance startIndex")
        page += 1
        if page > 10:
            raise ValueError("Flood data exceeded bounded pagination")
    seen = {}
    for feature in features:
        seen[feature["id"]] = feature
    features = sorted(seen.values(), key=lambda feature: feature["id"])
    if isinstance(matched, int) and len(retrieved_ids) != matched:
        raise ValueError(f"Incomplete flood download: {len(retrieved_ids)} of {matched} bbox matches")
    write_json(PROCESSED / "flood-risk.geojson", collection(features, coverage="Leeds metropolitan district"))
    # Official risk remains visible at borough scale; no invented flood polygons.
    write_json(PUBLIC / "flood-risk.geojson", collection(features, coverage="Leeds metropolitan district", bbox=list(bounds)))
    return {"borough_features": len(features), "public_features": len(features), "source_bbox_matches": matched,
            "retrieved_unique_features": len(retrieved_ids), "pages": page + 1, "pagination_complete": True}


def tile_bounds(x, y, z):
    half = 20037508.342789244
    width = 2 * half / (2 ** z)
    return (-half + x * width, half - (y + 1) * width, -half + (x + 1) * width, half - y * width)


def tile_xy(lon, lat, z):
    count = 2 ** z
    return (int((lon + 180) / 360 * count), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * count))


def terrain_tiles(raster_path: Path, bounds, minzoom=8, maxzoom=13) -> dict:
    count, extrema = 0, [math.inf, -math.inf]
    with rasterio.open(raster_path) as src:
        source = src.read(1)
        for zoom in range(minzoom, maxzoom + 1):
            west, north = tile_xy(bounds[0], bounds[3], zoom)
            east, south = tile_xy(bounds[2], bounds[1], zoom)
            for x in range(west, east + 1):
                for y in range(north, south + 1):
                    values = np.full((256, 256), -9999.0, dtype="float32")
                    reproject(source, values, src_transform=src.transform, src_crs=src.crs, src_nodata=src.nodata,
                              dst_transform=from_bounds(*tile_bounds(x, y, zoom), 256, 256), dst_crs="EPSG:3857",
                              dst_nodata=-9999, resampling=Resampling.bilinear)
                    valid = np.isfinite(values) & (values != -9999)
                    if not valid.any():
                        continue
                    extrema[0], extrema[1] = min(extrema[0], float(values[valid].min())), max(extrema[1], float(values[valid].max()))
                    if not valid.all():
                        values = fillnodata(values, mask=valid.astype("uint8"), max_search_distance=400)
                        values[values == -9999] = float(values[valid].mean())
                    # Mapbox TerrainRGB formula: metres = -10000 + (R*65536+G*256+B)*0.1.
                    encoded = np.rint((values + 10000) * 10).clip(0, 16777215).astype("uint32")
                    rgb = np.stack([(encoded >> 16) & 255, (encoded >> 8) & 255, encoded & 255], axis=2).astype("uint8")
                    path = PUBLIC / f"terrain/{zoom}/{x}/{y}.png"
                    path.parent.mkdir(parents=True, exist_ok=True)
                    Image.fromarray(rgb).save(path, optimize=True)
                    count += 1
    return {"tiles": ["/geospatial/terrain/{z}/{x}/{y}.png"], "tileSize": 256, "encoding": "mapbox",
            "minzoom": minzoom, "maxzoom": maxzoom, "bounds": list(bounds), "tile_count": count,
            "elevation_min_m": round(extrema[0], 2), "elevation_max_m": round(extrema[1], 2),
            "native_source": "EA 2022 composite DTM, native 1m; resampled for bounded display",
            "vertical_datum": "Ordnance Datum Newlyn; source metres", "attribution": "© Environment Agency copyright and/or database right 2022. All rights reserved. OGL v3.0"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pbf", type=Path, default=RAW / "west-yorkshire-latest.osm.pbf")
    parser.add_argument("--skip-vectors", action="store_true")
    parser.add_argument("--skip-flood", action="store_true")
    parser.add_argument("--skip-terrain", action="store_true")
    args = parser.parse_args()
    for path in (RAW, PROCESSED, PUBLIC):
        path.mkdir(parents=True, exist_ok=True)
    if not args.skip_vectors and args.pbf == RAW / "west-yorkshire-latest.osm.pbf":
        fetch("https://download.geofabrik.de/europe/united-kingdom/england/west-yorkshire/west-yorkshire-261205.osm.pbf", args.pbf)
    polygon = boundary()
    projected = transform(TO_BNG.transform, polygon)
    bounds = projected.bounds
    bounds = (math.floor(bounds[0] / 1000) * 1000, math.floor(bounds[1] / 1000) * 1000,
              math.ceil(bounds[2] / 1000) * 1000, math.ceil(bounds[3] / 1000) * 1000)
    borough_dtm = download_raster("dtm", "leeds-borough-dtm.tif", bounds)
    centre_dtm = download_raster("dtm", "leeds-centre-dtm.tif", (427000, 431000, 433000, 437000))
    centre_dsm = download_raster("dsm", "leeds-centre-dsm.tif", (427000, 431000, 433000, 437000))
    manifest_path = PUBLIC / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    manifest.update({"version": 1, "generated_at": datetime.now(timezone.utc).isoformat(), "bounds": list(polygon.bounds),
                     "attributions": ["© OpenStreetMap contributors (ODbL)", "Contains OS data © Crown copyright and database right 2026; contains National Statistics data © Crown copyright and database right 2026 (OGL)", "© Environment Agency copyright and/or database right 2022 and 2026. All rights reserved. (OGL v3.0)"],
                     "boundary": {"code": "E08000035", "name": "Leeds", "vintage": "December 2025", "bounds": list(polygon.bounds), "file": "/geospatial/leeds-boundary.geojson"},
                     "detail_bounds": DETAIL_BOUNDS, "detail_coverage": "City-centre AOI only. Full borough vector files retained as local processed intermediates.",
                     "output_crs": "EPSG:4326", "source_raster_crs": "EPSG:27700",
                     "sources": {
                         "osm": {"url": "https://download.geofabrik.de/europe/united-kingdom/england/west-yorkshire/west-yorkshire-261205.osm.pbf", "extracted": "2026-12-05", "licence": "ODbL-1.0", "attribution": "© OpenStreetMap contributors", "licence_url": "https://www.openstreetmap.org/copyright", "sha256": sha256(args.pbf) if args.pbf.exists() else None},
                         "ons": {"url": ONS, "licence": "OGL-UK-3.0", "attribution": "Contains OS data © Crown copyright and database right 2026; contains National Statistics data © Crown copyright and database right 2026", "sha256": sha256(RAW / "leeds-boundary.geojson")},
                         "ea_lidar": {"dtm_metadata": "https://www.data.gov.uk/dataset/01b3ee39-da3f-47b6-83da-dc98e73a461f/lidar-composite-digital-terrain-model-dtm-1m", "dsm_metadata": "https://www.data.gov.uk/dataset/cf3f1137-c12b-44a1-a835-e80fe4a60b92/lidar-composite-digital-surface-model-dsm-1m", "licence": "OGL-UK-3.0", "attribution": "© Environment Agency copyright and/or database right 2022. All rights reserved.", "survey_range": "2000-06-06 to 2022-04-02; composite 2022", "dtm_sha256": sha256(borough_dtm), "dsm_sha256": sha256(centre_dsm)},
                         "ea_flood": {"url": FLOOD_BASE, "licence": "OGL-UK-3.0", "attribution": "© Environment Agency copyright and/or database right 2026. All rights reserved.", "purpose": "Planning risk zones, not live incident footprint or individual-property assessment"},
                     }})
    if not args.skip_vectors:
        assert args.pbf.is_file(), f"Download the bounded West Yorkshire PBF first: {args.pbf}"
        manifest["layers"] = process_vectors(args.pbf, polygon, Elevation(centre_dtm), Elevation(centre_dsm))
    else:
        manifest["layers"] = existing_vector_stats()
    write_json(manifest_path, manifest)
    if not args.skip_flood:
        manifest["flood_risk"] = flood_risk(polygon)
    if not args.skip_terrain:
        manifest["terrain"] = terrain_tiles(borough_dtm, polygon.bounds)
    manifest["limitations"] = ["Public detailed vectors cover a bounded city-centre AOI; borough boundary and terrain cover Leeds.",
                              "OSM data is crowdsourced and incomplete; source tags are not proof of survey accuracy.",
                              "Missing building heights use levels×3m, DSM−DTM point estimate or 9m fallback, explicitly labelled.",
                              "DSM includes vegetation and non-building objects; a point difference is an approximation.",
                              "Terrain is actual EA LiDAR composite downsampled for display, not a new survey.",
                              "Utility networks and simulated incidents are synthetic and must stay separate from factual geography."]
    write_json(manifest_path, manifest)
    write_json(PROCESSED / "processing-log.json", {"generated_at": manifest["generated_at"], "operations": LOG})
    write_json(PUBLIC / "processing-summary.json", {"boundary_code": "E08000035", "layers": manifest.get("layers"), "terrain": manifest.get("terrain"), "operations": LOG})
    print("Completed:", manifest_path, flush=True)


if __name__ == "__main__":
    main()
