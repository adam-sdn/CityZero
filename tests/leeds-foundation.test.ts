import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { GET as tileGET } from '../src/app/api/geospatial/tiles/[layer]/[z]/[x]/[y]/route';
import { CityzeroCoordinator } from '../src/application';
import { coordinateAgents } from '../src/ai';
import { attachLeedsGeography, buildGeographicContext, geographicSourceFeatureIds, pointInPolygon, lineIntersectsPolygon } from '../src/geospatial';
import { applyCommand, applyProposals, createCity } from '../src/simulation';
import type { ActionProposal, CityState } from '../src/contracts';
import { assertInvariants, command, domain, proposal, snapshot } from './helpers';

function xyz(longitude: number, latitude: number, z = 14) {
  const n = 2 ** z;
  return { z: String(z), x: String(Math.floor((longitude + 180) / 360 * n)), y: String(Math.floor((1 - Math.asinh(Math.tan(latitude * Math.PI / 180)) / Math.PI) / 2 * n)) };
}
async function tile(layer: string, longitude: number, latitude: number) {
  const coordinates = xyz(longitude, latitude);
  const metadata = JSON.parse(readFileSync('public/geospatial/vector-tiles.json', 'utf8'));
  assert.match(metadata.tiles[0], /\?v=[a-f0-9]{16}$/);
  const response = await tileGET(new Request(`http://localhost/api/geospatial/tiles?v=${metadata.data_version}`), { params: Promise.resolve({ layer, ...coordinates }) });
  assert.equal(response.status, 200, `${layer} known location`);
  assert.equal(response.headers.get('content-encoding'), null, 'serve decoded protobuf and let HTTP handle compression');
  assert.match(response.headers.get('content-type')!, /mapbox-vector-tile/);
  assert.match(response.headers.get('x-data-source')!, /ODbL/);
  const decoded = new VectorTile(new PbfReader(new Uint8Array(await response.arrayBuffer())));
  assert.deepEqual(Object.keys(decoded.layers), [layer]);
  return { decoded: decoded.layers[layer], coordinates };
}

test('Leeds QA: tile API rejects path traversal and coordinates before file access', async () => {
  for (const params of [
    { layer: '../../raw', z: '14', x: '8120', y: '5270' },
    { layer: 'buildings', z: '9', x: '0', y: '0' },
    { layer: 'roads', z: '15', x: '0', y: '0' },
    { layer: 'roads', z: '14', x: '../1', y: '0' },
    { layer: 'roads', z: '14', x: '-1', y: '0' },
    { layer: 'roads', z: '14', x: '16384', y: '0' },
    { layer: 'roads', z: '14', x: '0', y: '16384' },
    { layer: 'roads', z: '14.0', x: '0', y: '0' },
  ]) {
    const response = await tileGET(new Request('http://localhost'), { params: Promise.resolve(params) });
    assert.equal(response.status, 400, JSON.stringify(params));
  }
  for (const version of ['../raw', 'ABCDEF1234567890', '0123456789abcde', '0123456789abcdef0']) {
    const invalid = await tileGET(new Request(`http://localhost?v=${encodeURIComponent(version)}`), { params: Promise.resolve({ layer: 'buildings', z: '14', x: '8120', y: '5270' }) });
    assert.equal(invalid.status, 400, version);
  }
  assert.equal((await tileGET(new Request('http://localhost'), { params: Promise.resolve({ layer: 'buildings', z: '10', x: '0', y: '0' }) })).status, 204);
});

test('Leeds QA: decoded MVT response includes source-identified Town Hall and borough features outside the centre AOI', async () => {
  const centre = await tile('buildings', -1.5497, 53.8003);
  const features = Array.from({ length: centre.decoded.length }, (_, index) => centre.decoded.feature(index));
  const townHall = features.find((feature) => feature.properties.source_id === 'osm/way/27779500');
  assert.ok(townHall, 'Leeds Town Hall absent from its actual tile');
  assert.equal(townHall.properties.name, 'Leeds Town Hall');
  assert.equal(townHall.properties.height_source, 'osm_height');
  assert.equal(townHall.properties.height_is_estimated, false);
  assert.equal(townHall.properties.height_m, 20);
  assert.ok(townHall.loadGeometry().length > 0);
  const outskirts = await tile('buildings', -1.693, 53.905);
  assert.ok(outskirts.decoded.length > 0, 'Otley borough tiles empty outside centre AOI');
  const feature = outskirts.decoded.feature(0);
  assert.match(String(feature.properties.source_id), /^osm\/(way|relation)\//);
  const geometry = feature.toGeoJSON(Number(outskirts.coordinates.x), Number(outskirts.coordinates.y), Number(outskirts.coordinates.z));
  assert.match(JSON.stringify(geometry.geometry), /53\.90/);
  const roads = await tile('roads', -1.693, 53.905);
  assert.ok(roads.decoded.length > 0);
});

test('Leeds QA: pinned roads and hospitals exactly match acquired source IDs and coordinates', () => {
  const state = attachLeedsGeography(createCity(42, 'qa-source-links'));
  const roads = JSON.parse(readFileSync('public/geospatial/roads.geojson', 'utf8')).features as Array<{ id: string; geometry: { coordinates: number[][] } }>;
  const facilities = JSON.parse(readFileSync('public/geospatial/facilities.geojson', 'utf8')).features as Array<{ id: string; geometry: { coordinates: number[] }; properties: Record<string, unknown> }>;
  const roadMap = new Map(roads.map((feature) => [feature.id, feature]));
  for (const link of state.geography!.roadLinks) {
    assert.equal(link.sourceFeatureIds.length, link.geometry.length);
    for (const [index, id] of link.sourceFeatureIds.entries()) assert.deepEqual(link.geometry[index], roadMap.get(id)?.geometry.coordinates);
  }
  const verified = state.geography!.facilityLinks.filter((link) => link.verified);
  assert.equal(verified.length, 2);
  for (const link of verified) {
    const source = facilities.find((feature) => feature.id === link.sourceFeatureId)!;
    assert.equal(source.properties.amenity, 'hospital');
    assert.equal(source.properties.name, link.name);
    assert.deepEqual(link.position, source.geometry.coordinates);
    assert.equal(link.isSimulated, false);
  }
  assert.ok(state.geography!.facilityLinks.filter((link) => !link.verified).every((link) => link.isSimulated && !link.sourceFeatureId));
});

test('Leeds QA: river-footprintless northeast sector rejects direct flooding and propagation', () => {
  let state = attachLeedsGeography(createCity(42, 'qa-no-hazard'));
  const uncovered = state.geography!.responseZones.find((zone) => !zone.floodPolygons?.length)!;
  assert.ok(uncovered);
  const before = structuredClone(state);
  const rejected = applyCommand(state, command(state, { type: 'flood', districtId: uncovered.simulationDistrictId, severity: 1 }, 'uncovered-flood'));
  assert.equal(rejected.error?.code, 'PRECONDITION_FAILED');
  assert.deepEqual(rejected.state, before);
  state = applyCommand(state, command(state, { type: 'cascade' }, 'covered-cascade')).state;
  state = applyCommand(state, command(state, { type: 'step', ticks: 3 }, 'spread-on-covered')).state;
  assert.equal(state.districts.find((district) => district.id === uncovered.simulationDistrictId)!.floodLevel, 0);
  assert.ok(!state.incidents.some((incident) => incident.districtId === uncovered.simulationDistrictId));
  const context = buildGeographicContext(state);
  assert.ok(context.responseZones.features.every((feature) => feature.properties.simulation_id !== uncovered.simulationDistrictId));
});

test('Leeds QA: forged hospital/road IDs cannot mutate infrastructure and valid source dispatch works', () => {
  const state = attachLeedsGeography(createCity(42, 'qa-forged-source'));
  const hospital = state.geography!.facilityLinks.find((link) => link.simulationFacilityId === 'hospital-central')!;
  const ambulance = state.resources.find((unit) => unit.kind === 'ambulance' && unit.districtId === 'civic-centre')!;
  const valid = proposal(state, { id: 'real-hospital', agentId: 'healthcare', kind: 'dispatch', targetId: 'hospital-central', resourceIds: [ambulance.id], sourceFeatureIds: [hospital.sourceFeatureId!] });
  const forged = applyProposals(state, [{ ...valid, id: 'forged-hospital', sourceFeatureIds: ['osm/way/999999999999'] }]);
  assert.equal(forged.outcomes[0].status, 'rejected');
  assert.equal(forged.outcomes[0].code, 'PRECONDITION_FAILED');
  assert.deepEqual(domain(forged.state), domain(state));
  assert.equal(applyProposals(state, [valid]).outcomes[0].status, 'applied');
  const synthetic = applyProposals(state, [proposal(state, { sourceFeatureIds: ['osm/way/23196317'] })]);
  assert.equal(synthetic.outcomes[0].code, 'PRECONDITION_FAILED');
  const flooded = applyCommand(state, command(state, { type: 'flood', districtId: 'northbank', severity: 2 }, 'source-road-flood')).state;
  const road = flooded.roads.find((road) => road.status !== 'open' && geographicSourceFeatureIds(flooded, 'clear_road', road.id).length > 0)!;
  assert.ok(road);
  const crew = flooded.resources.find((unit) => unit.kind === 'repair_crew')!;
  const roadProposal: ActionProposal = proposal(flooded, { id: 'real-road', agentId: 'transport', kind: 'clear_road', targetId: road.id, resourceIds: [crew.id], sourceFeatureIds: geographicSourceFeatureIds(flooded, 'clear_road', road.id) });
  const fakeRoad = applyProposals(flooded, [{ ...roadProposal, id: 'forged-road', sourceFeatureIds: ['osm/way/999999999999'] }]);
  assert.equal(fakeRoad.outcomes[0].code, 'PRECONDITION_FAILED');
  assert.deepEqual(domain(fakeRoad.state), domain(flooded));
  assert.equal(applyProposals(flooded, [roadProposal]).outcomes[0].status, 'applied');
});

test('Leeds QA: each policy observes geography before proposing; engine enforces source references and reset retains context', async () => {
  const coordinator = new CityzeroCoordinator();
  let state = coordinator.create(42, 'qa-geographic-application', 'leeds');
  state = snapshot(await coordinator.execute(command(state, { type: 'start' }, 'geo-start')));
  state = snapshot(await coordinator.execute(command(state, { type: 'cascade' }, 'geo-cascade')));
  assert.equal(state.agentReports.length, 5);
  for (const report of state.agentReports) assert.ok(report.observations.some((text) => text.includes('Verified hospital source identities')));
  for (const report of state.agentReports) for (const p of report.proposals) {
    if (['dispatch', 'clear_road', 'reroute'].includes(p.kind)) assert.deepEqual(p.sourceFeatureIds, geographicSourceFeatureIds(state, p.kind, p.targetId));
  }
  assertInvariants(state);
  const context = buildGeographicContext(state);
  assert.ok(context.responseZones.features.length > 0 && context.affectedRoads.features.length > 0);
  assert.ok(context.affectedRoads.features.every((feature) => feature.properties.is_simulated && feature.properties.source_id === feature.id));
  assert.ok(context.affectedFacilities.features.every((feature) => feature.properties.verified_geography && feature.properties.operations_simulated));
  const oldVersion = state.geography!.dataVersion;
  state = snapshot(await coordinator.execute(command(state, { type: 'reset', seed: 42 }, 'geo-reset')));
  assert.equal(state.geography?.dataVersion, oldVersion);
  assert.deepEqual(state.incidents, []);
});

test('Leeds QA: spatial line/polygon predicate detects crossing geometry, excludes unrelated roads', () => {
  const square: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
  assert.equal(lineIntersectsPolygon([[-1, .5], [2, .5]], square), true);
  assert.equal(lineIntersectsPolygon([[-1, 2], [2, 2]], square), false);
  assert.equal(pointInPolygon([0, .5], square), true);
});

test('Leeds QA: valid 11.6MB low-zoom borough building tile decodes within the bounded transport limit', async () => {
  const metadata = JSON.parse(readFileSync('public/geospatial/vector-tiles.json', 'utf8'));
  const response = await tileGET(new Request(`http://localhost/api/geospatial/tiles?v=${metadata.data_version}&delivery=mvt1`), {
    params: Promise.resolve({ layer: 'buildings', z: '11', x: '1015', y: '659' }),
  });
  assert.equal(response.status, 200, 'an acquired legitimate source tile must not fail the arbitrary decoded-size cap');
  assert.equal(response.headers.get('content-encoding'), null);
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.ok(bytes.length > 8 * 1024 * 1024 && bytes.length <= 16 * 1024 * 1024);
  const decoded = new VectorTile(new PbfReader(bytes));
  assert.ok(decoded.layers.buildings.length > 0);
  assert.match(String(decoded.layers.buildings.feature(0).properties.source_id), /^osm\//);
});
