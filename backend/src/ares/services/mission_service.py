from ares.config import Settings
from ares.domain.mission import plan_eva_mission
from ares.domain.models import MissionStatus
from ares.domain.routing import find_route_segment
from ares.services.terrain_service import TerrainService


class MissionService:
    def __init__(self, terrain_service: TerrainService, settings: Settings):
        self._terrain_service = terrain_service
        self._minimum_reserve = settings.minimum_oxygen_reserve_pct

    def plan(self, habitat: tuple[int, int], waypoints: list[tuple[int, int]], solar_storm: bool) -> dict:
        safe_habitat = self._terrain_service.nearest_safe_point(habitat)
        safe_waypoints = [self._terrain_service.nearest_safe_point(point) for point in waypoints]
        result = plan_eva_mission(
            self._terrain_service.terrain, safe_habitat, safe_waypoints, solar_storm
        )

        domain_status = result.get("estado")
        final_oxygen = result.get("o2_final_pct", 0.0)
        if domain_status != MissionStatus.COMPLETED:
            result["viable"] = False
            if domain_status == MissionStatus.ABORTED_FOR_SAFETY:
                result.setdefault("alerta", "Misión abortada por una condición de seguridad.")
        elif isinstance(final_oxygen, (int, float)) and final_oxygen < self._minimum_reserve:
            result["viable"] = False
            result["estado"] = "ABORTAR_RESERVA_O2_CRITICA"
            result["alerta"] = (
                f"Oxígeno restante ({final_oxygen}%) inferior al margen vital "
                f"de {self._minimum_reserve}%."
            )
        else:
            result["viable"] = True
            result["estado"] = "MISION_APROBADA"

        result["evacuacion_tormenta"] = self._evacuation_preview(result, safe_habitat, safe_waypoints)
        return result

    def evacuate(self, alert_point, habitat, oxygen_remaining: float) -> dict:
        safe_alert = self._terrain_service.nearest_safe_point(alert_point)
        safe_habitat = self._terrain_service.nearest_safe_point(habitat)
        result = find_route_segment(
            safe_alert, safe_habitat, self._terrain_service.terrain, 180.0, True
        )
        if not result:
            raise LookupError("No existe ruta de evacuación desde ese punto.")
        remaining = round(oxygen_remaining - float(result["o2_consumido_pct"]), 2)
        return {
            "punto_alerta": list(safe_alert),
            "ruta": [list(point) for point in result["ruta"]],
            "distancia_m": round(float(result["distancia_m"]), 1),
            "o2_consumido_pct": round(float(result["o2_consumido_pct"]), 2),
            "radiacion_mSv": round(float(result["radiacion_mSv"]), 3),
            "o2_restante_antes": round(oxygen_remaining, 2),
            "o2_tras_evacuacion": remaining,
            "supervivencia": remaining >= self._minimum_reserve,
        }

    def _evacuation_preview(self, result, habitat, waypoints):
        try:
            reference_segment = next(
                (segment for segment in result.get("tramos", []) if tuple(segment["destino"]) != habitat),
                None,
            )
            if reference_segment and reference_segment.get("ruta"):
                points = reference_segment["ruta"]
                alert_point = tuple(points[len(points) // 2])
            else:
                alert_point = waypoints[0] if waypoints else habitat
            evacuation = find_route_segment(
                alert_point, habitat, self._terrain_service.terrain, 180.0, True
            )
            if not evacuation:
                return None
            return {"punto_alerta": list(alert_point), **evacuation}
        except (ValueError, IndexError, KeyError):
            return None
