import unittest
from shapely.geometry import box, mapping
from ingest import deduplicate_features


def feature(source_id, geometry, aliases=None):
    properties = {"source_id": source_id}
    if aliases:
        properties["duplicate_source_ids"] = aliases
    return {"type": "Feature", "id": source_id, "geometry": mapping(geometry), "properties": properties}


class ClippingDeduplicationTests(unittest.TestCase):
    def test_clip_can_create_duplicates_and_all_original_ids_survive(self):
        clip = box(0, 0, 1, 1)
        first = feature("osm/way/1", box(0, 0, 2, 1).intersection(clip), ["osm/way/0"])
        second = feature("osm/way/2", box(0, 0, 3, 1).intersection(clip), ["osm/relation/3"])
        result, count = deduplicate_features([second, first])
        self.assertEqual(count, 1)
        self.assertEqual(result[0]["id"], "osm/way/1")
        self.assertEqual(result[0]["properties"]["duplicate_source_ids"], ["osm/relation/3", "osm/way/0", "osm/way/2"])
        self.assertEqual(first["properties"]["duplicate_source_ids"], ["osm/way/0"])
        self.assertEqual(deduplicate_features([first, second]), (result, count))

    def test_distinct_geometries_survive(self):
        result, count = deduplicate_features([feature("osm/way/1", box(0, 0, 1, 1)), feature("osm/way/2", box(1, 0, 2, 1))])
        self.assertEqual(count, 0)
        self.assertEqual(len(result), 2)

    def test_deduplication_is_idempotent(self):
        source = feature("osm/way/1", box(0, 0, 1, 1))
        result, _ = deduplicate_features([source, feature("osm/way/2", box(0, 0, 1, 1))])
        self.assertEqual(deduplicate_features(result), (result, 0))


if __name__ == "__main__":
    unittest.main()
