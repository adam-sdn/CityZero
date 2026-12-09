"""Acquire bounded Historic England listing points; preserve the source licence.

Run after ingest.py with .venv-geospatial/Scripts/python.exe. Raw responses remain
ignored; public output is clipped to the actual ONS Leeds polygon, not its envelope.
"""
from pathlib import Path
from datetime import datetime, timezone
import hashlib
import json
import urllib.parse
import requests
from shapely.geometry import shape, mapping
from shapely import make_valid
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
API = "https://services-eu1.arcgis.com/ZOdPfBS3aqqDYPUQ/arcgis/rest/services/National_Heritage_List_for_England_NHLE_v02_VIEW/FeatureServer/0"
ATTRIBUTION = "© Historic England 2026. Contains Ordnance Survey data © Crown copyright and database right 2026."


def main():
    raw = ROOT / "data/geospatial/raw/heritage"
    public = ROOT / "public/geospatial"
    raw.mkdir(parents=True, exist_ok=True)
    boundary = json.loads((public / "leeds-boundary.geojson").read_text(encoding="utf-8"))
    polygon = unary_union([make_valid(shape(f["geometry"])) for f in boundary["features"]])
    bounds = polygon.bounds
    envelope = dict(zip(["xmin", "ymin", "xmax", "ymax"], bounds))
    envelope["spatialReference"] = {"wkid": 4326}
    base = {
        "where": "1=1", "geometry": json.dumps(envelope),
        "geometryType": "esriGeometryEnvelope", "spatialRel": "esriSpatialRelIntersects",
        "inSR": 4326, "outSR": 4326,
        "outFields": "ListEntry,Name,Grade,ListDate,AmendDate,hyperlink,NGR",
        "orderByFields": "ListEntry ASC", "resultRecordCount": 1000, "f": "geojson",
    }
    session = requests.Session()
    session.headers["User-Agent"] = "CITYZERO-public-data-research/1.0"
    features, urls, seen, hashes = [], [], set(), []
    dropped = 0
    for page in range(20):
        params = {**base, "resultOffset": page * 1000}
        response = session.get(f"{API}/query", params=params, timeout=60)
        response.raise_for_status()
        data = response.json()
        if "error" in data:
            raise RuntimeError(data["error"])
        batch = data.get("features")
        if not isinstance(batch, list):
            raise RuntimeError("No GeoJSON features in source response")
        (raw / f"page-{page}.geojson").write_bytes(response.content)
        hashes.append(hashlib.sha256(response.content).hexdigest())
        urls.append(response.url)
        for feature in batch:
            properties = feature.get("properties") or {}
            entry = str(properties.get("ListEntry", ""))
            if not entry or entry == "None":
                dropped += 1
                continue
            if entry in seen:
                dropped += 1
                continue
            seen.add(entry)
            if not feature.get("geometry"):
                dropped += 1
                continue
            geometry = make_valid(shape(feature["geometry"]))
            if not geometry.intersects(polygon):
                dropped += 1
                continue
            geometry = geometry.intersection(polygon)
            if geometry.is_empty or not geometry.is_valid:
                dropped += 1
                continue
            feature.update(id=f"he/{entry}", geometry=mapping(geometry))
            feature["properties"] = {
                **properties, "source": "Historic England", "source_id": f"he/{entry}",
                "name": properties.get("Name") or f"Listed entry {entry}",
                "kind": "listed_building", "source_layer": "NHLE listing points",
                "verified_geography": True,
                "limitation": "Listing position, not a footprint or legal curtilage boundary",
            }
            features.append(feature)
        if len(batch) < 1000 and not data.get("exceededTransferLimit"):
            break
    else:
        raise RuntimeError("Pagination bound reached; refusing to publish incomplete data")
    features.sort(key=lambda f: f["id"])
    if not features:
        raise RuntimeError("No verified Leeds heritage points; refusing empty success")
    output = {"type": "FeatureCollection", "features": features}
    file = public / "heritage.geojson"
    file.write_text(json.dumps(output, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    metadata = {
        "dataset": "Historic England NHLE listed building points", "source": API,
        "documentation": "https://historicengland.org.uk/listing/the-list/data-downloads/",
        "terms": "https://historicengland.org.uk/terms/website-terms-conditions/open-data-hub/",
        "direct_urls": urls, "licence": "Open Government Licence v3.0",
        "attribution": ATTRIBUTION, "download_date": datetime.now(timezone.utc).isoformat(),
        "coverage": "Official ONS Leeds E08000035 polygon", "bounds": list(bounds),
        "original_format": "ArcGIS GeoJSON query, outSR EPSG:4326",
        "processing": "Bounded paginated envelope request; exact ONS polygon intersection; valid geometries; deduplicate stable ListEntry IDs; preserve source fields",
        "features": len(features), "dropped_or_outside": dropped,
        "raw_sha256": hashes, "output_sha256": hashlib.sha256(file.read_bytes()).hexdigest(),
        "limitations": ["Point denotes a listing location, not building footprint/height/curtilage", "Not all buildings are listed", "Dataset as-is; source updates regularly, web publication observed 2026-12-02"],
    }
    (public / "heritage-provenance.json").write_text(json.dumps(metadata, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"features": len(features), "dropped_or_outside": dropped, "sha256": metadata["output_sha256"]}))


if __name__ == "__main__":
    main()
