from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from ares.api.dependencies import get_mission_service, get_terrain_service
from ares.api.schemas import EvacuationRequest, RouteRequest
from ares.config import settings
from ares.infrastructure.mars_data_loader import (
    load_curiosity_route,
    load_rad_dose_observations,
    load_rems_observations,
)
from ares.services.mission_service import MissionService
from ares.services.terrain_service import TerrainService

router = APIRouter(prefix="/api")
TerrainDependency = Annotated[TerrainService, Depends(get_terrain_service)]
MissionDependency = Annotated[MissionService, Depends(get_mission_service)]


SCIENCE_STOPS = [
    {"id": "estratos", "nombre": "Afloramiento estratificado", "tipo": "Sedimentología",
     "posicion": [72, 112], "descripcion": "Las capas sedimentarias de Gale conservan indicios de antiguos ambientes con agua."},
    {"id": "arcillas", "nombre": "Zona de minerales arcillosos", "tipo": "Mineralogía",
     "posicion": [119, 83], "descripcion": "Los minerales arcillosos identificados en el entorno de Aeolis Mons son compatibles con alteración por agua."},
    {"id": "dunas", "nombre": "Terreno de dunas", "tipo": "Procesos eólicos",
     "posicion": [157, 145], "descripcion": "Las dunas de Gale permiten estudiar arena activa y transporte de sedimentos por el viento."},
]


def _validate_coordinate(point, name: str, terrain_service: TerrainService) -> None:
    height, width = terrain_service.terrain["dem"].shape
    row, col = point
    if not (0 <= row < height and 0 <= col < width):
        raise HTTPException(400, f"{name} ({row}, {col}) está fuera del mapa ({height}x{width}).")


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/terreno")
def terrain(service: TerrainDependency) -> dict:
    return service.public_payload()


@router.get("/paradas")
def science_stops() -> list[dict]:
    return SCIENCE_STOPS


@router.get("/recorrido-curiosity")
def curiosity_route(service: TerrainDependency) -> dict:
    terrain = service.terrain
    if "lat_min" not in terrain:
        raise HTTPException(503, "El recorrido geográfico requiere el DTM HiRISE.")
    try:
        return load_curiosity_route(
            settings.curiosity_waypoints_path,
            lat_min=terrain["lat_min"],
            lat_max=terrain["lat_max"],
            lon_west=terrain["lon_oeste"],
            lon_east=terrain["lon_este"],
            rows=terrain["dem"].shape[0],
            columns=terrain["dem"].shape[1],
        )
    except (FileNotFoundError, TypeError, ValueError) as error:
        raise HTTPException(503, f"No se pudo cargar el recorrido Curiosity: {error}") from error


@router.get("/observaciones-rad")
def rad_observations() -> dict:
    try:
        return load_rad_dose_observations(settings.rad_data_dir)
    except (FileNotFoundError, ValueError) as error:
        raise HTTPException(503, f"No se pudieron cargar las mediciones RAD: {error}") from error


@router.get("/observaciones-rems")
def rems_observations() -> dict:
    try:
        return load_rems_observations(settings.rems_data_dir)
    except (FileNotFoundError, ValueError) as error:
        raise HTTPException(503, f"No se pudieron cargar las observaciones REMS: {error}") from error


@router.post("/calcular-ruta")
def calculate_route(
    data: RouteRequest,
    terrain_service: TerrainDependency,
    mission_service: MissionDependency,
) -> dict:
    _validate_coordinate(data.habitat, "habitat", terrain_service)
    for index, waypoint in enumerate(data.waypoints):
        _validate_coordinate(waypoint, f"waypoint[{index}]", terrain_service)
    try:
        return mission_service.plan(
            data.habitat, list(data.waypoints), data.tormenta_solar, data.optimizar_orden
        )
    except ValueError as error:
        raise HTTPException(400, str(error)) from error


@router.post("/calcular-evacuacion")
def calculate_evacuation(
    data: EvacuationRequest,
    terrain_service: TerrainDependency,
    mission_service: MissionDependency,
) -> dict:
    _validate_coordinate(data.punto_alerta, "punto_alerta", terrain_service)
    _validate_coordinate(data.habitat, "habitat", terrain_service)
    try:
        return mission_service.evacuate(data.punto_alerta, data.habitat, data.o2_restante)
    except LookupError as error:
        raise HTTPException(404, str(error)) from error
