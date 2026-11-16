import pytest
from fastapi.testclient import TestClient

from ares.main import app


def test_health_and_reference_data():
    with TestClient(app) as client:
        assert client.get("/api/health").json() == {"status": "ok"}
        stops = client.get("/api/paradas")
        assert stops.status_code == 200
        assert len(stops.json()) == 3
        rems = client.get("/api/observaciones-rems")
        assert rems.status_code == 200
        assert "observaciones" in rems.json()


def test_terrain_contract():
    with TestClient(app) as client:
        response = client.get("/api/terreno")
        assert response.status_code == 200
        terrain = response.json()
        assert terrain["width"] == terrain["height"] == 200
        assert len(terrain["elevacion"]) == 200
        assert len(terrain["pendiente"]) == 200
        assert len(terrain["radiacion_proxy"]) == 200
        assert len(terrain["intransitable"]) == 200


def test_plan_route_and_evacuation_contracts():
    with TestClient(app) as client:
        route = client.post(
            "/api/calcular-ruta",
            json={"habitat": [55, 130], "waypoints": [[72, 112]], "tormenta_solar": False},
        )
        assert route.status_code == 200
        plan = route.json()
        assert plan["estado"] == "MISION_APROBADA"
        assert plan["viable"] is True
        assert len(plan["tramos"]) == 2
        evacuation_preview = plan["evacuacion_tormenta"]
        assert evacuation_preview["o2_restante_antes"] < 100
        assert evacuation_preview["o2_restante"] == pytest.approx(
            evacuation_preview["o2_restante_antes"] - evacuation_preview["o2_consumido_pct"],
            abs=0.01,
        )

        evacuation = client.post(
            "/api/calcular-evacuacion",
            json={"punto_alerta": [72, 112], "habitat": [55, 130], "o2_restante": 90},
        )
        assert evacuation.status_code == 200
        assert evacuation.json()["ruta"]


def test_out_of_bounds_coordinates_are_rejected():
    with TestClient(app) as client:
        response = client.post(
            "/api/calcular-ruta",
            json={"habitat": [-1, 0], "waypoints": [[72, 112]], "tormenta_solar": False},
        )
        assert response.status_code == 400


def test_storm_aborts_instead_of_approving_mission():
    with TestClient(app) as client:
        response = client.post(
            "/api/calcular-ruta",
            json={"habitat": [55, 130], "waypoints": [[72, 112]], "tormenta_solar": True},
        )
        assert response.status_code == 200
        plan = response.json()
        assert plan["estado"] == "ABORTADA_POR_SEGURIDAD"
        assert plan["viable"] is False


def test_mission_requires_between_one_and_twenty_waypoints():
    with TestClient(app) as client:
        empty = client.post(
            "/api/calcular-ruta",
            json={"habitat": [55, 130], "waypoints": [], "tormenta_solar": False},
        )
        excessive = client.post(
            "/api/calcular-ruta",
            json={
                "habitat": [55, 130],
                "waypoints": [[72, 112] for _ in range(21)],
                "tormenta_solar": False,
            },
        )
        assert empty.status_code == 422
        assert excessive.status_code == 422
