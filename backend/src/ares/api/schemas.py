from pydantic import BaseModel

Coordinate = tuple[int, int]


class RouteRequest(BaseModel):
    habitat: Coordinate
    waypoints: list[Coordinate]
    tormenta_solar: bool = False


class EvacuationRequest(BaseModel):
    punto_alerta: Coordinate
    habitat: Coordinate
    o2_restante: float = 100.0
