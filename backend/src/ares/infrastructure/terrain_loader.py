import logging
from pathlib import Path

import cv2
import numpy as np

from ares.domain.models import Terrain
from ares.infrastructure.dtm_loader import load_hirise_dtm

logger = logging.getLogger(__name__)

# Umbral de pendiente para marcar celda intransitable (coincide con el loader
# de imágenes de demostración).
_SLOPE_LIMIT_DEG = 25.0

# Submuestreo del DTM al leerlo. A 1,01 m/píxel nativo, stride=4 deja ~4 m de
# muestreo (más fino que las celdas de trabajo de ~20 m) y reduce el pico de
# memoria de ~1,2 GB a unos pocos MB, imprescindible en el plan free de Render.
_DTM_STRIDE = 4


def _load_terrain_from_dtm(
    ruta_dtm: str,
    tamano: tuple[int, int],
    region_dtm: tuple[float, float, float, float] | None,
) -> Terrain:
    """Capas del motor a partir del DTM HiRISE real (elevación en metros).

    Radiación: valor provisional uniforme. Las observaciones RAD descargadas se
    muestran como contexto temporal, pero no se interpolan ni cambian el coste
    espacial del A*.
    """
    dtm = load_hirise_dtm(ruta_dtm, region_dtm, _DTM_STRIDE)
    grids = dtm.muestrear(tamano, region_dtm)

    dem = grids["dem"]
    pendiente = grids["pendiente_deg"]
    valido = grids["valido"]

    borde = np.zeros_like(valido, dtype=bool)
    borde[0, :] = True
    borde[-1, :] = True
    borde[:, 0] = True
    borde[:, -1] = True

    pendiente_segura = np.where(np.isfinite(pendiente), pendiente, 90.0)
    intransitable = ~valido | (pendiente_segura > _SLOPE_LIMIT_DEG) | borde

    radiacion = np.full_like(dem, 0.1, dtype=np.float64)

    return {
        "dem": dem,
        "pendiente_deg": pendiente_segura,
        "radiacion": radiacion,
        "friccion_suelo": np.ones_like(dem),
        "intransitable": intransitable,
        "resolucion_m": float(grids["resolucion_m"]),
        "lat_max": float(grids["lat_max"]),
        "lat_min": float(grids["lat_min"]),
        "lon_este": float(grids["lon_este"]),
        "lon_oeste": float(grids["lon_oeste"]),
    }


def clean_nasa_overlay(image_bgr: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV)
    point_mask = cv2.inRange(hsv, (5, 180, 210), (22, 255, 255))
    line_mask = cv2.inRange(hsv, (0, 0, 235), (180, 55, 255))
    mask = cv2.bitwise_or(point_mask, line_mask)
    mask = cv2.dilate(mask, np.ones((5, 5), np.uint8), iterations=1)
    return cv2.inpaint(image_bgr, mask, 3, cv2.INPAINT_TELEA)


def _read_image(path: str) -> np.ndarray:
    image = cv2.imread(path)
    if image is None:
        raise FileNotFoundError(f"No se pudo abrir la imagen: {path}")
    return image


def load_terrain_layers(
    ruta_dtm: str | None = None,
    ruta_dem: str | None = None,
    ruta_optica: str | None = None,
    ruta_termica: str | None = None,
    ruta_geologica: str | None = None,
    resolucion_m: float = 20.0,
    tamano: tuple[int, int] = (200, 200),
    region_dtm: tuple[float, float, float, float] | None = None,
) -> Terrain:
    """Build the terrain matrices while preserving the prototype formulas.

    Si `ruta_dtm` apunta a un DTM HiRISE PDS3 existente, se usa elevación real
    en metros y pendientes calculadas a escala nativa; el resto de capas
    (JPEG visuales) se ignoran porque corresponden a otra zona sin alinear.
    """
    if ruta_dtm is not None and Path(ruta_dtm).is_file():
        try:
            return _load_terrain_from_dtm(ruta_dtm, tamano, region_dtm)
        except (KeyError, ValueError, OSError) as error:
            logger.warning("No se pudo cargar el DTM HiRISE (%s); usando terreno alternativo.", error)
    if ruta_dem is None:
        height, width = tamano
        y, x = np.ogrid[:height, :width]
        dem = (0.35 * y + 18 * np.sin(x / 18.0) * np.cos(y / 18.0)).astype(np.float64)
        obstacles = np.zeros((height, width), dtype=bool)
        obstacles[60:85, 70:95] = True
        obstacles[120:145, 110:130] = True
        radiation = np.clip((dem - dem.min()) / ((dem.max() - dem.min()) + 1e-6), 0.1, 1.0)
        soil_friction = np.ones((height, width), dtype=np.float64)
        soil_friction[90:150, 40:100] = 1.4
    else:
        dem_bgr = clean_nasa_overlay(_read_image(ruta_dem))
        dem_image = cv2.cvtColor(dem_bgr, cv2.COLOR_BGR2GRAY)
        dem_image = cv2.resize(dem_image, tamano)
        dem_image = cv2.GaussianBlur(dem_image, (7, 7), 0)
        dem = (dem_image.astype(np.float64) / 255.0) * 120.0

        if ruta_optica is None or ruta_termica is None:
            raise ValueError("Las capas óptica y térmica son obligatorias cuando se proporciona un DEM.")

        optical_bgr = clean_nasa_overlay(_read_image(ruta_optica))
        optical_image = cv2.cvtColor(optical_bgr, cv2.COLOR_BGR2GRAY)
        optical_image = cv2.resize(optical_image, tamano)
        rocks = cv2.adaptiveThreshold(
            optical_image, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 21, 25
        )
        obstacles = rocks > 0

        thermal_bgr = clean_nasa_overlay(_read_image(ruta_termica))
        thermal_image = cv2.cvtColor(thermal_bgr, cv2.COLOR_BGR2GRAY)
        thermal_image = cv2.resize(thermal_image, tamano)
        radiation = 0.1 + 0.9 * (thermal_image.astype(np.float64) / 255.0)

        if ruta_geologica is not None:
            geology_image = cv2.resize(_read_image(ruta_geologica), tamano)
            hsv = cv2.cvtColor(geology_image, cv2.COLOR_BGR2HSV)
            dust_mask = cv2.inRange(hsv, (15, 50, 50), (35, 255, 255))
            soil_friction = np.where(dust_mask > 0, 1.35, 1.0)
        else:
            soil_friction = np.where(thermal_image < 95, 1.35, 1.0)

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
