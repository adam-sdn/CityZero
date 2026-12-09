import type { ActionKind, ActionProposal, CityState, GeographicContext, LngLat } from '../contracts';
import pinnedIndex from './leeds-index.json';

type Properties = Record<string, string | number | boolean>;
type PolygonGeometry = { type: 'Polygon'; coordinates: LngLat[][] };
type LineGeometry = { type: 'LineString'; coordinates: LngLat[] };
type PointGeometry = { type: 'Point'; coordinates: LngLat };
export interface GeographicFeature<G = PolygonGeometry | LineGeometry | PointGeometry> { type: 'Feature'; id?: string; geometry: G; properties: Properties }
export interface GeographicCollection<G = PolygonGeometry | LineGeometry | PointGeometry> { type: 'FeatureCollection'; features: GeographicFeature<G>[] }
const collection = <G>(features: GeographicFeature<G>[]): GeographicCollection<G> => ({ type: 'FeatureCollection', features });

function onSegment(p: LngLat, a: LngLat, b: LngLat): boolean {
  const cross = (p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]);
  return Math.abs(cross)<1e-12 && p[0]>=Math.min(a[0],b[0])-1e-12 && p[0]<=Math.max(a[0],b[0])+1e-12 && p[1]>=Math.min(a[1],b[1])-1e-12 && p[1]<=Math.max(a[1],b[1])+1e-12;
}
export function pointInPolygon(point: LngLat, ring: LngLat[]): boolean {
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[j],b=ring[i];
    if(onSegment(point,a,b))return true;
    if((a[1]>point[1])!==(b[1]>point[1]) && point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}
function intersects(a:LngLat,b:LngLat,c:LngLat,d:LngLat):boolean {
  const cross=(p:LngLat,q:LngLat,r:LngLat)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
  return ((x>0&&y<0)||(x<0&&y>0))&&((z>0&&w<0)||(z<0&&w>0)) || onSegment(c,a,b)||onSegment(d,a,b)||onSegment(a,c,d)||onSegment(b,c,d);
}
/** Full segment intersection, including crossing lines whose endpoints are outside. */
export function lineIntersectsPolygon(line:LngLat[],ring:LngLat[]):boolean {
  if(line.some(p=>pointInPolygon(p,ring)))return true;
  for(let i=1;i<line.length;i++) for(let j=1;j<ring.length;j++) if(intersects(line[i-1],line[i],ring[j-1],ring[j]))return true;
  return false;
}
function hazards(state:CityState):LngLat[][] {
  return state.geography?.responseZones.filter(zone=>(state.districts.find(d=>d.id===zone.simulationDistrictId)?.floodLevel??0)>0).flatMap(zone=>zone.floodPolygons??[])??[];
}

/** Only a bounded, generated source-derived index enters snapshots; raw GIS stays local assets. */
export function attachLeedsGeography(state:CityState):CityState {
  const geography=structuredClone(pinnedIndex) as GeographicContext;
  return { ...state, geography,
    districts: state.districts.map(d=>({...d,name:geography.responseZones.find(z=>z.simulationDistrictId===d.id)?.name??d.name})),
    facilities: state.facilities.map(f=>{const link=geography.facilityLinks.find(l=>l.simulationFacilityId===f.id);return {...f,name:link?.verified?`${link.name} (simulated operations)`:f.kind==='hospital'?'Unresolved hospital (synthetic model)':`Synthetic ${f.kind==='pump'?'water':'power'} site ${f.id.endsWith('north')?'north':'south'}`};}),
    roads: state.roads.map((r,i)=>({...r,name:`Synthetic corridor ${String(i+1).padStart(2,'0')}`})),
  };
}

export function geographicSourceFeatureIds(state:CityState,kind:ActionKind,targetId:string):string[] {
  if(!state.geography)return [];
  if(kind==='dispatch') {
    const link=state.geography.facilityLinks.find(link=>link.simulationFacilityId===targetId);
    return link?.verified&&link.sourceFeatureId?[link.sourceFeatureId]:[];
  }
  if(kind!=='clear_road'&&kind!=='reroute')return [];
  const link=state.geography.roadLinks.find(link=>link.simulationRoadId===targetId);
  if(!link||link.coverage!=='mapped')return [];
  const polygons=hazards(state);
  const road=state.roads.find(r=>r.id===targetId);
  return link.sourceFeatureIds.filter((id,i)=>polygons.some(polygon=>lineIntersectsPolygon(link.geometry[i]??[],polygon))
    || (kind==='reroute'&&road?.status==='open'&&(road.congestion??0)>=50)).slice(0,16);
}

/** Synthetic aggregate access, explicitly not a surveyed navigable-road route. */
function hasMappedAccess(state:CityState,from:string,to:string):boolean {
  if(from===to)return true;
  const visited=new Set([from]),queue=[from];
  for(let i=0;i<queue.length;i++)for(const road of state.roads) {
    if(road.status==='blocked'||!state.geography?.roadLinks.some(link=>link.simulationRoadId===road.id&&link.coverage==='mapped'&&link.sourceFeatureIds.length))continue;
    const next=road.fromDistrictId===queue[i]?road.toDistrictId:road.toDistrictId===queue[i]?road.fromDistrictId:undefined;
    if(next===to)return true;
    if(next&&!visited.has(next)){visited.add(next);queue.push(next);}
  }
  return false;
}
export function validateGeographicAction(state:CityState,proposal:ActionProposal):{code:'PRECONDITION_FAILED';message:string}|undefined {
  if(!state.geography)return;
  const reject=(message:string)=>({code:'PRECONDITION_FAILED' as const,message});
  const expected=geographicSourceFeatureIds(state,proposal.kind,proposal.targetId);
  const supplied=proposal.sourceFeatureIds??[];
  if(['dispatch','clear_road','reroute'].includes(proposal.kind)) {
    if(!expected.length)return reject('Geographic target is unresolved, outside mapped coverage or does not intersect the simulated inundation.');
    if(supplied.length!==expected.length||!expected.every(id=>supplied.includes(id)))return reject('Geographic source identifiers do not match the current mapped target and hazard.');
  } else if(supplied.length)return reject('Synthetic district or utility actions must not impersonate verified geographic assets.');
  if(proposal.kind==='evacuate'||proposal.kind==='deploy_pump') {
    const zone=state.geography.responseZones.find(z=>z.simulationDistrictId===proposal.targetId);
    if(!zone?.floodPolygons?.length)return reject('No modelled river/canal inundation footprint exists in this response sector; coverage is not evidence of flooding.');
  }
  if(proposal.kind==='dispatch') {
    const facility=state.facilities.find(f=>f.id===proposal.targetId);
    const link=state.geography.facilityLinks.find(f=>f.simulationFacilityId===proposal.targetId);
    const zone=state.geography.responseZones.find(z=>z.simulationDistrictId===facility?.districtId);
    if(!facility||!link?.verified||!zone||!pointInPolygon(link.position,zone.polygon))return reject('Dispatch requires a verified mapped hospital in the assigned synthetic response sector.');
    if(proposal.resourceIds.some(id=>{const resource=state.resources.find(r=>r.id===id);return !resource||!hasMappedAccess(state,resource.districtId,facility.districtId);}))return reject('No same-sector unit or open mapped synthetic corridor provides modelled access to this hospital.');
  }
}

/** Presentation consumes the same pinned source links and hazard intersections as validation.
 * Optional raw layers are accepted for the agreed adapter shape, never used as a
 * competing eligibility source. Refresh the pinned index after changing GIS data. */
export function buildGeographicContext(state:CityState,_roads?:unknown,_facilities?:unknown,_boundary?:unknown) {
  const geo=state.geography;
  const zoneFeatures:GeographicFeature<PolygonGeometry>[]=[];
  const roadFeatures:GeographicFeature<LineGeometry>[]=[];
  const facilityFeatures:GeographicFeature<PointGeometry>[]=[];
  const utilityFeatures:GeographicFeature<PointGeometry>[]=[];
  if(geo) {
    for(const zone of geo.responseZones) {
      const district=state.districts.find(d=>d.id===zone.simulationDistrictId);
      if(!district||district.floodLevel<=0)continue;
      for(const [i,ring] of (zone.floodPolygons??[]).entries())zoneFeatures.push({type:'Feature',id:`hazard:${district.id}:${i}`,geometry:{type:'Polygon',coordinates:[ring]},properties:{simulation_id:district.id,name:zone.name,status:'simulated flood',is_simulated:true,flood_level:district.floodLevel,model:'Hypothetical 350m river/canal buffer; not an EA forecast'}});
    }
    for(const link of geo.roadLinks) {
      const road=state.roads.find(r=>r.id===link.simulationRoadId);
      if(!road||road.status==='open')continue;
      const affected=new Set(geographicSourceFeatureIds(state,'clear_road',road.id));
      for(let i=0;i<link.sourceFeatureIds.length;i++)if(affected.has(link.sourceFeatureIds[i]))roadFeatures.push({type:'Feature',id:link.sourceFeatureIds[i],geometry:{type:'LineString',coordinates:link.geometry[i]},properties:{simulation_id:road.id,source_id:link.sourceFeatureIds[i],real_source_id:link.sourceFeatureIds[i],status:road.status,is_simulated:true,name:'Simulated restriction on mapped OSM road; not live traffic'}});
    }
    for(const link of geo.facilityLinks) {
      const facility=state.facilities.find(f=>f.id===link.simulationFacilityId);
      if(!facility)continue;
      const feature:GeographicFeature<PointGeometry>={type:'Feature',id:link.simulationFacilityId,geometry:{type:'Point',coordinates:link.position},properties:{simulation_id:facility.id,source_id:link.sourceFeatureId??'',real_source_id:link.sourceFeatureId??'',name:link.name??facility.name,status:facility.status,is_simulated:!link.verified,operations_simulated:true,verified_geography:link.verified}};
      if(link.verified)facilityFeatures.push(feature);
      else if(facility.kind!=='hospital')utilityFeatures.push(feature);
    }
  }
  const observations=geo?[`Leeds detail coverage only: ${geo.coverageBounds.join(', ')}; outside coverage is unknown.`,`${roadFeatures.length} mapped source road segments intersect the hypothetical 350m river/canal inundation model.`,`${facilityFeatures.length} source-matched hospitals; bed counts and dispatch outcomes remain synthetic.`,`Verified hospital source identities: ${geo.facilityLinks.filter(link=>link.verified).map(link=>`${link.name} [${link.sourceFeatureId}]`).join('; ')||'none; unknown hospital coverage'}.`,`Affected mapped road source identities (bounded sample): ${roadFeatures.slice(0,16).map(feature=>feature.id).join(', ')||'none in current model footprint'}.`,`Synthetic response sectors, aggregate access routes, utility locations, resources and operating behaviour are not verified Leeds infrastructure.`]:['Geographic context unavailable; schematic synthetic scenario only.'];
  return {responseZones:collection(zoneFeatures),affectedRoads:collection(roadFeatures),affectedFacilities:collection(facilityFeatures),syntheticUtilities:collection(utilityFeatures),observations};
}
