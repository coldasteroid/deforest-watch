import json
from pathlib import Path


def test_seed_aoi_marks_hasdeo_active():
    path = Path(__file__).resolve().parents[2] / "data" / "aoi" / "seed_aois.geojson"
    payload = json.loads(path.read_text(encoding="utf-8"))
    features = {feature["properties"]["slug"]: feature for feature in payload["features"]}
    assert features["hasdeo-pekb"]["properties"]["active"] is True
    assert "nepal-bhotekoshi-2026" not in features
