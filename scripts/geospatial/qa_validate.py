"""Independent, offline QA of acquired Leeds data. Does not mutate datasets."""
import hashlib
import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image
import rasterio
from pyproj import Transformer
from shapely import normalize
from shapely.geometry import Point, box, shape
from shapely.ops import transform
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'public/geospatial'
LAYERS = ('buildings', 'roads', 'railways', 'water', 'parks', 'facilities')

def load(path):
    return json.loads(path.read_text(encoding='utf-8'))

def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()

def main():
    manifest = load(PUBLIC / 'manifest.json')
    boundary_data = load(PUBLIC / 'leeds-boundary.geojson')
    boundary = shape(boundary_data['features'][0]['geometry'])
    assert boundary_data['features'][0]['properties']['code'] == 'E08000035'
    assert manifest['output_crs'] == 'EPSG:4326' and manifest['source_raster_crs'] == 'EPSG:27700'
    assert boundary.is_valid and boundary.geom_type in ('Polygon', 'MultiPolygon')
    projected = Transformer.from_crs(4326, 27700, always_xy=True)
    area = transform(projected.transform, boundary).area / 1_000_000
    assert 500 < area < 600, ('borough area', area)
    assert boundary.covers(Point(-1.5497, 53.8003)), 'Leeds Town Hall outside official boundary'
    assert boundary.covers(Point(-1.693, 53.905)), 'Otley outside official boundary'
    assert not boundary.covers(Point(-1.75, 53.794)), 'Bradford centre incorrectly included'
    bounds = box(*manifest['detail_bounds'])
    borough_clip = prep(boundary.buffer(1e-9))
    detail_clip = prep(bounds.buffer(1e-9))
    public_counts, borough_counts, heights, duplicate_geometries = {}, {}, Counter(), {}
    town_hall = None
    defects = []
    for extent, directory in [('public', PUBLIC), ('borough', ROOT / 'data/geospatial/processed')]:
        for name in LAYERS:
            payload = load(directory / f'{name}.geojson')
            ids, geometries = set(), set()
            duplicates = 0
            for feature in payload['features']:
                source_id = feature['id']
                assert source_id not in ids, (extent, name, 'duplicate ID', source_id)
                ids.add(source_id)
                p = feature['properties']
                assert p['source_id'] == source_id and source_id.startswith('osm/')
                assert p['licence'] == 'ODbL-1.0' and p['source'] == 'OpenStreetMap'
                geometry = shape(feature['geometry'])
                assert geometry.is_valid and not geometry.is_empty, (extent, name, source_id)
                assert borough_clip.covers(geometry), (extent, name, 'out of borough', source_id)
                if extent == 'public':
                    assert detail_clip.covers(geometry), (name, 'outside detail AOI', source_id)
                key = hashlib.sha256(normalize(geometry).wkb).digest()
                if key in geometries: duplicates += 1
                geometries.add(key)
                if name == 'buildings':
                    assert 0 < p['height_m'] <= 500
                    assert p['height_source'] in ('osm_height', 'osm_levels_estimate', 'dsm_dtm_estimate', 'default_estimate')
                    assert p['height_is_estimated'] == (p['height_source'] != 'osm_height')
                    assert ('unknown' in p['height_measurement_status']) if not p['height_is_estimated'] else ('not a surveyed' in p['height_measurement_status'])
                    if p['ground_elevation_m'] is not None: assert p['ground_elevation_source'] == 'ea_lidar_dtm_2022'
                    if p['surface_elevation_m'] is not None: assert p['surface_elevation_source'] == 'ea_lidar_dsm_2022'
                    if extent == 'public': heights[p['height_source']] += 1
                    if source_id == 'osm/way/27779500':
                        assert abs(geometry.centroid.x + 1.54972) < .001 and abs(geometry.centroid.y - 53.80028) < .001
                        assert p['name'] == 'Leeds Town Hall' and p['height_source'] == 'osm_height'
                        town_hall = p
            counts = public_counts if extent == 'public' else borough_counts
            counts[name] = len(ids)
            expected = manifest['layers'][name]['public_detail_features' if extent == 'public' else 'borough_features']
            assert len(ids) == expected, (extent, name, len(ids), expected)
            duplicate_geometries[f'{extent}/{name}'] = duplicates
            if duplicates: defects.append([extent, name, 'identical normalized geometries', duplicates])
            print(json.dumps({'checked': f'{extent}/{name}', 'features': len(ids), 'duplicates': duplicates}), flush=True)
            del payload
    assert town_hall
    tiles = load(PUBLIC / 'vector-tiles.json')
    assert tiles['licence'] == 'ODbL-1.0' and 'openstreetmap.org/copyright' in tiles['licence_url']
    assert tiles['recipe_sha256'] == sha(ROOT / 'scripts/geospatial/build-vector-tiles.mjs')
    source_hashes = {name: tiles['layers'][name]['source_sha256'] for name in LAYERS}
    version = hashlib.sha256(json.dumps({'sourceHashes': source_hashes, 'recipeHash': tiles['recipe_sha256']}, separators=(',', ':')).encode()).hexdigest()[:16]
    assert tiles['data_version'] == version and f'/tiles/{version}/{{layer}}/{{z}}/{{x}}/{{y}}.pbf.gz' in tiles['tiles'][0]
    tile_count = 0
    for name in LAYERS:
        assert tiles['layers'][name]['source_sha256'] == sha(ROOT / 'data/geospatial/processed' / f'{name}.geojson'), ('stale MVT', name)
        paths = list((PUBLIC / 'tiles' / version / name).rglob('*.pbf.gz'))
        assert len(paths) == tiles['layers'][name]['tiles']
        tile_count += len(paths)
    provenance = load(ROOT / 'src/geospatial/index-provenance.json')
    assert provenance['recipeSha256'] == sha(ROOT / 'src/geospatial/generate-index.py')
    index = load(ROOT / 'src/geospatial/leeds-index.json')
    expected_index = hashlib.sha256(json.dumps({'inputHashes': provenance['inputSha256'], 'recipeSha256': provenance['recipeSha256']}, sort_keys=True).encode()).hexdigest()
    assert index['dataVersion'] == expected_index
    for name, expected in provenance['inputSha256'].items():
        assert sha(PUBLIC / f'{name}.geojson') == expected, ('stale spatial index', name)
    processing = load(PUBLIC / 'processing-summary.json')
    for operation in processing['operations']:
        if 'path' in operation and 'sha256' in operation:
            assert sha(ROOT / operation['path']) == operation['sha256'], ('source hash', operation['path'])
    assert sha(ROOT / 'data/geospatial/raw/west-yorkshire-latest.osm.pbf') == manifest['sources']['osm']['sha256']
    for name in ('flood-risk', 'heritage'):
        payload = load(PUBLIC / f'{name}.geojson')
        ids = [feature['id'] for feature in payload['features']]
        assert len(ids) == len(set(ids))
        assert all(borough_clip.covers(shape(feature['geometry'])) and shape(feature['geometry']).is_valid for feature in payload['features'])
        if name == 'flood-risk':
            assert len(ids) == 2409 and manifest['flood_risk']['pagination_complete']
            assert {feature['properties']['flood_zone'] for feature in payload['features']} <= {'FZ2', 'FZ3'}
        else:
            source = load(PUBLIC / 'heritage-provenance.json')
            assert len(ids) == source['features'] == 2369
            assert sha(PUBLIC / 'heritage.geojson') == source['output_sha256']
            assert 'Government Licence' in source['licence']
            pages = sorted((ROOT / 'data/geospatial/raw/heritage').glob('page-*.geojson'))
            assert len(pages) == len(source['raw_sha256'])
            for page, expected in zip(pages, source['raw_sha256']):
                assert sha(page) == expected, ('heritage raw hash', page.name)
    paths = list((PUBLIC / 'terrain').rglob('*.png'))
    assert len(paths) == manifest['terrain']['tile_count'] == 179
    low, high = math.inf, -math.inf
    for path in paths:
        rgb = np.asarray(Image.open(path)).astype('int32')
        assert rgb.shape == (256, 256, 3)
        elevation = -10000 + (rgb[:, :, 0] * 65536 + rgb[:, :, 1] * 256 + rgb[:, :, 2]) * .1
        low, high = min(low, float(elevation.min())), max(high, float(elevation.max()))
    assert -100 < low < high < 1000 and high - low > 100
    alignments = []
    with rasterio.open(ROOT / 'data/geospatial/raw/leeds-borough-dtm.tif') as dataset:
        assert str(dataset.crs) == 'EPSG:27700' and dataset.res[0] > 30
        for label, longitude, latitude in [('Leeds Town Hall', -1.5497, 53.8003), ('Horsforth', -1.636, 53.842), ('Otley', -1.693, 53.905)]:
            z = 13; n = 2 ** z
            xf = (longitude + 180) / 360 * n
            yf = (1 - math.asinh(math.tan(math.radians(latitude))) / math.pi) / 2 * n
            path = PUBLIC / 'terrain' / str(z) / str(int(xf)) / f'{int(yf)}.png'
            pixel = Image.open(path).getpixel((int((xf % 1) * 256), int((yf % 1) * 256)))
            rendered = -10000 + (pixel[0] * 65536 + pixel[1] * 256 + pixel[2]) * .1
            actual = float(next(dataset.sample([projected.transform(longitude, latitude)]))[0])
            assert abs(rendered - actual) < 15, ('terrain location mismatch', label, rendered, actual)
            alignments.append({'location': label, 'tile_m': round(rendered, 1), 'raw_dtm_m': round(actual, 1)})
    print(json.dumps({'status': 'failed' if defects else 'passed', 'defects': defects, 'borough_area_km2': round(area, 2), 'public_features': public_counts, 'borough_features': borough_counts, 'geometry_duplicates': duplicate_geometries, 'height_sources_public': dict(heights), 'terrain_tiles': len(paths), 'terrain_range_m': [round(low, 1), round(high, 1)], 'terrain_alignment': alignments, 'vector_tiles': tile_count, 'source_hashes': 'matched'}, indent=2))
    assert not defects, defects

def validate_overview():
    """Validate only the new generalized overview; do not repeat the full GIS audit."""
    payload = load(PUBLIC / 'overview.geojson')
    metadata = load(PUBLIC / 'overview-provenance.json')
    assert sha(PUBLIC / 'overview.geojson') == metadata['output_sha256']
    assert sha(ROOT / 'scripts/geospatial/build_overview.py') == metadata['recipe_sha256']
    assert metadata['licence'] == 'ODbL-1.0' and 'OpenStreetMap contributors' in metadata['attribution']
    boundary = shape(load(PUBLIC / 'leeds-boundary.geojson')['features'][0]['geometry'])
    clip = prep(boundary.buffer(1e-9))
    ids, geometry_keys, counts, samples = set(), {}, Counter(), {}
    for name in ('roads', 'water', 'parks', 'railways'):
        source_path = ROOT / 'data/geospatial/processed' / f'{name}.geojson'
        assert sha(source_path) == metadata['source_sha256'][name]
        original = {feature['id']: feature for feature in load(source_path)['features']}
        keys = set()
        for feature in payload['features']:
            properties = feature['properties']
            if properties['source_layer'] != name:
                continue
            assert feature['id'] not in ids
            ids.add(feature['id'])
            assert properties['source_id'] in original
            assert properties['source'] == 'OpenStreetMap' and properties['is_generalized'] is True
            assert properties['simplification_tolerance_m'] == 25
            geometry = shape(feature['geometry'])
            assert geometry.is_valid and not geometry.is_empty and clip.covers(geometry)
            key = hashlib.sha256(normalize(geometry).wkb).digest()
            assert key not in keys, (name, 'duplicate overview geometry', feature['id'])
            keys.add(key)
            counts[name] += 1
            if name not in samples:
                samples[name] = properties['source_id']
        geometry_keys[name] = len(keys)
        del original
    assert dict(counts) == metadata['features']
    print(json.dumps({'status': 'passed', 'overview_features': dict(counts), 'source_id_examples': samples,
                      'crs': 'EPSG:4326', 'boundary': 'E08000035', 'recipe_and_source_hashes': 'matched'}, indent=2))

if __name__ == '__main__':
    import sys
    if '--overview-only' in sys.argv:
        validate_overview()
    else:
        main()
        validate_overview()
