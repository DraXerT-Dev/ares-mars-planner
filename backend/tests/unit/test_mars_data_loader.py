import json

import pytest

from ares.infrastructure.mars_data_loader import (
    load_curiosity_route,
    load_rad_dose_observations,
    load_rems_observations,
)


def _feature(longitude, latitude, sol):
    return {
        "type": "Feature",
        "properties": {"lon": longitude, "lat": latitude, "sol": sol},
        "geometry": {"type": "Point", "coordinates": [longitude, latitude, 0]},
    }


def test_curiosity_route_maps_points_and_breaks_outside_segments(tmp_path):
    path = tmp_path / "MSL_waypoints.json"
    path.write_text(
        json.dumps({
            "type": "FeatureCollection",
            "features": [
                _feature(20, 10, 1),
                _feature(30, 0, 2),
                _feature(31, 5, 3),
                _feature(21, 9, 4),
                _feature(22, 8, 5),
            ],
        }),
        encoding="utf-8",
    )

    route = load_curiosity_route(
        path,
        lat_min=0,
        lat_max=10,
        lon_west=20,
        lon_east=30,
        rows=11,
        columns=21,
    )

    assert route["waypoints_en_recorte"] == 4
    assert route["soles_en_recorte"] == [1, 5]
    assert route["segments"] == [
        [[0, 0], [10, 20]],
        [[1, 2], [2, 4]],
    ]


def test_curiosity_route_rejects_non_numeric_coordinates(tmp_path):
    path = tmp_path / "invalid.json"
    path.write_text(
        json.dumps({
            "type": "FeatureCollection",
            "features": [_feature("not-a-longitude", 1, 1)],
        }),
        encoding="utf-8",
    )

    with pytest.raises(ValueError, match="no numérica"):
        load_curiosity_route(
            path,
            lat_min=0,
            lat_max=10,
            lon_west=20,
            lon_east=30,
            rows=11,
            columns=21,
        )


def _write_rad_product(directory, observations):
    path = directory / "RAD_RDR_sample.TXT"
    text = ['[FILE]', 'START_SOL=001']
    pointers = []
    for index, (dose_b, dose_e, latitude, longitude) in enumerate(observations):
        text.extend([
            f"[OBSERVATION: {index:02d}]",
            f'START_OBS_UTC="2012-220 0{index}:00:00"',
            f"ROVER_LAT={latitude:.3f}",
            f"ROVER_LON={longitude:.3f}",
        ])
    raw = bytearray(("\n".join(text) + "\n").encode("ascii"))
    for index, (dose_b, dose_e, _, _) in enumerate(observations):
        for band, value in (("B", dose_b), ("E", dose_e)):
            offset = len(raw) + 1
            raw.extend(f"{value:7.3f}".encode("ascii"))
            raw.extend(b"\n")
            pointers.append((index, band, offset))
    path.write_bytes(raw)

    label = []
    for index, band, offset in pointers:
        name = f"OBS{index:03d}_TOT_DOSE_{band}_ELEMENT"
        label.extend([
            f'^{name} = ("RAD_RDR_sample.TXT", {offset} <BYTES>)',
            f"OBJECT = {name}",
            "  BYTES = 7",
            '  UNIT = "microGray / Hour"',
            f"END_OBJECT = {name}",
        ])
    (directory / "RAD_RDR_sample.LBL").write_text("\n".join(label), encoding="ascii")


def test_rad_loader_reports_medians_and_unlocated_observations(tmp_path):
    _write_rad_product(
        tmp_path,
        [
            (8, 6, 0, 0),
            (12, 10, 1, 2),
        ],
    )
    (tmp_path / "RAD_RDR_missing.LBL").write_text("PDS_VERSION_ID = PDS3\n", encoding="ascii")

    result = load_rad_dose_observations(tmp_path)

    assert len(result["observations"]) == 1
    observation = result["observations"][0]
    assert observation["sol"] == 1
    assert observation["utc"] == "2012-220 00:00:00"
    assert observation["dose_b_ugy_h"] == 10
    assert observation["dose_e_ugy_h"] == 8
    assert observation["ubicaciones_validas"] == 1
    assert result["omitted_products"] == [{
        "source": "RAD_RDR_missing.LBL",
        "reason": "El label no contiene campos TOT_DOSE_B/E.",
    }]


def test_rems_loader_parses_labels_and_seasons(tmp_path):
    label_content = (
        "PDS_VERSION_ID = PDS3\n"
        "PLANET_DAY_NUMBER = 250\n"
        'MSL:LOCAL_MEAN_SOLAR_TIME = "Sol-00250M14:20:00"\n'
        "SOLAR_LONGITUDE = 303.75\n"
        "FILE_RECORDS = 500\n"
        'PRODUCT_ID = "RME_SAMPLE"\n'
    )
    (tmp_path / "RME_TEST.LBL").write_text(label_content, encoding="ascii")

    res = load_rems_observations(tmp_path)
    assert len(res["observaciones"]) == 1
    obs = res["observaciones"][0]
    assert obs["sol"] == 250
    assert obs["estacion"] == "Verano austral"
    assert obs["solar_longitude_deg"] == 303.75
    assert obs["registros_adquisicion"] == 500
    assert obs["producto"] == "RME_SAMPLE"
