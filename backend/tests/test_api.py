from fastapi.testclient import TestClient
from io import BytesIO
from PIL import Image

from deforestwatch.api.main import app


def test_system_routes_are_contract_shaped():
    client = TestClient(app)
    config = client.get("/api/config")
    assert config.status_code == 200
    assert {"ndvi_drop_threshold", "min_patch_ha", "model_version"} <= config.json().keys()

    health = client.get("/api/health")
    assert health.status_code == 200
    assert {"status", "db", "gee", "model"} <= health.json().keys()


def test_write_routes_require_api_key_before_database_access():
    client = TestClient(app)
    response = client.post("/api/aois", json={"name": "Test", "geometry": {"type": "Polygon", "coordinates": []}})
    assert response.status_code == 401


def test_aoi_slug_normalization_is_stable_in_route_source():
    import inspect
    from deforestwatch.api import main
    assert 're.sub(r"[^a-z0-9]+", "-", payload.name.lower()).strip("-")' in inspect.getsource(main.create_aoi)


def test_contract_route_inventory_is_present():
    routes = {(method, route.path) for route in app.routes for method in getattr(route, "methods", set()) if route.path.startswith("/api/")}
    expected = {
        ("GET", "/api/health"), ("GET", "/api/config"), ("GET", "/api/aois"),
        ("POST", "/api/aois"), ("GET", "/api/aois/{aoi_id}"), ("PATCH", "/api/aois/{aoi_id}"),
        ("DELETE", "/api/aois/{aoi_id}"), ("POST", "/api/aois/{aoi_id}/runs"),
        ("GET", "/api/runs"), ("GET", "/api/runs/latest"), ("GET", "/api/runs/{run_id}"),
        ("GET", "/api/runs/{run_id}/overlay.png"), ("GET", "/api/runs/{run_id}/ndvi.png"),
        ("GET", "/api/alerts"), ("GET", "/api/alerts.geojson"), ("GET", "/api/alerts/{alert_id}"),
        ("POST", "/api/alerts/{alert_id}/feedback"), ("POST", "/api/alerts/{alert_id}/resolve"),
        ("GET", "/api/alerts/export.csv"), ("GET", "/api/detections"),
        ("GET", "/api/subscribers"), ("POST", "/api/subscribers"),
        ("PATCH", "/api/subscribers/{subscriber_id}"), ("DELETE", "/api/subscribers/{subscriber_id}"),
        ("GET", "/api/metrics/sdg"), ("GET", "/api/metrics/timeseries"), ("GET", "/api/models"),
    }
    assert expected <= routes


def test_compare_route_returns_overlay_urls():
    client = TestClient(app)
    before = BytesIO(); Image.new("RGB", (12, 12), (20, 80, 20)).save(before, format="PNG")
    after = BytesIO(); Image.new("RGB", (12, 12), (90, 30, 20)).save(after, format="PNG")
    response = client.post("/api/compare", files={"before": ("before.png", before.getvalue(), "image/png"), "after": ("after.png", after.getvalue(), "image/png")}, data={"threshold": "0.2", "min_pixels": "4", "pixel_size_m": "10"})
    assert response.status_code == 200
    body = response.json()
    assert body["overlay_url"].startswith("/api/compare/")
    assert client.get(body["overlay_url"]).headers["content-type"] == "image/png"


def test_csv_export_quotes_fields_that_contain_separators():
    """An AOI name with a comma must not shift the row's later columns.

    The export previously hand-joined values with ",", so a region named
    "Hasdeo Aranya, PEKB" produced a 15-column row whose tier, status and
    area all read one position to the right of their header.
    """
    import csv as csv_module
    from io import StringIO as _StringIO
    from deforestwatch.api.main import CSV_COLUMNS, alerts_to_csv

    item = {
        "id": "a1", "aoi_name": 'Hasdeo Aranya, "PEKB" block', "tier": "critical",
        "status": "new", "area_ha": 87.6, "confidence": 0.91, "ndvi_drop_mean": 0.42,
        "centroid": {"lat": 22.84, "lon": 82.81}, "detected_at": "2026-11-15T00:00:00+00:00",
        "run_id": "r1", "times_seen": 2, "deliveries": {"sms": 3, "email": 4},
    }
    rows = list(csv_module.reader(_StringIO(alerts_to_csv([item]))))
    assert rows[0] == CSV_COLUMNS
    assert len(rows[1]) == len(CSV_COLUMNS)
    assert rows[1][1] == 'Hasdeo Aranya, "PEKB" block'
    assert rows[1][2] == "critical"
    assert rows[1][4] == "87.6"


def test_csv_export_accepts_the_same_filters_as_the_alert_list():
    """The export must narrow to what the filter bar selects.

    It previously took no query parameters at all and dumped every alert, so
    the downloaded file never matched the filtered table it came from.
    """
    schema = app.openapi()["paths"]["/api/alerts/export.csv"]["get"]
    names = {parameter["name"] for parameter in schema.get("parameters", [])}
    assert {"aoi_id", "tier", "status", "since", "until", "search", "sort", "order"} <= names


def test_literal_alert_routes_are_declared_before_the_uuid_route():
    """`/api/alerts/export.csv` must not be swallowed by `/api/alerts/{alert_id}`.

    FastAPI matches routes in declaration order, so a parameterised path
    declared first captures "export.csv" as an alert id and answers 422. The
    CSV export silently stopped working that way, with no error anywhere but
    the client's status code.
    """
    paths = [route.path for route in app.routes if getattr(route, "path", "").startswith("/api/alerts")]
    assert "/api/alerts/export.csv" in paths and "/api/alerts/{alert_id}" in paths
    assert paths.index("/api/alerts/export.csv") < paths.index("/api/alerts/{alert_id}")
