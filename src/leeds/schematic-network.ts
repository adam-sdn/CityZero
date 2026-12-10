import { distanceMetres, type LonLat } from './geo';

/** Compact network format shared with scripts/build-leeds-data.py. */
export interface RawNetwork {
  attribution: string;
  classes: string[];
  names: string[];
  nodes: LonLat[];
  /** [from, to, metres, classIndex, oneway, car, nameIndex, intermediate geometry] */
  edges: [number, number, number, number, 0 | 1, 0 | 1, number, LonLat[]][];
}

export const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'local', 'service', 'pedestrian', 'footway', 'cycleway', 'steps'];

type Line = [name: string, cls: string, points: LonLat[]];

/**
 * A schematic of Leeds' main streets with approximate positions. It keeps the app usable
 * before the OpenStreetMap extract is converted; it is not a surveyed street map.
 */
const LINES: Line[] = [
  ['Inner Ring Road', 'trunk', [[-1.5585, 53.7995], [-1.556, 53.803], [-1.552, 53.8055], [-1.548, 53.806], [-1.54, 53.8065], [-1.534, 53.8085], [-1.531, 53.804], [-1.53, 53.7985], [-1.532, 53.7965]]],
  ['M621', 'motorway', [[-1.595, 53.776], [-1.5765, 53.7795], [-1.5721, 53.7795], [-1.565, 53.781], [-1.556, 53.782], [-1.545, 53.7815], [-1.53, 53.78], [-1.515, 53.779]]],
  ['Wellington Street', 'primary', [[-1.5475, 53.7967], [-1.552, 53.797], [-1.556, 53.7972], [-1.565, 53.7975]]],
  ['Kirkstall Road', 'primary', [[-1.5585, 53.7995], [-1.565, 53.801], [-1.573, 53.8028], [-1.58, 53.806], [-1.585, 53.81], [-1.5905, 53.8135], [-1.5965, 53.8165]]],
  ['Woodhouse Lane', 'primary', [[-1.544, 53.8015], [-1.548, 53.804], [-1.548, 53.806], [-1.552, 53.808], [-1.5545, 53.8105], [-1.5635, 53.8152]]],
  ['Headingley Lane', 'primary', [[-1.5635, 53.8152], [-1.57, 53.818], [-1.576, 53.8212]]],
  ["St Michael's Lane", 'tertiary', [[-1.576, 53.8212], [-1.5795, 53.8195], [-1.5821, 53.8176], [-1.584, 53.814], [-1.585, 53.81]]],
  ['The Headrow', 'secondary', [[-1.552, 53.7995], [-1.5485, 53.7999], [-1.548, 53.7999], [-1.5432, 53.7999], [-1.5405, 53.7998], [-1.537, 53.7995]]],
  ['Park Row', 'secondary', [[-1.548, 53.7999], [-1.5478, 53.7983], [-1.5475, 53.7967]]],
  ['Boar Lane', 'secondary', [[-1.5475, 53.7967], [-1.5475, 53.7962], [-1.5446, 53.796], [-1.5432, 53.796], [-1.541, 53.7959]]],
  ['Briggate', 'pedestrian', [[-1.5432, 53.7999], [-1.543, 53.7981], [-1.5432, 53.796]]],
  ['Lower Briggate', 'secondary', [[-1.5432, 53.796], [-1.5425, 53.7944], [-1.542, 53.793]]],
  ['Vicar Lane', 'secondary', [[-1.5405, 53.801], [-1.5405, 53.7998], [-1.541, 53.7959]]],
  ['Neville Street', 'secondary', [[-1.5475, 53.7962], [-1.5485, 53.794], [-1.5485, 53.7915]]],
  ['Water Lane', 'tertiary', [[-1.5485, 53.7915], [-1.556, 53.7905], [-1.556, 53.789], [-1.56, 53.789]]],
  ['Meadow Lane', 'primary', [[-1.542, 53.793], [-1.541, 53.79], [-1.5385, 53.787], [-1.531, 53.7845], [-1.53, 53.78]]],
  ['Crown Point Road', 'secondary', [[-1.541, 53.7959], [-1.5385, 53.796], [-1.537, 53.793], [-1.5385, 53.7898], [-1.541, 53.79]]],
  ['East Street', 'secondary', [[-1.537, 53.793], [-1.5335, 53.7925], [-1.5328, 53.7918]]],
  ['Merrion Way', 'tertiary', [[-1.544, 53.8015], [-1.5418, 53.8031], [-1.54, 53.8065]]],
  ['Great George Street', 'tertiary', [[-1.5485, 53.801], [-1.5521, 53.8017], [-1.556, 53.803]]],
  ['Calverley Street', 'tertiary', [[-1.5485, 53.7999], [-1.5485, 53.801], [-1.5485, 53.8017], [-1.549, 53.8041], [-1.548, 53.806]]],
  ['Eastgate', 'primary', [[-1.537, 53.7995], [-1.534, 53.8], [-1.531, 53.801]]],
  ['Beckett Street', 'secondary', [[-1.531, 53.801], [-1.526, 53.804], [-1.5205, 53.8078]]],
  ['York Road', 'primary', [[-1.532, 53.7965], [-1.526, 53.7975], [-1.52, 53.7985], [-1.51, 53.8]]],
  ['Kirkgate', 'tertiary', [[-1.541, 53.7959], [-1.5397, 53.7975], [-1.537, 53.7985], [-1.5363, 53.7966], [-1.532, 53.7965]]],
  ['Elland Road', 'primary', [[-1.56, 53.789], [-1.565, 53.784], [-1.5721, 53.7795], [-1.5721, 53.7778], [-1.5765, 53.7795]]],
  ['Armley Road', 'primary', [[-1.565, 53.7975], [-1.575, 53.7975], [-1.5835, 53.7975], [-1.595, 53.798]]],
  ['Clarendon Road', 'tertiary', [[-1.556, 53.803], [-1.557, 53.809], [-1.5635, 53.8125], [-1.5635, 53.8152]]],
  ['University Road', 'local', [[-1.552, 53.808], [-1.555, 53.8067], [-1.557, 53.809]]],
  ['Regent Street', 'local', [[-1.531, 53.801], [-1.525, 53.8015]]],
  ['Hunslet Road', 'secondary', [[-1.5385, 53.787], [-1.5335, 53.7925]]],
  ['Granary Wharf steps', 'steps', [[-1.5479, 53.7955], [-1.5495, 53.7944]]],
  ['Granary Wharf ramp', 'footway', [[-1.5495, 53.7944], [-1.5485, 53.794]]],
  ['Station concourse', 'pedestrian', [[-1.5475, 53.7962], [-1.5479, 53.7955]]],
  ['Millennium Square', 'pedestrian', [[-1.5485, 53.8017], [-1.5465, 53.802], [-1.544, 53.8015]]],
  ['Aire riverside path', 'footway', [[-1.5495, 53.7944], [-1.544, 53.7942], [-1.542, 53.793], [-1.537, 53.793], [-1.5335, 53.7925]]],
];

const ONEWAY = new Set<string>();

export function buildSchematicNetwork(): RawNetwork {
  const nodes: LonLat[] = [];
  const nodeFor = (p: LonLat) => {
    const found = nodes.findIndex((n) => distanceMetres(n, p) < 30);
    if (found >= 0) return found;
    nodes.push(p);
    return nodes.length - 1;
  };
  const names = [''];
  const edges: RawNetwork['edges'] = [];
  for (const [name, cls, points] of LINES) {
    if (!names.includes(name)) names.push(name);
    const classIndex = ROAD_CLASSES.indexOf(cls);
    const car = classIndex <= ROAD_CLASSES.indexOf('service') ? 1 : 0;
    for (let i = 1; i < points.length; i++) {
      const a = nodeFor(points[i - 1]);
      const b = nodeFor(points[i]);
      if (a === b) continue;
      edges.push([a, b, Math.round(distanceMetres(nodes[a], nodes[b]) * 10) / 10, classIndex, ONEWAY.has(name) ? 1 : 0, car as 0 | 1, names.indexOf(name), []]);
    }
  }
  return { attribution: 'Schematic street network (approximate)', classes: ROAD_CLASSES, names, nodes, edges };
}
