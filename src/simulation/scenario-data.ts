/** Synthetic coordinates and topology, deliberately independent of map services. */
export const DISTRICT_BLUEPRINTS = [
  { id: "northbank", name: "Northbank", x: 23, y: 23, population: 9400, elevation: 1 },
  { id: "old-town", name: "Old Town", x: 49, y: 19, population: 12600, elevation: 2 },
  { id: "civic-centre", name: "Civic Centre", x: 77, y: 29, population: 11300, elevation: 3 },
  { id: "west-end", name: "West End", x: 24, y: 59, population: 8600, elevation: 1 },
  { id: "east-market", name: "East Market", x: 75, y: 62, population: 10800, elevation: 2 },
  { id: "southbank", name: "Southbank", x: 49, y: 82, population: 7900, elevation: 1 },
] as const;

export const ROAD_BLUEPRINTS = [
  ["road-01", "River Avenue", "northbank", "old-town"],
  ["road-02", "Museum Street", "northbank", "old-town"],
  ["road-03", "West Embankment", "northbank", "west-end"],
  ["road-04", "Canal Road", "northbank", "west-end"],
  ["road-05", "Civic Boulevard", "old-town", "civic-centre"],
  ["road-06", "Library Lane", "old-town", "civic-centre"],
  ["road-07", "East Avenue", "civic-centre", "east-market"],
  ["road-08", "Hospital Way", "civic-centre", "east-market"],
  ["road-09", "West Connector", "west-end", "southbank"],
  ["road-10", "Harbour Road", "west-end", "southbank"],
  ["road-11", "South Connector", "east-market", "southbank"],
  ["road-12", "Market Road", "east-market", "southbank"],
  ["road-13", "Central Crossing", "west-end", "east-market"],
  ["road-14", "Old Town Link", "old-town", "west-end"],
  ["road-15", "Market Link", "old-town", "east-market"],
] as const;

/** Water travels through low-lying shared boundaries, not along every road. */
export const FLOOD_NEIGHBOURS: Readonly<Record<string, readonly string[]>> = {
  northbank: ["old-town", "west-end"],
  "old-town": ["northbank", "west-end", "east-market"],
  "civic-centre": ["east-market"],
  "west-end": ["northbank", "old-town", "southbank"],
  "east-market": ["old-town", "civic-centre", "southbank"],
  southbank: ["west-end", "east-market"],
};
