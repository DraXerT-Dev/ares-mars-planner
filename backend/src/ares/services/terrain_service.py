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
            region_dtm=self._settings.dtm_region,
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
        elevation = terrain["dem"]
        valid_elevation = elevation[np.isfinite(elevation)]
        if not valid_elevation.size:
            raise RuntimeError("El terreno cargado no contiene elevaciones válidas.")
        payload = {
            "width": int(terrain["dem"].shape[1]),
            "height": int(terrain["dem"].shape[0]),
            "resolucion_m": float(terrain["resolucion_m"]),
            "elevacion": np.nan_to_num(
                elevation,
                nan=float(np.median(valid_elevation)),
            ).round(2).tolist(),
            "pendiente": terrain["pendiente_deg"].round(2).tolist(),
            "radiacion_proxy": terrain["radiacion"].round(3).tolist(),
            "intransitable": terrain["intransitable"].tolist(),
            "advertencia": (
                "Datos visuales de demostración: las imágenes JPEG no son un DEM "
                "georreferenciado ni una medición local de radiación. Las métricas "
                "de ruta son simulaciones y no certifican seguridad de misión."
            ),
        }
        if "lat_max" in terrain:
            payload["geografia"] = {
                "lat_min": terrain["lat_min"],
                "lat_max": terrain["lat_max"],
                "lon_oeste": terrain["lon_oeste"],
                "lon_este": terrain["lon_este"],
            }
            payload["advertencia"] = (
                "Elevación y pendiente calculadas sobre el DTM estéreo HiRISE "
                "DTEEC_040770_1755_039280_1755_A01 (PDS, metros reales, ~1 m/px). "
                "Las observaciones RAD históricas se muestran sin interpolar: no "
                "forman un mapa local ni afectan el coste de ruta. "
                "Las métricas de ruta son simulaciones y no certifican seguridad de misión."
            )
        return payload
