from pydantic import BaseModel, Field

from ares.config import settings

Coordinate = tuple[int, int]


class RouteRequest(BaseModel):
    habitat: Coordinate
    waypoints: list[Coordinate] = Field(min_length=1, max_length=settings.max_waypoints)
    tormenta_solar: bool = False
    optimizar_orden: bool = False


class EvacuationRequest(BaseModel):
    punto_alerta: Coordinate
    habitat: Coordinate
    o2_restante: float = 100.0
