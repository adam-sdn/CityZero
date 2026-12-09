"""Generate bounded operational links from acquired, separately licensed Leeds assets.
Run: .venv-geospatial/Scripts/python src/geospatial/generate-index.py
This does not invent source geometry or claim operational road connectivity.
"""
from pathlib import Path
import hashlib,json
from shapely.geometry import shape,box,LineString,Point,mapping
from shapely.ops import transform,unary_union
from pyproj import Transformer
ROOT=Path(__file__).resolve().parents[2]
DATA=ROOT/'public/geospatial'
def load(n): return json.loads((DATA/f'{n}.geojson').read_text(encoding='utf-8'))
boundary=shape(load('leeds-boundary')['features'][0]['geometry'])
roads=load('roads'); facilities=load('facilities'); water=load('water')
project=Transformer.from_crs(4326,27700,always_xy=True).transform
unproject=Transformer.from_crs(27700,4326,always_xy=True).transform
# Grid identifiers are legacy simulation IDs, NOT official wards or districts.
xs=[-1.58,-1.56,-1.535,-1.50]; ys=[53.775,53.798,53.825]
cells=[('northbank','Northwest',0,1),('civic-centre','Central north',1,1),('southbank','Northeast',2,1),('west-end','Southwest',0,0),('old-town','Central south',1,0),('east-market','Southeast',2,0)]
# Hypothetical lateral buffer, NOT an EA risk polygon or hydraulic prediction.
rivers=[shape(f['geometry']) for f in water['features'] if 'Aire' in f['properties'].get('name','') or 'Canal' in f['properties'].get('name','') or 'Knostrop' in f['properties'].get('name','')]
assert rivers,'Real river/canal geometry required; refusing fabricated flood footprint'
flood=transform(unproject,unary_union([transform(project,g) for g in rivers]).buffer(350))
zones=[];zone_geom={}
for sid,name,col,row in cells:
 g=box(xs[col],ys[row],xs[col+1],ys[row+1]).intersection(boundary)
 assert g.geom_type=='Polygon' and not g.is_empty
 hazard=g.intersection(flood)
 parts=list(hazard.geoms) if hazard.geom_type=='MultiPolygon' else [hazard] if hazard.geom_type=='Polygon' else []
 zones.append(dict(simulationDistrictId=sid,name=name+' response sector',label='synthetic response zone',anchor=list(g.representative_point().coords)[0],polygon=list(g.exterior.coords),floodPolygons=[list(p.exterior.coords) for p in parts if not p.is_empty]))
 zone_geom[sid]=g
pairs=[('northbank','old-town'),('northbank','old-town'),('northbank','west-end'),('northbank','west-end'),('old-town','civic-centre'),('old-town','civic-centre'),('civic-centre','east-market'),('civic-centre','east-market'),('west-end','southbank'),('west-end','southbank'),('east-market','southbank'),('east-market','southbank'),('west-end','east-market'),('old-town','west-end'),('old-town','east-market')]
anchors={z['simulationDistrictId']:z['anchor'] for z in zones}
classes={'motorway','motorway_link','trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','unclassified','service','living_street'}
linework=[]
for f in roads['features']:
 g=shape(f['geometry']);p=f['properties']
 if g.geom_type=='LineString' and p.get('highway') in classes and p.get('verified_geography'):
  linework.append((f,g,transform(project,g)))
used=set();links=[]
for i,(a,b) in enumerate(pairs):
 corridor=transform(project,LineString([anchors[a],anchors[b]]))
 region=zone_geom[a].union(zone_geom[b])
 choices=[(f,g,pg) for f,g,pg in linework if f['id'] not in used and g.intersects(region) and pg.distance(corridor)<650]
 choices.sort(key=lambda v:(v[2].distance(corridor),v[0]['id']))
 selected=choices[:16]
 ids=[f['id'] for f,g,pg in selected];used.update(ids)
 links.append(dict(simulationRoadId=f'road-{i+1:02}',sourceFeatureIds=ids,coverage='mapped' if ids else 'unknown',geometry=[list(g.coords) for f,g,pg in selected]))
flinks=[]
for sid,zoneid,needle in [('hospital-central','civic-centre','leeds general infirmary'),('hospital-south','southbank',"st. james's university hospital")]:
 matches=[f for f in facilities['features'] if f['properties'].get('amenity')=='hospital' and f['properties'].get('name','').lower()==needle and zone_geom[zoneid].covers(shape(f['geometry'])) and f['properties'].get('verified_geography')]
 matches.sort(key=lambda f:f['id'])
 if matches:
  f=matches[0];flinks.append(dict(simulationFacilityId=sid,sourceFeatureId=f['id'],name=f['properties']['name'],position=f['geometry']['coordinates'],verified=True,isSimulated=False))
 else:flinks.append(dict(simulationFacilityId=sid,position=anchors[zoneid],verified=False,isSimulated=True,name='Unresolved hospital; no verified match'))
for sid,zid in [('substation-north','northbank'),('substation-south','east-market'),('pump-north','west-end'),('pump-south','southbank')]:
 flinks.append(dict(simulationFacilityId=sid,name='Synthetic utility demonstration site',position=anchors[zid],verified=False,isSimulated=True))
hashes={n:hashlib.sha256((DATA/f'{n}.geojson').read_bytes()).hexdigest() for n in ['leeds-boundary','roads','facilities','water']}
recipe_hash=hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
version=hashlib.sha256(json.dumps({'inputHashes':hashes,'recipeSha256':recipe_hash},sort_keys=True).encode()).hexdigest()
index=dict(mode='leeds',dataVersion=version,coverageBounds=[-1.58,53.775,-1.50,53.825],responseZones=zones,roadLinks=links,facilityLinks=flinks)
(ROOT/'src/geospatial/leeds-index.json').write_text(json.dumps(index,separators=(',',':'))+'\n',encoding='utf-8')
audit=dict(generator='generate-index.py v2',recipeSha256=recipe_hash,inputSha256=hashes,geography='OSM source geometry; ONS borough clip',operationalModel='Six synthetic response sectors; synthetic corridor aggregates, capacities, resources and utility sites. Source links are not a verified navigable road routing graph.',floodModel='Hypothetical 350m projected EPSG27700 lateral buffer of acquired named Aire/canal geometry intersected with sectors. Not EA risk, observed flooding, return period or hydraulic prediction.',hospitalMatching='Exact named OSM hospital feature plus same response-sector membership; no nearest-asset substitution',links=sum(len(x['sourceFeatureIds']) for x in links),verifiedHospitals=sum(x['verified'] for x in flinks))
(ROOT/'src/geospatial/index-provenance.json').write_text(json.dumps(audit,indent=2)+'\n',encoding='utf-8')
print(json.dumps(audit,indent=2));print('index bytes', (ROOT/'src/geospatial/leeds-index.json').stat().st_size)
