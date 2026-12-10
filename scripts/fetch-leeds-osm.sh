#!/usr/bin/env bash
# Downloads the West Yorkshire OpenStreetMap extract (ODbL, © OpenStreetMap contributors)
# from Geofabrik and builds CityZero's Leeds datasets from it.
#   Output: public/data/leeds/{buildings,context}.json and data/leeds/network.json
#   Needs:  curl, python3 and `pip install osmium`
# The raw extract (about 70 MB) stays in data/raw/, which is not committed.
set -euo pipefail
cd "$(dirname "$0")/.."
URL=${LEEDS_OSM_URL:-https://download.geofabrik.de/europe/united-kingdom/england/west-yorkshire-latest.osm.pbf}
PBF=data/raw/west-yorkshire-latest.osm.pbf
mkdir -p data/raw
if [ ! -s "$PBF" ]; then
  curl -fL --retry 4 --retry-delay 10 -o "$PBF.tmp" "$URL"
  mv "$PBF.tmp" "$PBF"
fi
python3 -I scripts/build-leeds-data.py
