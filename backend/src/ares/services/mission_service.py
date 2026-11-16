import math

from ares.config import Settings
from ares.domain.mission import plan_eva_mission
from ares.domain.models import MissionStatus
from ares.domain.routing import calculate_step_cost, find_route_segment
from ares.services.terrain_service import TerrainService


class MissionService:
    def __init__(self, terrain_service: TerrainService, settings: Settings):
        self._terrain_service = terrain_service
        self._minimum_reserve = settings.minimum_oxygen_reserve_pct

    def plan(
        self,
        habitat: tuple[int, int],
        waypoints: list[tuple[int, int]],
        solar_storm: bool,
        optimize_order: bool = False,
    ) -> dict:
        safe_habitat = self._terrain_service.nearest_safe_point(habitat)
        safe_waypoints = [self._terrain_service.nearest_safe_point(point) for point in waypoints]
        result = plan_eva_mission(
            self._terrain_service.terrain, safe_habitat, safe_waypoints, solar_storm, optimize_order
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
            segments = result.get("tramos", [])
            reference_index = next(
                (
                    index for index, segment in enumerate(segments)
                    if tuple(segment["destino"]) != habitat
                ),
                None,
            )
            oxygen_at_alert = 100.0
            if reference_index is not None and segments[reference_index].get("ruta"):
                reference_segment = segments[reference_index]
                points = reference_segment["ruta"]
                alert_index = len(points) // 2
                alert_point = tuple(points[alert_index])
                for segment in segments[:reference_index]:
                    oxygen_at_alert = float(segment.get("o2_restante_pct", oxygen_at_alert))
                    if segment.get("tipo") == "RECARGA_O2":
                        oxygen_at_alert = 100.0
                terrain = self._terrain_service.terrain
                mass = float(reference_segment.get("masa_astronauta_kg", 180.0))
                storm = bool(result.get("alerta_tormenta_solar", False))
                for start, end in zip(points[:alert_index], points[1 : alert_index + 1]):  # noqa: RUF007
                    normalized_distance = math.hypot(end[0] - start[0], end[1] - start[1])
                    _, oxygen_spent, _, _ = calculate_step_cost(
                        start, end, normalized_distance, terrain, mass, storm
                    )
                    oxygen_at_alert -= oxygen_spent
            else:
                alert_point = waypoints[0] if waypoints else habitat
            evacuation = find_route_segment(
                alert_point, habitat, self._terrain_service.terrain, 180.0, True
            )
            if not evacuation:
                return None
            oxygen_at_alert = float(max(0.0, oxygen_at_alert))
            remaining = round(oxygen_at_alert - float(evacuation["o2_consumido_pct"]), 2)
            return {
                "punto_alerta": [int(value) for value in alert_point],
                "o2_restante_antes": round(oxygen_at_alert, 2),
                "o2_restante": remaining,
                "supervivencia": bool(remaining >= self._minimum_reserve),
                "ruta": [[int(value) for value in point] for point in evacuation["ruta"]],
                "distancia_m": round(float(evacuation["distancia_m"]), 1),
                "o2_consumido_pct": round(float(evacuation["o2_consumido_pct"]), 2),
                "radiacion_mSv": round(float(evacuation["radiacion_mSv"]), 3),
            }
        except (ValueError, IndexError, KeyError):
            return None
