"""Validate actual generated Leeds artefacts without network requests."""
import json
from pathlib import Path
import numpy as np
from PIL import Image
from shapely.geometry import shape, box
from shapely.prepared import prep
from shapely import normalize

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public/geospatial"


def main():
    manifest = json.loads((PUBLIC / "manifest.json").read_text(encoding="utf-8"))
    boundary = json.loads((PUBLIC / "leeds-boundary.geojson").read_text(encoding="utf-8"))
    assert boundary["features"][0]["properties"]["code"] == "E08000035"
    polygon = shape(boundary["features"][0]["geometry"])
    assert polygon.is_valid and polygon.area > 0.05
    detail = box(*manifest["detail_bounds"])
    prepared_borough = prep(polygon.buffer(1e-9))
    prepared_detail = prep(detail.buffer(1e-9))
    counts = {}
    for layer in ("buildings", "roads", "railways", "water", "parks", "facilities", "flood-risk"):
        payload = json.loads((PUBLIC / f"{layer}.geojson").read_text(encoding="utf-8"))
        assert payload["type"] == "FeatureCollection" and payload["features"], layer
        ids = set()
        geometries = set()
        for feature in payload["features"]:
            assert feature["id"] not in ids, (layer, feature["id"])
            ids.add(feature["id"])
            geometry = shape(feature["geometry"])
            geometry_key = normalize(geometry).wkb
            assert geometry_key not in geometries, (layer, "duplicate normalized geometry", feature["id"])
            geometries.add(geometry_key)
            assert geometry.is_valid and not geometry.is_empty, (layer, feature["id"])
            assert prepared_borough.covers(geometry), (layer, "outside borough", feature["id"])
            if layer != "flood-risk":
                assert prepared_detail.covers(geometry), (layer, "outside detail AOI", feature["id"])
                assert feature["properties"]["source_id"].startswith("osm/")
            if layer == "buildings":
                properties = feature["properties"]
                assert 0 < properties["height_m"] <= 500
                assert properties["height_is_estimated"] == (properties["height_source"] != "osm_height")
                if properties["ground_elevation_m"] is not None:
                    assert properties["ground_elevation_source"] == "ea_lidar_dtm_2022"
        counts[layer] = len(ids)
    # Actual terrain must contain encoded, non-flat elevation, not a placeholder.
    paths = list((PUBLIC / "terrain").rglob("*.png"))
    assert paths and len(paths) == manifest["terrain"]["tile_count"]
    minimum, maximum = float("inf"), float("-inf")
    for path in paths:
        rgb = np.asarray(Image.open(path)).astype("uint32")
        assert rgb.shape == (256, 256, 3)
        metres = -10000 + (rgb[:, :, 0] * 65536 + rgb[:, :, 1] * 256 + rgb[:, :, 2]) * 0.1
        assert np.isfinite(metres).all() and metres.min() > -100 and metres.max() < 1000
        minimum, maximum = min(minimum, float(metres.min())), max(maximum, float(metres.max()))
    assert maximum - minimum > 100
    print(json.dumps({"status": "passed", "feature_counts": counts, "terrain_tiles": len(paths), "terrain_range_m": [round(minimum, 1), round(maximum, 1)], "boundary": "E08000035"}, indent=2))


if __name__ == "__main__":
    main()
