import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { ActionProposal, CityState, LngLat } from '../contracts';
import { applyCommand, applyProposals, createCity } from '../simulation';
import { attachLeedsGeography, buildGeographicContext, geographicSourceFeatureIds, lineIntersectsPolygon, validateGeographicAction } from '../geospatial';
import { coordinateAgents } from './index';

function flood(state:CityState,id='northbank') {
  const result=applyCommand(state,{type:'flood',districtId:id,severity:1,id:`geo-flood-${id}`,runId:state.runId,expectedRevision:state.revision});
  assert.equal(result.error,undefined);return result.state;
}
function proposal(state:CityState,kind:ActionProposal['kind'],targetId:string,resourceIds:string[]=[]):ActionProposal {
 return {id:'geographic-test-action',runId:state.runId,expectedRevision:state.revision,agentId:kind==='dispatch'?'healthcare':'transport',kind,targetId,resourceIds,priority:1,reason:'Independent geographic action fixture',expectedImpact:'Subject to real geometry and synthetic operational eligibility',sourceFeatureIds:geographicSourceFeatureIds(state,kind,targetId)};
}

test('pinned Leeds index references real source geometry and exact mapped hospital identities',()=>{
 const state=attachLeedsGeography(createCity());
 const geo=state.geography!;
 assert.equal(geo.responseZones.length,6);
 assert.ok(geo.roadLinks.every(link=>link.sourceFeatureIds.length<=16&&link.geometry.length===link.sourceFeatureIds.length));
 const roads=JSON.parse(readFileSync('public/geospatial/roads.geojson','utf8'));
 const actual=new Map(roads.features.map((f:any)=>[f.id,f.geometry.coordinates]));
 for(const link of geo.roadLinks) for(let i=0;i<link.sourceFeatureIds.length;i++)assert.deepEqual(link.geometry[i],actual.get(link.sourceFeatureIds[i]));
 const facilities=JSON.parse(readFileSync('public/geospatial/facilities.geojson','utf8'));
 for(const link of geo.facilityLinks.filter(link=>link.verified)) {
  const source=facilities.features.find((f:any)=>f.id===link.sourceFeatureId);
  assert.ok(source);assert.equal(source.properties.name,link.name);assert.deepEqual(source.geometry.coordinates,link.position);
 }
 assert.equal(geo.facilityLinks.filter(link=>link.verified).length,2);
 const provenance=JSON.parse(readFileSync('src/geospatial/index-provenance.json','utf8'));
 for(const [name,expected] of Object.entries(provenance.inputSha256))assert.equal(createHash('sha256').update(readFileSync(`public/geospatial/${name}.geojson`)).digest('hex'),expected);
});

test('segment intersection catches a crossing road with both endpoints outside the hazard',()=>{
 const ring:LngLat[]=[[0,0],[1,0],[1,1],[0,1],[0,0]];
 assert.equal(lineIntersectsPolygon([[-1,0.5],[2,0.5]],ring),true);
 assert.equal(lineIntersectsPolygon([[-1,2],[2,2]],ring),false);
});

test('moving the active synthetic hazard changes actual mapped source IDs and rendered closure links agree',()=>{
 const initial=attachLeedsGeography(createCity(42,'geo-move'));
 const north=flood(initial,'northbank'),east=flood(initial,'east-market');
 const affected=(state:CityState)=>new Set(buildGeographicContext(state).affectedRoads.features.map(f=>f.properties.source_id));
 const a=affected(north),b=affected(east);
 assert.ok(a.size>0&&b.size>0);
 assert.notDeepEqual([...a].sort(),[...b].sort());
 for(const feature of buildGeographicContext(north).affectedRoads.features)assert.ok(geographicSourceFeatureIds(north,'clear_road',String(feature.properties.simulation_id)).includes(String(feature.properties.source_id)));
 assert.ok(buildGeographicContext(north).responseZones.features.every(f=>f.properties.is_simulated===true));
});

test('unmapped source targets, forged source IDs and unresolved hospitals are not geographically admissible',()=>{
 const state=flood(attachLeedsGeography(createCity()));
 const road=state.roads.find(r=>geographicSourceFeatureIds(state,'clear_road',r.id).length>0)!;
 assert.ok(road);
 const action=proposal(state,'clear_road',road.id,['repair-crew-1']);
 assert.equal(validateGeographicAction(state,action),undefined);
 assert.match(validateGeographicAction(state,{...action,sourceFeatureIds:['osm/way/not-real']})!.message,/identifiers/);
 const forged=applyProposals(state,[{...action,sourceFeatureIds:['osm/way/not-real']}]);
 assert.equal(forged.outcomes[0].status,'rejected');
 assert.equal(forged.outcomes[0].code,'PRECONDITION_FAILED');
 assert.deepEqual(forged.state.resources,state.resources);
 const unknown=structuredClone(state);
 unknown.geography!.roadLinks.find(link=>link.simulationRoadId===road.id)!.coverage='unknown';
 assert.ok(validateGeographicAction(unknown,action));
 const hospital=proposal(state,'dispatch','hospital-central',['ambulance-1']);
 assert.equal(validateGeographicAction(state,hospital),undefined);
 const unresolved=structuredClone(state);
 unresolved.geography!.facilityLinks.find(link=>link.simulationFacilityId==='hospital-central')!.verified=false;
 assert.ok(validateGeographicAction(unresolved,hospital));
 const inaccessible=structuredClone(state);
 inaccessible.roads.forEach(road=>{road.status='blocked';});
 const remote={...hospital,resourceIds:['ambulance-2']};
 assert.match(validateGeographicAction(inaccessible,remote)!.message,/modelled access/);
});

test('Leeds policies inspect source identities before proposing and unknown coverage suppresses transport actions',async()=>{
 const state=flood(attachLeedsGeography(createCity(42,'geo-policy')));
 const before=structuredClone(state);
 const result=await coordinateAgents(state);
 assert.deepEqual(state,before);
 assert.ok(result.reports.every(report=>report.observations.some(value=>value.includes('osm/way/23196317'))));
 for(const value of result.proposals)assert.equal(validateGeographicAction(state,value),undefined);
 const spatial=result.proposals.filter(value=>['dispatch','clear_road','reroute'].includes(value.kind));
 assert.ok(spatial.length>0);assert.ok(spatial.every(value=>value.sourceFeatureIds?.length));
 const applied=applyProposals(state,result.proposals);
 assert.ok(applied.outcomes.some(value=>value.status==='applied'));
 const unknown=structuredClone(state);
 unknown.geography!.roadLinks.forEach(link=>{link.coverage='unknown';});
 assert.equal((await coordinateAgents(unknown)).proposals.some(value=>value.agentId==='transport'),false);
});
