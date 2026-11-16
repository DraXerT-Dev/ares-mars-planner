import json
import math
import re
import statistics
from pathlib import Path

_RAD_POINTER = re.compile(
    r'^\s*\^OBS(\d+)_TOT_DOSE_([BE])_ELEMENT\s*=\s*\(\s*"([^"]+)"\s*,\s*(\d+)',
    re.MULTILINE,
)


def load_curiosity_route(
    path: str | Path,
    *,
    lat_min: float,
    lat_max: float,
    lon_west: float,
    lon_east: float,
    rows: int,
    columns: int,
) -> dict:
    """Project the ordered NASA waypoint features into the configured terrain grid."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise TypeError("El GeoJSON de Curiosity debe ser un objeto FeatureCollection.")
    features = data.get("features")
    if data.get("type") != "FeatureCollection" or not isinstance(features, list):
        raise ValueError("El GeoJSON de Curiosity debe ser un FeatureCollection.")

    segments: list[list[list[int]]] = []
    current: list[list[int]] = []
    in_bounds = 0
    sols: list[int] = []

    for feature in features:
        if not isinstance(feature, dict):
            raise TypeError("El GeoJSON contiene un waypoint no válido.")
        geometry = feature.get("geometry", {})
        properties = feature.get("properties", {})
        if not isinstance(geometry, dict) or not isinstance(properties, dict):
            raise TypeError("El GeoJSON contiene geometría o propiedades no válidas.")
        coordinates = geometry.get("coordinates", [])
        if not isinstance(coordinates, list):
            raise TypeError("El GeoJSON contiene coordenadas no válidas.")
        longitude = properties.get("lon")
        latitude = properties.get("lat")
        if longitude is None or latitude is None:
            if geometry.get("type") != "Point" or len(coordinates) < 2:
                raise ValueError("El GeoJSON contiene un waypoint sin coordenadas válidas.")
            longitude, latitude = coordinates[:2]

        try:
            longitude = float(longitude)
            latitude = float(latitude)
        except (TypeError, ValueError) as error:
            raise ValueError("El GeoJSON contiene longitud o latitud no numérica.") from error
        if not (math.isfinite(longitude) and math.isfinite(latitude)):
            raise ValueError("El GeoJSON contiene una coordenada no finita.")

        if lat_min <= latitude <= lat_max and lon_west <= longitude <= lon_east:
            row = round((lat_max - latitude) / (lat_max - lat_min) * (rows - 1))
            column = round((longitude - lon_west) / (lon_east - lon_west) * (columns - 1))
            current.append([row, column])
            in_bounds += 1
            sol = properties.get("sol")
            if sol is not None:
                sols.append(int(sol))
        elif current:
            segments.append(current)
            current = []

    if current:
        segments.append(current)

    return {
        "source": Path(path).name,
        "waypoints_total": len(features),
        "waypoints_en_recorte": in_bounds,
        "soles_en_recorte": [min(sols), max(sols)] if sols else None,
        "segments": segments,
        "advertencia": (
            "Recorrido histórico del rover, no una ruta recomendada para una EVA humana."
        ),
    }


def _field(block: str, name: str) -> str | None:
    match = re.search(rf"^\s*{re.escape(name)}\s*=\s*(.*?)\s*$", block, re.MULTILINE)
    return match.group(1).strip().strip('"') if match else None


def _dose_element_metadata(label: str, observation: str, band: str) -> tuple[int, str]:
    element = re.search(
        rf"OBJECT\s*=\s*OBS{observation}_TOT_DOSE_{band}_ELEMENT\b(.*?)"
        rf"END_OBJECT\s*=\s*OBS{observation}_TOT_DOSE_{band}_ELEMENT",
        label,
        re.DOTALL,
    )
    if not element:
        raise ValueError(f"El label RAD no define TOT_DOSE_{band} para OBS{observation}.")
    byte_count = _field(element.group(1), "BYTES")
    unit = _field(element.group(1), "UNIT")
    if byte_count is None or unit is None:
        raise ValueError(f"El label RAD no declara BYTES y UNIT para TOT_DOSE_{band}.")
    if unit.lower().replace(" ", "") != "microgray/hour":
        raise ValueError(f"Unidad RAD no soportada para TOT_DOSE_{band}: {unit}.")
    return int(byte_count), unit


def _read_rad_index(path: Path) -> tuple[int | None, str | None, set[int], int]:
    start_sol = None
    first_utc = None
    observation_ids: set[int] = set()
    valid_locations = 0
    current_id = None
    current_fields: dict[str, str] = {}

    def finish_observation() -> None:
        nonlocal valid_locations
        if current_id is None:
            return
        observation_ids.add(current_id)
        latitude = current_fields.get("ROVER_LAT")
        longitude = current_fields.get("ROVER_LON")
        if latitude is None or longitude is None:
            return
        try:
            latitude_value = float(latitude)
            longitude_value = float(longitude)
        except ValueError as error:
            raise ValueError(f"Coordenadas RAD no numéricas en {path.name}.") from error
        if (
            math.isfinite(latitude_value)
            and math.isfinite(longitude_value)
            and -90 <= latitude_value <= 90
            and -360 <= longitude_value <= 360
            and latitude_value != 0
            and longitude_value != 0
        ):
            valid_locations += 1

    with path.open(encoding="ascii", errors="replace") as source:
        for line in source:
            line = line.strip()
            if line.startswith("[OBSERVATION:"):
                finish_observation()
                match = re.match(r"\[OBSERVATION:\s*(\d+)\]", line)
                if not match:
                    raise ValueError(f"Bloque de observación RAD no válido en {path.name}.")
                current_id = int(match.group(1))
                current_fields = {}
                continue
            if "=" not in line:
                continue
            key, value = (part.strip() for part in line.split("=", 1))
            value = value.strip().strip('"')
            if current_id is None and key == "START_SOL":
                try:
                    start_sol = int(value)
                except ValueError as error:
                    raise ValueError(f"START_SOL no válido en {path.name}.") from error
            elif current_id is not None and key in {"START_OBS_UTC", "ROVER_LAT", "ROVER_LON"}:
                current_fields[key] = value
                if first_utc is None and key == "START_OBS_UTC":
                    first_utc = value
        finish_observation()

    return start_sol, first_utc or None, observation_ids, valid_locations


def load_rad_dose_observations(directory: str | Path) -> dict:
    """Summarize labeled RAD total-dose B/E measurements without spatial interpolation."""
    directory = Path(directory)
    labels = sorted(directory.glob("RAD_RDR_*.LBL"))
    if not labels:
        raise FileNotFoundError(f"No se encontraron labels RAD en {directory}.")

    observations: list[dict] = []
    omitted: list[dict[str, str]] = []

    for label_path in labels:
        label = label_path.read_text(encoding="ascii", errors="replace")
        text_path = label_path.with_suffix(".TXT")
        pointers: dict[tuple[int, str], tuple[str, int]] = {}
        for match in _RAD_POINTER.finditer(label):
            observation, band, filename, byte_offset = match.groups()
            pointers[(int(observation), band)] = (filename, int(byte_offset))

        if not pointers:
            omitted.append({
                "source": label_path.name,
                "reason": "El label no contiene campos TOT_DOSE_B/E.",
            })
            continue

        if not text_path.is_file():
            raise FileNotFoundError(f"Falta el producto RAD {text_path}.")
        start_sol, first_utc, observation_ids, valid_locations = _read_rad_index(text_path)
        values: dict[str, list[float]] = {"B": [], "E": []}
        units: set[str] = set()
        with text_path.open("rb") as source:
            for (observation, band), (filename, byte_offset) in pointers.items():
                if observation not in observation_ids:
                    continue
                if Path(filename).name != filename or filename != text_path.name:
                    raise ValueError(f"Nombre de archivo RAD no válido en {label_path.name}.")
                observation_id = f"{observation:03d}"
                byte_count, unit = _dose_element_metadata(label, observation_id, band)
                units.add(unit)
                source.seek(byte_offset - 1)
                raw_value = source.read(byte_count).decode("ascii", errors="replace").strip()
                try:
                    value = float(raw_value)
                except ValueError:
                    continue
                if math.isfinite(value) and value >= 0:
                    values[band].append(value)

        if not values["B"] or not values["E"]:
            omitted.append({
                "source": label_path.name,
                "reason": "No hay mediciones válidas para ambos canales de dosis.",
            })
            continue
        if len(units) != 1:
            raise ValueError(f"Unidades RAD ausentes o inconsistentes en {label_path.name}.")

        observations.append({
            "sol": start_sol,
            "utc": first_utc,
            "dose_b_ugy_h": round(statistics.median(values["B"]), 4),
            "dose_e_ugy_h": round(statistics.median(values["E"]), 4),
            "mediciones_b": len(values["B"]),
            "mediciones_e": len(values["E"]),
            "ubicaciones_validas": valid_locations,
            "source": text_path.name,
        })

    observations.sort(key=lambda item: item["sol"] or -1)
    return {
        "observations": observations,
        "omitted_products": omitted,
        "unit": "microGray / Hour",
        "advertencia": (
            "Se muestra la mediana de las observaciones del producto por canal; "
            "no es un mapa ni se incorpora al coste de ruta."
        ),
    }


def _martian_season(solar_longitude_deg: float) -> str:
    """Calcula la estación marciana en el cráter Gale (hemisferio sur, ~4.6°S)."""
    ls = solar_longitude_deg % 360.0
    if 0 <= ls < 90:
        return "Otoño austral"
    if 90 <= ls < 180:
        return "Invierno austral"
    if 180 <= ls < 270:
        return "Primavera austral"
    return "Verano austral"


def load_rems_observations(directory: str | Path) -> dict:
    """Resume los registros disponibles de la estación meteorológica REMS de Curiosity."""
    directory = Path(directory)
    labels = sorted(directory.glob("*.LBL"))
    if not labels:
        raise FileNotFoundError(f"No se encontraron labels REMS en {directory}.")

    records: list[dict] = []
    for label_path in labels:
        text = label_path.read_text(encoding="ascii", errors="replace")
        sol_match = re.search(r"^\s*PLANET_DAY_NUMBER\s*=\s*(\d+)", text, re.MULTILINE)
        if not sol_match:
            continue
        sol = int(sol_match.group(1))

        ls_match = re.search(r"^\s*SOLAR_LONGITUDE\s*=\s*([0-9.]+)", text, re.MULTILINE)
        ls = float(ls_match.group(1)) if ls_match else 0.0

        lmst_match = re.search(r'^\s*MSL:LOCAL_MEAN_SOLAR_TIME\s*=\s*"([^"]+)"', text, re.MULTILINE)
        lmst = lmst_match.group(1) if lmst_match else None

        records_match = re.search(r"^\s*FILE_RECORDS\s*=\s*(\d+)", text, re.MULTILINE)
        num_records = int(records_match.group(1)) if records_match else 0

        prod_match = re.search(r'^\s*PRODUCT_ID\s*=\s*"([^"]+)"', text, re.MULTILINE)
        prod_id = prod_match.group(1) if prod_match else label_path.stem

        records.append({
            "sol": sol,
            "estacion": _martian_season(ls),
            "solar_longitude_deg": round(ls, 2),
            "hora_solar_local": lmst,
            "registros_adquisicion": num_records,
            "producto": prod_id,
            "archivo": label_path.name,
        })

    records.sort(key=lambda item: item["sol"])
    return {
        "instrumento": "REMS (Rover Environmental Monitoring Station)",
        "fuente": "NASA Planetary Data System (PDS) / Mars Science Laboratory",
        "observaciones": records,
        "advertencia": (
            "Datos de telemetría ambiental del rover Curiosity en Gale. "
            "Corresponden a adquisiciones EDR de demostración para contextualizar "
            "el ciclo temporal y estacional marciano."
        ),
    }
