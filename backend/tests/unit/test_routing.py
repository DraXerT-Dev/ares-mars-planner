import pytest

from ares.domain.routing import find_route_segment, optimize_waypoint_order
from ares.infrastructure.terrain_loader import load_terrain_layers


def test_route_starts_and_finishes_at_requested_points():
    terrain = load_terrain_layers()
    result = find_route_segment((15, 15), (35, 40), terrain, 160.0)
    assert result is not None
    assert result["ruta"][0] == (15, 15)
    assert result["ruta"][-1] == (35, 40)
    assert result["distancia_m"] > 0


def test_impassable_destination_is_rejected():
    terrain = load_terrain_layers()
    with pytest.raises(ValueError):
        find_route_segment((15, 15), (65, 75), terrain, 160.0)


def test_optimize_waypoint_order_preserves_single_or_empty():
    assert optimize_waypoint_order((0, 0), []) == []
    assert optimize_waypoint_order((0, 0), [(10, 10)]) == [(10, 10)]


def test_optimize_waypoint_order_untangles_crossing():
    habitat = (0, 0)
    # Ruta cruzada con costo 14.14 + 10 + 14.14 + 10 = 48.28
    crossed = [(10, 10), (0, 10), (10, 0)]
    optimized = optimize_waypoint_order(habitat, crossed)
    # El orden óptimo debe ser el perímetro del cuadrilátero (costo 40)
    assert optimized in (
        [(10, 0), (10, 10), (0, 10)],
        [(0, 10), (10, 10), (10, 0)],
    )
