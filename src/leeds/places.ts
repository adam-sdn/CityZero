import type { LonLat } from './geo';

export type PlaceKind =
  | 'station' | 'hospital' | 'campus' | 'stadium' | 'venue' | 'retail'
  | 'civic' | 'neighbourhood' | 'park-and-ride' | 'landmark';

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  at: LonLat;
  /** Lower-case alternative names used to resolve typed requests. */
  aliases: string[];
}

/** Named Leeds places. Positions are approximate centroids for a planning model, not surveyed points. */
export const PLACES: readonly Place[] = [
  { id: 'leeds-station', name: 'Leeds Station', kind: 'station', at: [-1.5479, 53.7955], aliases: ['station', 'train station', 'railway station', 'leeds train station'] },
  { id: 'bus-station', name: 'Leeds Bus Station', kind: 'station', at: [-1.5363, 53.7966], aliases: ['bus station', 'coach station'] },
  { id: 'lgi', name: 'Leeds General Infirmary', kind: 'hospital', at: [-1.5521, 53.8017], aliases: ['lgi', 'general infirmary', 'infirmary'] },
  { id: 'st-james', name: "St James's University Hospital", kind: 'hospital', at: [-1.5205, 53.8078], aliases: ['st james', "st james's", 'jimmys', "jimmy's", 'st james hospital'] },
  { id: 'uni-leeds', name: 'University of Leeds', kind: 'campus', at: [-1.555, 53.8067], aliases: ['university of leeds', 'leeds uni', 'uni', 'university', 'parkinson building'] },
  { id: 'beckett-city', name: 'Leeds Beckett City Campus', kind: 'campus', at: [-1.549, 53.8041], aliases: ['leeds beckett', 'beckett', 'city campus', 'leeds beckett university'] },
  { id: 'headingley-stadium', name: 'Headingley Stadium', kind: 'stadium', at: [-1.5821, 53.8176], aliases: ['headingley', 'headingley stadium', 'cricket ground', 'rhinos'] },
  { id: 'elland-road', name: 'Elland Road', kind: 'stadium', at: [-1.5721, 53.7778], aliases: ['elland road', 'leeds united', 'football ground', 'the stadium'] },
  { id: 'arena', name: 'First Direct Arena', kind: 'venue', at: [-1.5418, 53.8031], aliases: ['arena', 'first direct arena', 'leeds arena'] },
  { id: 'millennium-square', name: 'Millennium Square', kind: 'civic', at: [-1.5485, 53.8017], aliases: ['millennium square', 'civic hall', 'christmas market'] },
  { id: 'kirkgate-market', name: 'Kirkgate Market', kind: 'retail', at: [-1.5397, 53.7975], aliases: ['kirkgate', 'kirkgate market', 'market'] },
  { id: 'trinity', name: 'Trinity Leeds', kind: 'retail', at: [-1.5446, 53.7962], aliases: ['trinity', 'trinity leeds', 'shopping centre'] },
  { id: 'briggate', name: 'Briggate', kind: 'retail', at: [-1.543, 53.7981], aliases: ['briggate', 'city centre', 'town centre', 'leeds city centre'] },
  { id: 'royal-armouries', name: 'Royal Armouries & Leeds Dock', kind: 'landmark', at: [-1.5328, 53.7918], aliases: ['royal armouries', 'leeds dock', 'armouries', 'the dock'] },
  { id: 'holbeck', name: 'Holbeck', kind: 'neighbourhood', at: [-1.556, 53.789], aliases: ['holbeck', 'holbeck urban village'] },
  { id: 'hunslet', name: 'Hunslet', kind: 'neighbourhood', at: [-1.531, 53.7845], aliases: ['hunslet'] },
  { id: 'kirkstall-road', name: 'Kirkstall Road', kind: 'neighbourhood', at: [-1.573, 53.8028], aliases: ['kirkstall road', 'cardigan fields', 'burley'] },
  { id: 'kirkstall', name: 'Kirkstall', kind: 'neighbourhood', at: [-1.5965, 53.8165], aliases: ['kirkstall', 'kirkstall bridge'] },
  { id: 'hyde-park', name: 'Hyde Park & Woodhouse Moor', kind: 'neighbourhood', at: [-1.5635, 53.8125], aliases: ['hyde park', 'woodhouse', 'woodhouse moor'] },
  { id: 'headingley-village', name: 'Headingley', kind: 'neighbourhood', at: [-1.578, 53.8195], aliases: ['headingley village', 'otley road'] },
  { id: 'armley', name: 'Armley', kind: 'neighbourhood', at: [-1.5835, 53.7975], aliases: ['armley'] },
  { id: 'burmantofts', name: 'Burmantofts', kind: 'neighbourhood', at: [-1.525, 53.8015], aliases: ['burmantofts', 'mabgate'] },
  { id: 'crown-point', name: 'Crown Point', kind: 'retail', at: [-1.5385, 53.7898], aliases: ['crown point', 'crown point retail park'] },
  { id: 'elland-road-pr', name: 'Elland Road Park & Ride', kind: 'park-and-ride', at: [-1.5765, 53.7795], aliases: ['elland road park and ride', 'park and ride', 'park & ride'] },
];

const byId = new Map(PLACES.map((place) => [place.id, place]));

export function getPlace(id: string): Place | undefined {
  return byId.get(id);
}

/** Resolves free text to a known place: exact id, exact name, then longest alias contained in the text. */
export function resolvePlace(text: string): Place | undefined {
  const query = text.trim().toLowerCase().replace(/[’]/g, "'");
  if (!query) return undefined;
  const exact = byId.get(query) ?? PLACES.find((place) => place.name.toLowerCase() === query || place.aliases.includes(query));
  if (exact) return exact;
  let best: { place: Place; length: number } | undefined;
  for (const place of PLACES) {
    for (const alias of [place.name.toLowerCase(), ...place.aliases]) {
      if (new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`).test(query) && (!best || alias.length > best.length)) {
        best = { place, length: alias.length };
      }
    }
  }
  return best?.place;
}

/** Approximate course of the River Aire through the study area, west to east. */
export const RIVER_AIRE: readonly LonLat[] = [
  [-1.6066, 53.8203], [-1.5985, 53.8172], [-1.5905, 53.8118], [-1.5832, 53.8068], [-1.5765, 53.8037],
  [-1.5705, 53.8013], [-1.5642, 53.7988], [-1.5585, 53.7962], [-1.5525, 53.7950], [-1.5478, 53.7948],
  [-1.5440, 53.7945], [-1.5405, 53.7940], [-1.5372, 53.7930], [-1.5340, 53.7918], [-1.5290, 53.7905],
  [-1.5220, 53.7893], [-1.5120, 53.7880],
];

/** Approximate course of the Leeds & Liverpool Canal, joining the Aire near the station. */
export const LEEDS_LIVERPOOL_CANAL: readonly LonLat[] = [
  [-1.6000, 53.8120], [-1.5900, 53.8060], [-1.5800, 53.8005], [-1.5700, 53.7975], [-1.5600, 53.7952], [-1.5505, 53.7944],
];
