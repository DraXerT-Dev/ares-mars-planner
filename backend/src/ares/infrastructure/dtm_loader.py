"""Lector del DTM estéreo HiRISE (PDS3 .IMG, PC_REAL float32 little-endian).

A diferencia de las imágenes JPEG visuales, este producto contiene elevaciones
reales en metros sobre el Mars 2000 Datum (dataset PDS `MRO-M-HIRISE-5-DTM-V1.0`).
La pendiente se calcula sobre la rejilla nativa del DTM con la escala real
(metros/píxel del label), no sobre brillos reescalados.

Referencia del producto usado:
  DTEEC_040770_1755_039280_1755_A01 — "Gale Crater dunes and Curiosity rover",
  1,0118 m/píxel, equirectangular planetocéntrica, centro 137,39°E.
"""

import math
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

# Radio local esférico usado por el label (A=B=C=3396,19 km).
_MARS_RADIUS_M = 3396190.0
_SLOPE_CHUNK_ROWS = 256

KeywordMap = dict[str, str]


def _read_label_text(path: Path) -> str:
    """Lee el label PDS3 adjunto: texto ASCII antes de la línea END."""
    with path.open("rb") as source:
        raw = source.read(65536)
    text = raw.decode("ascii", errors="ignore")
    end = re.search(r"^END\s*$", text, flags=re.MULTILINE)
    return text[: end.start()] if end else text


def parse_pds3_label(path: str | Path) -> KeywordMap:
    """Extrae los pares `KEYWORD = valor` del label adjunto de un .IMG PDS3."""
    text = _read_label_text(Path(path))
    keywords: KeywordMap = {}
    for line in text.splitlines():
        line = re.sub(r"/\*.*?\*/", "", line).strip()
        match = re.match(r"^(\^?[A-Z_0-9]+)\s*=\s*(.+)$", line)
        if match:
            keywords[match.group(1)] = match.group(2).strip()
    return keywords


def _as_float(label: KeywordMap, key: str, default: float | None = None) -> float:
    raw = label.get(key)
    if raw is None:
        if default is None:
            raise KeyError(f"El label no contiene {key}.")
        return default
    raw = re.sub(r"<[^>]+>", "", raw).strip().strip('"')
    return float(raw)


def _as_int(label: KeywordMap, key: str) -> int:
    return int(_as_float(label, key))


@dataclass(frozen=True, slots=True)
class HiRiseDtm:
    """DTM HiRISE en memoria con georreferencia equirectangular planetocéntrica."""

    elevacion: np.ndarray  # float32, metros (NaN = sin dato válido)
    pendiente_deg: np.ndarray  # float32, grados, calculada a escala nativa
    lat_max: float
    lat_min: float
    lon_este: float
    lon_oeste: float
    escala_m_px: float
    lineas: int
    muestras: int

    def _pixel_de(self, lon: float, lat: float) -> tuple[float, float]:
        """Convierte (longitud Este, latitud planetocéntrica) a (linea, muestra)."""
        if not (self.lat_min <= lat <= self.lat_max and self.lon_oeste <= lon <= self.lon_este):
            raise ValueError(
                f"({lon}, {lat}) está fuera de la cobertura del DTM "
                f"lat [{self.lat_min}, {self.lat_max}], lon [{self.lon_oeste}, {self.lon_este}]."
            )
        linea = (self.lat_max - lat) / (self.lat_max - self.lat_min) * (self.lineas - 1)
        muestra = (lon - self.lon_oeste) / (self.lon_este - self.lon_oeste) * (self.muestras - 1)
        return linea, muestra

    def elevacion_en(self, lon: float, lat: float) -> float:
        """Elevación (m) en un punto geográfico; NaN si no hay dato válido."""
        linea, muestra = self._pixel_de(lon, lat)
        return float(self.elevacion[round(linea), round(muestra)])

    def muestrear(
        self,
        tamano: tuple[int, int],
        region: tuple[float, float, float, float] | None = None,
    ) -> dict[str, np.ndarray | float]:
        """Rejilla de la región a `tamano` (filas, columnas) con capas derivadas.

        `region` es (lat_min, lat_max, lon_min, lon_max); None usa toda la
        cobertura del DTM. La pendiente ya se calculó a escala nativa, por lo
        que el remuestreo solo reduce su resolución espacial.
        """
        if region is None:
            lat_min, lat_max = self.lat_min, self.lat_max
            lon_min, lon_max = self.lon_oeste, self.lon_este
        else:
            lat_min, lat_max, lon_min, lon_max = region

        alto, ancho = tamano
        if alto < 2 or ancho < 2:
            raise ValueError("La rejilla de salida debe tener al menos 2 filas y 2 columnas.")
        if not (lat_min < lat_max and lon_min < lon_max):
            raise ValueError("La región del DTM debe tener límites crecientes.")
        if (
            lat_min < self.lat_min
            or lat_max > self.lat_max
            or lon_min < self.lon_oeste
            or lon_max > self.lon_este
        ):
            raise ValueError("La región solicitada está fuera de la cobertura del DTM.")

        fila0 = round(
            (self.lat_max - lat_max) / (self.lat_max - self.lat_min) * (self.lineas - 1)
        )
        fila1 = round(
            (self.lat_max - lat_min) / (self.lat_max - self.lat_min) * (self.lineas - 1)
        )
        col0 = round(
            (lon_min - self.lon_oeste) / (self.lon_este - self.lon_oeste) * (self.muestras - 1)
        )
        col1 = round(
            (lon_max - self.lon_oeste) / (self.lon_este - self.lon_oeste) * (self.muestras - 1)
        )

        elev = self.elevacion[fila0 : fila1 + 1, col0 : col1 + 1]
        pendiente = self.pendiente_deg[fila0 : fila1 + 1, col0 : col1 + 1]
        valido = np.isfinite(elev)
        if not valido.any():
            raise ValueError("La región solicitada no contiene elevaciones válidas.")

        # cv2 no interpola NaN: se rellenan con la mediana válida y se
        # conservan como inválidas las celdas cuyo bloque de origen contiene
        # algún píxel sin dato.
        mediana = float(np.median(elev[valido])) if valido.any() else 0.0
        elev_relleno = np.where(valido, elev, mediana).astype(np.float32)
        dem_grid = cv2.resize(elev_relleno, (ancho, alto), interpolation=cv2.INTER_AREA)
        pendiente_grid = cv2.resize(
            np.where(valido, pendiente, 0.0).astype(np.float32), (ancho, alto),
            interpolation=cv2.INTER_AREA,
        )
        cobertura_valida = cv2.resize(
            valido.astype(np.float32), (ancho, alto), interpolation=cv2.INTER_AREA
        )
        valido_grid = cobertura_valida >= 1.0 - 1e-6

        dem_grid = dem_grid.astype(np.float64)
        pendiente_grid = pendiente_grid.astype(np.float64)
        dem_grid[~valido_grid] = np.nan
        pendiente_grid[~valido_grid] = np.nan

        lat_rad = np.radians((lat_min + lat_max) / 2.0)
        span_lat_m = np.radians(lat_max - lat_min) * _MARS_RADIUS_M
        span_lon_m = np.radians(lon_max - lon_min) * _MARS_RADIUS_M * np.cos(lat_rad)
        resolucion_m = (
            span_lat_m / (alto - 1) + span_lon_m / (ancho - 1)
        ) / 2.0

        return {
            "dem": dem_grid,
            "pendiente_deg": pendiente_grid,
            "valido": valido_grid,
            "resolucion_m": float(resolucion_m),
            "lat_max": float(lat_max),
            "lat_min": float(lat_min),
            "lon_este": float(lon_max),
            "lon_oeste": float(lon_min),
        }


@lru_cache(maxsize=4)
def _load_cached(
    ruta: str,
    region: tuple[float, float, float, float] | None,
) -> HiRiseDtm:
    path = Path(ruta)
    label = parse_pds3_label(path)

    lineas = _as_int(label, "LINES")
    muestras = _as_int(label, "LINE_SAMPLES")
    record_bytes = _as_int(label, "RECORD_BYTES")
    tipo = label.get("SAMPLE_TYPE", "")
    if tipo == "PC_REAL":
        dtype = "<f4"
    elif tipo in {"MSB_REAL", "SUN_REAL"}:
        dtype = ">f4"
    else:
        raise ValueError(f"SAMPLE_TYPE no soportado: {tipo}.")

    image_pointer = label.get("^IMAGE")
    if image_pointer is None:
        raise ValueError("El label no contiene el puntero ^IMAGE.")
    try:
        image_record = int(image_pointer)
    except ValueError as error:
        raise ValueError(f"Puntero ^IMAGE no soportado: {image_pointer}.") from error
    if image_record < 1:
        raise ValueError(f"Puntero ^IMAGE inválido: {image_record}.")

    image_offset = (image_record - 1) * record_bytes

    projection_type = label.get("MAP_PROJECTION_TYPE", "").strip('"')
    if projection_type != "EQUIRECTANGULAR":
        raise ValueError(f"MAP_PROJECTION_TYPE no soportada: {projection_type}.")
    center_lat = _as_float(label, "CENTER_LATITUDE")
    center_lon = _as_float(label, "CENTER_LONGITUDE")
    line_offset = _as_float(label, "LINE_PROJECTION_OFFSET")
    sample_offset = _as_float(label, "SAMPLE_PROJECTION_OFFSET")
    escala_m_px = _as_float(label, "MAP_SCALE")
    lat_step_deg = np.degrees(escala_m_px / _MARS_RADIUS_M)
    lat_max = center_lat + np.degrees((line_offset - 1.0) * escala_m_px / _MARS_RADIUS_M)
    lat_min = center_lat + np.degrees((line_offset - lineas) * escala_m_px / _MARS_RADIUS_M)
    longitude_scale = _MARS_RADIUS_M * np.cos(np.radians(center_lat))
    lon_step_deg = np.degrees(escala_m_px / longitude_scale)
    lon_oeste = center_lon + np.degrees((1.0 - sample_offset) * escala_m_px / longitude_scale)
    lon_este = center_lon + np.degrees((muestras - sample_offset) * escala_m_px / longitude_scale)

    fila0, fila1 = 0, lineas
    columna0, columna1 = 0, muestras
    if region is not None:
        region_lat_min, region_lat_max, region_lon_oeste, region_lon_este = region
        if not all(math.isfinite(value) for value in region):
            raise ValueError("La región del DTM debe contener coordenadas finitas.")
        if not (
            lat_min <= region_lat_min < region_lat_max <= lat_max
            and lon_oeste <= region_lon_oeste < region_lon_este <= lon_este
        ):
            raise ValueError("La región solicitada está fuera de la cobertura del DTM.")

        fila_inicio = (lat_max - region_lat_max) / (lat_max - lat_min) * (lineas - 1)
        fila_final = (lat_max - region_lat_min) / (lat_max - lat_min) * (lineas - 1)
        columna_inicio = (
            (region_lon_oeste - lon_oeste) / (lon_este - lon_oeste) * (muestras - 1)
        )
        columna_final = (
            (region_lon_este - lon_oeste) / (lon_este - lon_oeste) * (muestras - 1)
        )
        fila0 = max(0, math.floor(fila_inicio) - 1)
        fila1 = min(lineas, math.ceil(fila_final) + 2)
        columna0 = max(0, math.floor(columna_inicio) - 1)
        columna1 = min(muestras, math.ceil(columna_final) + 2)

        if record_bytes != muestras * np.dtype(dtype).itemsize:
            raise ValueError(
                f"{path.name} contiene bytes de relleno por fila; no se puede recortar por ventana."
            )
        source = np.memmap(
            path,
            dtype=dtype,
            mode="r",
            offset=image_offset,
            shape=(lineas, muestras),
        )
        elevacion = np.asarray(source[fila0:fila1, columna0:columna1], dtype=np.float32).copy()
        del source
    else:
        datos = np.fromfile(path, dtype=dtype, count=lineas * muestras, offset=image_offset)
        if datos.size != lineas * muestras:
            raise ValueError(f"{path.name} incompleto: {datos.size} de {lineas * muestras} valores.")
        elevacion = datos.reshape(lineas, muestras).astype(np.float32, copy=False)

    scaling_factor = _as_float(label, "SCALING_FACTOR", default=1.0)
    value_offset = _as_float(label, "OFFSET", default=0.0)
    if scaling_factor != 1.0 or value_offset != 0.0:
        elevacion = elevacion * np.float32(scaling_factor) + np.float32(value_offset)

    val_min = _as_float(label, "VALID_MINIMUM", default=float("nan"))
    val_max = _as_float(label, "VALID_MAXIMUM", default=float("nan"))

    valido = np.isfinite(elevacion)
    if np.isfinite(val_min) and np.isfinite(val_max):
        valido &= (elevacion >= val_min) & (elevacion <= val_max)
    elevacion[~valido] = np.nan

    # Pendiente en grados a escala nativa: gradiente de Sobel (m/m) con el
    # paso real en metros dado por MAP_SCALE. Una fila de solapamiento conserva
    # el vecindario Sobel 3x3 entre bloques sin crear arreglos temporales grandes.
    latitudes = lat_max - np.arange(fila0, fila1, dtype=np.float32) * np.float32(lat_step_deg)
    x_scale = escala_m_px * np.cos(np.radians(latitudes))
    pendiente = np.empty_like(elevacion)
    for inicio in range(0, elevacion.shape[0], _SLOPE_CHUNK_ROWS):
        fin = min(inicio + _SLOPE_CHUNK_ROWS, elevacion.shape[0])
        fuente_inicio = max(inicio - 1, 0)
        fuente_fin = min(fin + 1, elevacion.shape[0])
        fuente = elevacion[fuente_inicio:fuente_fin]

        gx = cv2.Sobel(fuente, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(fuente, cv2.CV_32F, 0, 1, ksize=3)
        inicio_local = inicio - fuente_inicio
        fin_local = inicio_local + fin - inicio
        gx = gx[inicio_local:fin_local]
        gy = gy[inicio_local:fin_local]

        gx /= 8.0 * x_scale[inicio:fin, None]
        gy /= 8.0 * escala_m_px
        np.hypot(gx, gy, out=gx)
        np.arctan(gx, out=gx)
        np.degrees(gx, out=gx)
        pendiente[inicio:fin] = gx

    pendiente[~valido] = np.nan

    if region is not None:
        lat_max -= fila0 * lat_step_deg
        lat_min = lat_max - (fila1 - fila0 - 1) * lat_step_deg
        lon_oeste += columna0 * lon_step_deg
        lon_este = lon_oeste + (columna1 - columna0 - 1) * lon_step_deg
        lineas = fila1 - fila0
        muestras = columna1 - columna0

    return HiRiseDtm(
        elevacion=elevacion,
        pendiente_deg=pendiente,
        lat_max=lat_max,
        lat_min=lat_min,
        lon_este=lon_este,
        lon_oeste=lon_oeste,
        escala_m_px=escala_m_px,
        lineas=lineas,
        muestras=muestras,
    )


def load_hirise_dtm(
    path: str | Path,
    region: tuple[float, float, float, float] | None = None,
) -> HiRiseDtm:
    """Carga un DTM completo o una ventana geográfica y calcula pendientes a escala nativa."""
    return _load_cached(str(path), region)
