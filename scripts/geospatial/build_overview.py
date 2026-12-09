"""Generalised, real borough context below native vector-tile zoom10. No network."""
from pathlib import Path
import hashlib
import json
from pyproj import Transformer
from shapely.geometry import shape, mapping
from shapely import normalize
from shapely.prepared import prep
from shapely.ops import transform

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'data/geospatial/processed'
PUBLIC = ROOT / 'public/geospatial'
PROJECT = Transformer.from_crs(4326, 27700, always_xy=True).transform
UNPROJECT = Transformer.from_crs(27700, 4326, always_xy=True).transform
MAJOR = {'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link'}


def main():
    features, hashes, counts, seen = [], {}, {}, {}
    boundary = shape(json.loads((PUBLIC / 'leeds-boundary.geojson').read_text(encoding='utf-8'))['features'][0]['geometry'])
    prepared_boundary = prep(boundary)
    for layer in ['roads', 'water', 'parks', 'railways']:
        file = SOURCE / f'{layer}.geojson'
        content = file.read_bytes()
        hashes[layer] = hashlib.sha256(content).hexdigest()
        count = 0
        for feature in json.loads(content)['features']:
            properties = feature['properties']
            if layer == 'roads' and properties.get('highway') not in MAJOR:
                continue
            geometry = transform(PROJECT, shape(feature['geometry']))
            if layer == 'parks' and geometry.area < 20_000:
                continue
            geometry = transform(UNPROJECT, geometry.simplify(25, preserve_topology=True))
            if not prepared_boundary.covers(geometry):
                geometry = geometry.intersection(boundary)
            if geometry.is_empty or not geometry.is_valid:
                continue
            source_id = properties['source_id']
            key = (layer, normalize(geometry).wkb)
            if key in seen:
                seen[key]['properties'].setdefault('duplicate_source_ids', []).append(source_id)
                continue
            features.append({'type': 'Feature', 'id': f'{layer}:{source_id}', 'geometry': mapping(geometry), 'properties': {
                'source_id': source_id, 'source': 'OpenStreetMap', 'source_layer': layer,
                'name': properties.get('name', ''), 'kind': properties.get('kind', ''),
                'is_generalized': True, 'simplification_tolerance_m': 25,
            }})
            seen[key] = features[-1]
            count += 1
        counts[layer] = count
    features.sort(key=lambda feature: feature['id'])
    file = PUBLIC / 'overview.geojson'
    file.write_text(json.dumps({'type': 'FeatureCollection', 'features': features}, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    provenance = {'coverage': 'Official Leeds borough source clip', 'purpose': 'Generalised geographic context below zoom10; not detailed routing geometry',
                  'source': 'OpenStreetMap via dated Geofabrik extract', 'licence': 'ODbL-1.0', 'attribution': '© OpenStreetMap contributors',
                  'source_sha256': hashes, 'recipe_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                  'features': counts, 'output_sha256': hashlib.sha256(file.read_bytes()).hexdigest(), 'bytes': file.stat().st_size,
                  'processing': 'Major classified roads, water, rail and parks over2ha; source-clipped input;25m projected topology-preserving simplification; EPSG4326 output',
                  'limitations': 'Overview generalisation deliberately omits residential streets and small green areas; detailed zoom uses full acquired MVT'}
    (PUBLIC / 'overview-provenance.json').write_text(json.dumps(provenance, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({'features': counts, 'bytes': provenance['bytes']}))


if __name__ == '__main__':
    main()
