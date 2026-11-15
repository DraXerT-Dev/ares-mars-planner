from ares.domain.mission import plan_eva_mission
from ares.infrastructure.terrain_loader import load_terrain_layers


def test_synthetic_terrain_contract():
    terrain = load_terrain_layers()
    assert terrain["dem"].shape == (200, 200)
    assert terrain["pendiente_deg"].shape == (200, 200)
    assert terrain["radiacion"].shape == (200, 200)
    assert terrain["friccion_suelo"].shape == (200, 200)
    assert terrain["intransitable"].shape == (200, 200)
    assert terrain["resolucion_m"] == 20.0


def test_normal_mission_regression():
    terrain = load_terrain_layers()
    habitat = (15, 15)
    result = plan_eva_mission(terrain, habitat, [(75, 120)], False)
    assert result["estado"] == "MISION_COMPLETADA"
    assert result["o2_final_pct"] == 4.37
    assert len(result["tramos"]) == 2
    assert [segment["distancia_m"] for segment in result["tramos"]] == [2597.1, 2597.1]
    assert result["tramos"][0]["ruta"][0] == habitat
    assert result["tramos"][-1]["ruta"][-1] == habitat


def test_storm_mission_regression():
    terrain = load_terrain_layers()
    habitat = (15, 15)
    result = plan_eva_mission(terrain, habitat, [(75, 120)], True)
    assert result["estado"] == "ABORTADA_POR_SEGURIDAD"
    assert result["o2_final_pct"] == 100.0
    assert result["tramos"][0]["ruta"] == [habitat]
