"""Pruebas del lector de DTMs HiRISE PDS3 con un producto sintético."""

import cv2
import numpy as np
import pytest

from ares.infrastructure.dtm_loader import load_hirise_dtm, parse_pds3_label
from ares.infrastructure.terrain_loader import load_terrain_layers

LABEL_PLANTILLA = """PDS_VERSION_ID            = PDS3
RECORD_TYPE               = FIXED_LENGTH
RECORD_BYTES              = {record_bytes}
FILE_RECORDS              = {file_records}
^IMAGE                    = 2
DATA_SET_ID               = "MRO-M-HIRISE-5-DTM-V1.0"
PRODUCT_ID                = "DTEEC_TEST"
SAMPLE_TYPE               = PC_REAL
VALID_MINIMUM             = {val_min}
VALID_MAXIMUM             = {val_max}
OBJECT = IMAGE
  LINES            = {lineas}
  LINE_SAMPLES     = {muestras}
  SCALING_FACTOR   = 1.0
  OFFSET           = 0.0
END_OBJECT = IMAGE
OBJECT = IMAGE_MAP_PROJECTION
  MAP_PROJECTION_TYPE          = "EQUIRECTANGULAR"
  PROJECTION_LATITUDE_TYPE     = PLANETOCENTRIC
  CENTER_LATITUDE              = -4.58 <DEG>
  CENTER_LONGITUDE             = 137.36 <DEG>
  MAP_SCALE                    = {escala} <METERS/PIXEL>
  LINE_PROJECTION_OFFSET       = 1.0 <PIXEL>
  SAMPLE_PROJECTION_OFFSET     = 1.0 <PIXEL>
END_OBJECT = IMAGE_MAP_PROJECTION
END
"""


def _escribir_dtm_sintetico(ruta, elevacion: np.ndarray, escala: float = 1.0) -> None:
    lineas, muestras = elevacion.shape
    record_bytes = muestras * 4
    label = LABEL_PLANTILLA.format(
        record_bytes=record_bytes,
        file_records=lineas + 1,
        lineas=lineas,
        muestras=muestras,
        escala=escala,
        val_min=float(np.nanmin(elevacion) - 1.0),
        val_max=float(np.nanmax(elevacion) + 1.0),
    )
    label_bytes = label.encode("ascii")
    if len(label_bytes) > record_bytes:
        raise ValueError("El registro del label sintético debe caber antes de ^IMAGE.")
    ruta.write_bytes(label_bytes.ljust(record_bytes, b" ") + elevacion.astype("<f4").tobytes())


def _dtm_plano_con_rampa(tmp_path):
    # 40 líneas x 512 muestras: rampa de 100 m de norte a sur, plano en X.
    rampa = np.tile(np.linspace(0.0, 100.0, 40, dtype=np.float32)[:, None], (1, 512))
    ruta = tmp_path / "DTEEC_TEST.IMG"
    _escribir_dtm_sintetico(ruta, rampa, escala=1.0)
    return ruta, rampa


def test_parse_label_extrae_campos(tmp_path):
    ruta, _ = _dtm_plano_con_rampa(tmp_path)
    label = parse_pds3_label(ruta)
    assert label["PRODUCT_ID"] == '"DTEEC_TEST"'
    assert label["MAP_SCALE"] == "1.0 <METERS/PIXEL>"
    assert label["^IMAGE"] == "2"
    assert label["LINES"] == "40"
    assert label["LINE_SAMPLES"] == "512"


def test_carga_elevacion_y_pendiente(tmp_path):
    ruta, rampa = _dtm_plano_con_rampa(tmp_path)
    dtm = load_hirise_dtm(ruta)

    assert dtm.lineas == 40 and dtm.muestras == 512
    assert dtm.lat_max == pytest.approx(-4.58)
    assert dtm.lon_oeste == pytest.approx(137.36, abs=1e-8)
    # La rampa es de 100 m a lo largo de 40 líneas de 1 m: pendiente teórica
    # 100/(39*1.0) = 2.56 m/m -> 68.7 grados.
    pendiente_teorica = np.degrees(np.arctan(100.0 / 39.0))
    interior = dtm.pendiente_deg[1:-1, 1:-1]
    assert np.allclose(interior, pendiente_teorica, atol=0.5)
    assert dtm.elevacion[0, 15] == pytest.approx(rampa[0, 15])
    assert dtm.elevacion[39, 15] == pytest.approx(rampa[39, 15])


def test_pendiente_por_bloques_coincide_con_sobel_completo(tmp_path):
    lineas, muestras = 520, 512
    y, x = np.mgrid[:lineas, :muestras].astype(np.float32)
    elevacion = 0.3 * y + 5.0 * np.sin(x / 8.0) + 2.0 * np.cos(y / 11.0)
    ruta = tmp_path / "DTEEC_BLOQUES.IMG"
    _escribir_dtm_sintetico(ruta, elevacion)

    dtm = load_hirise_dtm(ruta)
    lat_step_deg = np.degrees(dtm.escala_m_px / 3396190.0)
    latitudes = dtm.lat_max - np.arange(dtm.lineas, dtype=np.float32) * np.float32(lat_step_deg)
    x_scale = dtm.escala_m_px * np.cos(np.radians(latitudes))
    gx = cv2.Sobel(dtm.elevacion, cv2.CV_32F, 1, 0, ksize=3) / (8.0 * x_scale[:, None])
    gy = cv2.Sobel(dtm.elevacion, cv2.CV_32F, 0, 1, ksize=3) / (8.0 * dtm.escala_m_px)
    pendiente_completa = np.degrees(np.arctan(np.hypot(gx, gy))).astype(np.float32)

    assert np.allclose(dtm.pendiente_deg, pendiente_completa, atol=1e-5)


def test_georreferencia_esquinas(tmp_path):
    ruta, rampa = _dtm_plano_con_rampa(tmp_path)
    dtm = load_hirise_dtm(ruta)

    # Esquina noroeste (línea 1, muestra 1) = lat_max, lon_oeste.
    assert dtm.elevacion_en(dtm.lon_oeste, dtm.lat_max) == pytest.approx(rampa[0, 0])
    # Esquina sureste = lat_min, lon_este.
    assert dtm.elevacion_en(dtm.lon_este, dtm.lat_min) == pytest.approx(rampa[39, 511])

    with pytest.raises(ValueError):
        dtm.elevacion_en(0.0, 0.0)


def test_valores_invalidos_se_marcan_como_nan(tmp_path):
    elevacion = np.full((20, 512), 50.0, dtype=np.float32)
    elevacion[5:10, 5:10] = np.nan  # hueco sin dato (p. ej. duna no correlacionada)
    ruta = tmp_path / "DTEEC_NAN.IMG"
    _escribir_dtm_sintetico(ruta, elevacion)
    dtm = load_hirise_dtm(ruta)
    assert np.isnan(dtm.elevacion[7, 7])
    assert dtm.elevacion[0, 0] == pytest.approx(50.0)
    rejilla = dtm.muestrear((10, 10))
    assert not rejilla["valido"].all()
    assert np.isnan(rejilla["pendiente_deg"][~rejilla["valido"]]).all()


def test_muestrear_region_calcula_resolucion(tmp_path):
    ruta, _ = _dtm_plano_con_rampa(tmp_path)
    dtm = load_hirise_dtm(ruta)
    rejilla = dtm.muestrear((200, 200))
    span_lat_m = np.radians(dtm.lat_max - dtm.lat_min) * 3396190.0
    span_lon_m = (
        np.radians(dtm.lon_este - dtm.lon_oeste)
        * 3396190.0
        * np.cos(np.radians((dtm.lat_max + dtm.lat_min) / 2.0))
    )
    expected_resolution = (span_lat_m / 199 + span_lon_m / 199) / 2.0
    assert rejilla["resolucion_m"] == pytest.approx(expected_resolution)
    assert rejilla["dem"].shape == (200, 200)


def test_terrain_loader_uses_georeferenced_dtm_and_uniform_radiation(tmp_path):
    elevacion = np.full((20, 512), -4400.0, dtype=np.float32)
    ruta = tmp_path / "DTEEC_FLAT.IMG"
    _escribir_dtm_sintetico(ruta, elevacion)
    dtm = load_hirise_dtm(ruta)
    region = (dtm.lat_min, dtm.lat_max, dtm.lon_oeste, dtm.lon_este)

    terrain = load_terrain_layers(
        ruta_dtm=str(ruta),
        tamano=(20, 20),
        region_dtm=region,
    )

    assert terrain["dem"].shape == (20, 20)
    assert terrain["lat_min"] == pytest.approx(dtm.lat_min)
    assert terrain["lon_este"] == pytest.approx(dtm.lon_este)
    assert np.allclose(terrain["radiacion"], 0.1)


def test_load_hirise_dtm_crops_region_before_calculating_slope(tmp_path):
    ruta, _ = _dtm_plano_con_rampa(tmp_path)
    full_dtm = load_hirise_dtm(ruta)
    row_step = (full_dtm.lat_max - full_dtm.lat_min) / (full_dtm.lineas - 1)
    col_step = (full_dtm.lon_este - full_dtm.lon_oeste) / (full_dtm.muestras - 1)
    region = (
        full_dtm.lat_max - 30.25 * row_step,
        full_dtm.lat_max - 10.25 * row_step,
        full_dtm.lon_oeste + 40.25 * col_step,
        full_dtm.lon_oeste + 470.25 * col_step,
    )

    cropped_dtm = load_hirise_dtm(ruta, region)

    assert cropped_dtm.lineas < full_dtm.lineas
    assert cropped_dtm.muestras < full_dtm.muestras
    full_grid = full_dtm.muestrear((12, 20), region)
    cropped_grid = cropped_dtm.muestrear((12, 20), region)
    assert np.allclose(cropped_grid["dem"], full_grid["dem"], atol=1e-4)
    assert np.allclose(cropped_grid["pendiente_deg"], full_grid["pendiente_deg"], atol=1e-4)
    assert np.array_equal(cropped_grid["valido"], full_grid["valido"])


def test_stride_subsamples_grid_but_keeps_geometric_slope(tmp_path):
    ruta, _ = _dtm_plano_con_rampa(tmp_path)
    full_dtm = load_hirise_dtm(ruta)
    sub_dtm = load_hirise_dtm(ruta, stride=4)

    # 40 líneas / 512 muestras con stride 4 -> 10 x 128, a 4 m por píxel.
    assert (sub_dtm.lineas, sub_dtm.muestras) == (10, 128)
    assert sub_dtm.escala_m_px == pytest.approx(full_dtm.escala_m_px * 4)
    assert sub_dtm.lat_max == pytest.approx(full_dtm.lat_max)

    # La rampa de 100 m sigue midiendo 68,7°: el paso efectivo compensa el
    # submuestreo, así que la pendiente no se degrada.
    pendiente_teorica = np.degrees(np.arctan(100.0 / 39.0))
    interior = sub_dtm.pendiente_deg[1:-1, 1:-1]
    assert np.allclose(interior, pendiente_teorica, atol=0.5)


def test_stride_region_covers_requested_bounds(tmp_path):
    ruta, _ = _dtm_plano_con_rampa(tmp_path)
    full_dtm = load_hirise_dtm(ruta)
    row_step = (full_dtm.lat_max - full_dtm.lat_min) / (full_dtm.lineas - 1)
    col_step = (full_dtm.lon_este - full_dtm.lon_oeste) / (full_dtm.muestras - 1)
    region = (
        full_dtm.lat_max - 35.5 * row_step,
        full_dtm.lat_max - 5.5 * row_step,
        full_dtm.lon_oeste + 50.5 * col_step,
        full_dtm.lon_oeste + 450.5 * col_step,
    )

    dtm = load_hirise_dtm(ruta, region, stride=4)
    assert dtm.lat_min <= region[0] + 1e-12
    assert dtm.lat_max >= region[1] - 1e-12
    assert dtm.lon_oeste <= region[2] + 1e-12
    assert dtm.lon_este >= region[3] - 1e-12

    rejilla = dtm.muestrear((20, 20), region)
    assert rejilla["dem"].shape == (20, 20)
    assert rejilla["valido"].all()


def test_stride_fuera_de_rango(tmp_path):
    ruta, _ = _dtm_plano_con_rampa(tmp_path)
    with pytest.raises(ValueError):
        load_hirise_dtm(ruta, stride=0)
    with pytest.raises(ValueError):
        load_hirise_dtm(ruta, stride=17)
