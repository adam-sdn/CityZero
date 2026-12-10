#!/usr/bin/env python3
"""Builds CityZero's Leeds datasets from an OpenStreetMap extract (ODbL, (c) OpenStreetMap contributors).

Input:  an OSM extract covering Leeds, e.g. data/raw/bbbike/Leeds.osm.pbf (BBBike) or west-yorkshire-latest.osm.pbf (Geofabrik)
Output: public/data/leeds/buildings.json  3D building footprints for the city core
        public/data/leeds/context.json    river, canal, water bodies and parks for rendering
        data/leeds/network.json           routable street graph for the study area (read by the server)

Run with: python3 -I scripts/build-leeds-data.py [extract.osm.pbf]   (needs: pip install osmium)
"""
import json
import math
import os
import sys

import osmium

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PBF = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'data', 'raw', 'west-yorkshire-latest.osm.pbf')
OUT = os.environ.get('CITYZERO_DATA_OUT')  # optional output root, used by tests
STUDY = dict(south=53.77, north=53.825, west=-1.6, east=-1.505)
CORE = dict(south=53.773, north=53.822, west=-1.59, east=-1.515)

CAR = {'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary',
       'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service'}
FOOT_ONLY = {'pedestrian', 'footway', 'path', 'steps', 'cycleway', 'track', 'bridleway'}
# Road class index used by the engine: speeds and capacities live in src/mobility/network.ts.
CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'local', 'service', 'pedestrian', 'footway', 'cycleway', 'steps']


def road_class(hw):
    base = hw.replace('_link', '')
    if base in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'):
        return base
    if base in ('unclassified', 'residential', 'living_street'):
        return 'local'
    if base == 'service':
        return 'service'
    if base in ('pedestrian',):
        return 'pedestrian'
    if base == 'steps':
        return 'steps'
    if base == 'cycleway':
        return 'cycleway'
    return 'footway'


def inside(lon, lat, a):
    return a['south'] <= lat <= a['north'] and a['west'] <= lon <= a['east']


def metres(a, b):
    k = math.cos(math.radians(53.8))
    return math.hypot((a[0] - b[0]) * 111320 * k, (a[1] - b[1]) * 110540)


def height_of(tags):
    for key in ('height', 'building:height'):
        value = tags.get(key)
        if value:
            try:
                return max(3.0, min(200.0, float(value.replace('m', '').strip().split(';')[0])))
            except ValueError:
                pass
    levels = tags.get('building:levels')
    if levels:
        try:
            return max(3.0, min(200.0, float(levels.split(';')[0]) * 3.2 + 1.5))
        except ValueError:
            pass
    kind = tags.get('building', 'yes')
    return {'house': 7.5, 'detached': 7.5, 'semidetached_house': 7.5, 'terrace': 8.0, 'garage': 3.0, 'garages': 3.0,
            'shed': 3.0, 'apartments': 16.0, 'commercial': 14.0, 'office': 18.0, 'retail': 9.0, 'industrial': 9.0,
            'warehouse': 9.0, 'university': 16.0, 'hospital': 18.0, 'church': 14.0, 'train_station': 16.0}.get(kind, 10.0)


# Named landmarks drawn in a highlight colour (matched case-insensitively against the OSM name).
LANDMARKS = {'bridgewater place', 'altus house', 'sky plaza', 'opal tower', 'candle house', 'west point', 'broadcasting tower',
             'leeds town hall', 'leeds civic hall', 'parkinson building', 'corn exchange', 'royal armouries', 'first direct bank arena',
             'trinity leeds', 'leeds kirkgate market (indoor)', 'victoria gate', 'merrion centre', 'minster church of st-peter-at-leeds',
             'platform', 'the light', 'leeds railway station', 'leeds art gallery', 'leeds central library', 'the queens hotel'}


def building_record(coords, tags):
    name = tags.get('name', '')
    kind = tags.get('building', 'yes')
    h = height_of(tags)
    lname = name.lower()
    record = {'p': [[round(x, 5), round(y, 5)] for x, y in coords], 'h': round(h, 1), 'k': kind, 'n': name}
    if lname in LANDMARKS or (name and h >= 60 and kind != 'parking' and 'car park' not in lname):
        record['k'], record['t'] = 'landmark', kind  # 't' keeps the OSM building type for land use
    return record


def ring_ok(coords):
    return len(coords) >= 4 and coords[0] == coords[-1]


class Handler(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.buildings, self.roads, self.water, self.parks, self.rivers = [], [], [], [], []

    def area(self, a):
        # Multipolygon relations (large buildings, the station, parks, reservoirs). Closed ways come through way().
        if a.from_way():
            return
        tags = {t.k: t.v for t in a.tags}
        is_building = 'building' in tags
        is_water = tags.get('natural') == 'water' or tags.get('waterway') == 'riverbank'
        is_park = tags.get('leisure') in ('park', 'pitch', 'garden') or tags.get('landuse') in ('grass', 'recreation_ground')
        if not (is_building or is_water or is_park):
            return
        try:
            rings = [[(round(n.lon, 6), round(n.lat, 6)) for n in ring] for ring in a.outer_rings()]
        except osmium.InvalidLocationError:
            return
        for coords in rings:
            if not ring_ok(coords):
                continue
            cx = sum(c[0] for c in coords) / len(coords)
            cy = sum(c[1] for c in coords) / len(coords)
            if is_building:
                if inside(cx, cy, CORE):
                    self.buildings.append(building_record(coords, tags))
            elif inside(cx, cy, STUDY):
                (self.water if is_water else self.parks).append([[round(x, 5), round(y, 5)] for x, y in coords])

    def way(self, w):
        tags = {t.k: t.v for t in w.tags}
        if not any(k in tags for k in ('building', 'highway', 'waterway', 'natural', 'leisure', 'landuse')):
            return
        try:
            coords = [(round(n.lon, 6), round(n.lat, 6)) for n in w.nodes]
            ids = [n.ref for n in w.nodes]
        except osmium.InvalidLocationError:
            return
        if len(coords) < 2:
            return
        if 'building' in tags and len(coords) >= 4:
            cx = sum(c[0] for c in coords) / len(coords)
            cy = sum(c[1] for c in coords) / len(coords)
            if inside(cx, cy, CORE):
                self.buildings.append(building_record(coords, tags))
            return
        if any(inside(x, y, STUDY) for x, y in coords):
            hw = tags.get('highway')
            if hw and (hw in CAR or hw in FOOT_ONLY or hw.endswith('_link')) and tags.get('area') != 'yes' and tags.get('access') not in ('private', 'no'):
                self.roads.append({'ids': ids, 'coords': coords, 'cls': road_class(hw), 'name': tags.get('name') or tags.get('ref') or '',
                                   'oneway': tags.get('oneway') in ('yes', '1', 'true') or tags.get('junction') == 'roundabout' or hw.startswith('motorway'),
                                   'car': hw in CAR or hw.endswith('_link'), 'bus_lane': 'bus' in tags.get('lanes:psv', '') or tags.get('busway') is not None})
            elif tags.get('waterway') in ('river', 'canal'):
                self.rivers.append({'n': tags.get('name', ''), 'k': tags['waterway'], 'p': [[round(x, 5), round(y, 5)] for x, y in coords]})
            elif (tags.get('natural') == 'water' or tags.get('waterway') == 'riverbank') and coords[0] == coords[-1]:
                self.water.append([[round(x, 5), round(y, 5)] for x, y in coords])
            elif (tags.get('leisure') in ('park', 'pitch', 'garden') or tags.get('landuse') in ('grass', 'recreation_ground')) and coords[0] == coords[-1]:
                self.parks.append([[round(x, 5), round(y, 5)] for x, y in coords])


def build_graph(roads):
    # Nodes are OSM nodes used by 2+ ways or at way ends; edges are the polylines between them.
    use = {}
    for road in roads:
        for i, nid in enumerate(road['ids']):
            use[nid] = use.get(nid, 0) + (2 if i in (0, len(road['ids']) - 1) else 1)
    index, nodes, edges = {}, [], []

    def node(nid, c):
        if nid not in index:
            index[nid] = len(nodes)
            nodes.append([round(c[0], 6), round(c[1], 6)])
        return index[nid]

    for road in roads:
        ids, coords = road['ids'], road['coords']
        start = 0
        for i in range(1, len(ids)):
            if use[ids[i]] > 1 or i == len(ids) - 1:
                seg = coords[start:i + 1]
                length = sum(metres(seg[j - 1], seg[j]) for j in range(1, len(seg)))
                if length > 0.5:
                    a, b = node(ids[start], coords[start]), node(ids[i], coords[i])
                    if a != b:
                        geom = [[round(x, 5), round(y, 5)] for x, y in seg[1:-1]]
                        edges.append([a, b, round(length, 1), CLASSES.index(road['cls']), 1 if road['oneway'] else 0,
                                      1 if road['car'] else 0, road['name'], geom])
                start = i
    # Keep the largest connected component so every routed pair is reachable.
    parent = list(range(len(nodes)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for e in edges:
        parent[find(e[0])] = find(e[1])
    sizes = {}
    for i in range(len(nodes)):
        sizes[find(i)] = sizes.get(find(i), 0) + 1
    main = max(sizes, key=sizes.get)
    keep = [i for i in range(len(nodes)) if find(i) == main]
    remap = {old: new for new, old in enumerate(keep)}
    nodes = [nodes[i] for i in keep]
    edges = [[remap[e[0]], remap[e[1]], *e[2:]] for e in edges if e[0] in remap]
    names = sorted({e[6] for e in edges if e[6]})
    name_index = {n: i + 1 for i, n in enumerate(names)}
    edges = [[*e[:6], name_index.get(e[6], 0), e[7]] for e in edges]
    return {'classes': CLASSES, 'names': [''] + names, 'nodes': nodes, 'edges': edges}


def main():
    if not os.path.exists(PBF):
        sys.exit(f'Missing {PBF}. Run scripts/fetch-leeds-osm.sh first.')
    handler = Handler()
    handler.apply_file(PBF, locations=True)
    graph = build_graph(handler.roads)
    out_public = os.path.join(OUT or ROOT, 'public', 'data', 'leeds')
    out_src = os.path.join(OUT or ROOT, 'data', 'leeds')
    os.makedirs(out_public, exist_ok=True)
    os.makedirs(out_src, exist_ok=True)
    attribution = 'Map data (c) OpenStreetMap contributors, ODbL. https://www.openstreetmap.org/copyright'
    with open(os.path.join(out_public, 'buildings.json'), 'w') as f:
        json.dump({'attribution': attribution, 'buildings': handler.buildings}, f, separators=(',', ':'))
    with open(os.path.join(out_public, 'context.json'), 'w') as f:
        json.dump({'attribution': attribution, 'waterways': handler.rivers, 'water': handler.water, 'parks': handler.parks}, f, separators=(',', ':'))
    with open(os.path.join(out_src, 'network.json'), 'w') as f:
        json.dump({'attribution': attribution, **graph}, f, separators=(',', ':'))
    print(f"buildings={len(handler.buildings)} roads={len(handler.roads)} nodes={len(graph['nodes'])} edges={len(graph['edges'])} "
          f"waterways={len(handler.rivers)} water={len(handler.water)} parks={len(handler.parks)}")


if __name__ == '__main__':
    main()
