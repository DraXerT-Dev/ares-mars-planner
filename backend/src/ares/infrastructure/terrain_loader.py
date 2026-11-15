import cv2
import numpy as np

from ares.domain.models import Terrain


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
    ruta_dem: str | None = None,
    ruta_optica: str | None = None,
    ruta_termica: str | None = None,
    ruta_geologica: str | None = None,
    resolucion_m: float = 20.0,
    tamano: tuple[int, int] = (200, 200),
) -> Terrain:
    """Build the terrain matrices while preserving the prototype formulas."""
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
