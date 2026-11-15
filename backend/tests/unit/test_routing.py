import pytest

from ares.domain.routing import find_route_segment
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
