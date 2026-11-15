import numpy as np

from ares.config import Settings
from ares.domain.models import Coordinate, Terrain
from ares.infrastructure.terrain_loader import load_terrain_layers


class TerrainService:
    def __init__(self, settings: Settings):
        self._settings = settings
        self._terrain: Terrain | None = None

    @property
    def terrain(self) -> Terrain:
        if self._terrain is None:
            raise RuntimeError("El terreno todavía no está cargado.")
        return self._terrain

    def load(self) -> None:
        self._terrain = load_terrain_layers(
            **self._settings.terrain_paths,
            resolucion_m=self._settings.resolution_m,
            tamano=(self._settings.grid_width, self._settings.grid_height),
        )

    def nearest_safe_point(self, point: Coordinate) -> Coordinate:
        row, col = point
        impassable = self.terrain["intransitable"]
        if not impassable[row, col]:
            return point
        free_points = np.argwhere(~impassable)
        distances = np.hypot(free_points[:, 0] - row, free_points[:, 1] - col)
        best = free_points[np.argmin(distances)]
        return int(best[0]), int(best[1])

    def public_payload(self) -> dict:
        terrain = self.terrain
        return {
            "width": int(terrain["dem"].shape[1]),
            "height": int(terrain["dem"].shape[0]),
            "resolucion_m": float(terrain["resolucion_m"]),
            "elevacion": terrain["dem"].round(2).tolist(),
            "pendiente": terrain["pendiente_deg"].round(2).tolist(),
            "radiacion_proxy": terrain["radiacion"].round(3).tolist(),
            "intransitable": terrain["intransitable"].tolist(),
            "advertencia": (
                "Datos visuales de demostración: las imágenes JPEG no son un DEM "
                "georreferenciado ni una medición local de radiación. Las métricas "
                "de ruta son simulaciones y no certifican seguridad de misión."
            ),
        }
