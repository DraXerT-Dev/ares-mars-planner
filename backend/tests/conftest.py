"""
Fixtures compartidos para todos los tests.

Los tests de integración levantan la app completa con TestClient. Para que
funcionen en CI (donde el archivo DTM HiRISE no está disponible) se parchea
TerrainService.load() con un terreno sintético equivalente al fallback que ya
usa load_terrain_layers() cuando no hay DTM presente.
"""
import numpy as np
import pytest

from ares.services.terrain_service import TerrainService


def _make_synthetic_terrain(width: int = 200, height: int = 200) -> dict:
    """Crea el mismo terreno sintético que usa terrain_loader cuando no hay DTM."""
    import cv2

    y, x = np.ogrid[:height, :width]
    dem = (0.35 * y + 18 * np.sin(x / 18.0) * np.cos(y / 18.0)).astype(np.float64)

    obstacles = np.zeros((height, width), dtype=bool)
    obstacles[60:85, 70:95] = True
    obstacles[120:145, 110:130] = True

    radiation = np.clip(
        (dem - dem.min()) / ((dem.max() - dem.min()) + 1e-6), 0.1, 1.0
    )
    soil_friction = np.ones((height, width), dtype=np.float64)
    soil_friction[90:150, 40:100] = 1.4

    resolucion_m = 20.0
    gradient_x = cv2.Sobel(dem, cv2.CV_64F, 1, 0, ksize=3) / (8.0 * resolucion_m)
    gradient_y = cv2.Sobel(dem, cv2.CV_64F, 0, 1, ksize=3) / (8.0 * resolucion_m)
    slope_degrees = np.degrees(np.arctan(np.hypot(gradient_x, gradient_y)))

    border = np.zeros_like(slope_degrees, dtype=bool)
    border[0, :] = True
    border[-1, :] = True
    border[:, 0] = True
    border[:, -1] = True
    impassable = obstacles | (slope_degrees > 25.0) | border

    return {
        "dem": dem,
        "pendiente_deg": slope_degrees,
        "radiacion": radiation,
        "friccion_suelo": soil_friction,
        "intransitable": impassable,
        "resolucion_m": resolucion_m,
    }


@pytest.fixture(autouse=True)
def patch_terrain_load(monkeypatch):
    """Reemplaza TerrainService.load() con un terreno sintético en todos los tests."""
    terrain = _make_synthetic_terrain()

    def _fake_load(self: TerrainService) -> None:
        self._terrain = terrain

    monkeypatch.setattr(TerrainService, "load", _fake_load)
