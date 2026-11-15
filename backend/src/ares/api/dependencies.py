from fastapi import Request

from ares.services.mission_service import MissionService
from ares.services.terrain_service import TerrainService


def get_terrain_service(request: Request) -> TerrainService:
    return request.app.state.terrain_service


def get_mission_service(request: Request) -> MissionService:
    return request.app.state.mission_service
