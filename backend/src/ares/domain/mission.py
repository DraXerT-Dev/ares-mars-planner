from ares.domain.models import Coordinate, MissionStatus, Terrain
from ares.domain.routing import find_route_segment, optimize_waypoint_order


def _segment(number, origin, destination, mass, oxygen_remaining, result, **extra):
    return {
        "tramo": number,
        "origen": origin,
        "destino": destination,
        "masa_astronauta_kg": mass,
        "o2_restante_pct": round(max(0.0, oxygen_remaining), 2),
        **extra,
        **{key: round(float(value), 3) if isinstance(value, float) else value
           for key, value in result.items() if key != "ruta"},
        "ruta": result["ruta"],
    }


def plan_eva_mission(
    terrain: Terrain,
    habitat: Coordinate,
    waypoints: list[Coordinate],
    solar_storm: bool = False,
    optimize_order: bool = False,
) -> dict:
    """Plan an EVA mission using the original prototype rules and formulas."""
    current_mass = 160.0
    sample_mass = 6.5
    oxygen_remaining = 100.0
    refill_threshold = 15.0
    itinerary = optimize_waypoint_order(habitat, waypoints) if optimize_order else list(waypoints)
    segments = []
    mission_aborted = False
    segment_number = 1
    current_position = habitat

    while itinerary:
        next_waypoint = itinerary[0]
        if solar_storm and next_waypoint != habitat:
            result = find_route_segment(current_position, habitat, terrain, current_mass, True)
            if not result:
                return {"estado": MissionStatus.ERROR_NO_SAFE_ROUTE}
            oxygen_remaining -= result["o2_consumido_pct"]
            segments.append(_segment(
                segment_number, current_position, habitat, current_mass, oxygen_remaining, result
            ))
            mission_aborted = True
            break

        outbound = find_route_segment(current_position, next_waypoint, terrain, current_mass, False)
        inbound = find_route_segment(next_waypoint, habitat, terrain, current_mass + sample_mass, False)
        projected_oxygen = (
            oxygen_remaining - float(outbound["o2_consumido_pct"]) - float(inbound["o2_consumido_pct"])
            if outbound and inbound else -1
        )

        if projected_oxygen < refill_threshold and current_position != habitat:
            result = find_route_segment(current_position, habitat, terrain, current_mass, False)
            if not result:
                return {"estado": MissionStatus.ERROR_NO_REFILL_RETURN}
            oxygen_remaining -= float(result["o2_consumido_pct"])
            segments.append(_segment(
                segment_number, current_position, habitat, current_mass, oxygen_remaining, result,
                tipo="RECARGA_O2", alerta="REGRESO A HÁBITAT PARA RECARGA DE O₂",
            ))
            segment_number += 1
            current_position = habitat
            oxygen_remaining = 100.0
            continue

        result = find_route_segment(current_position, next_waypoint, terrain, current_mass, solar_storm)
        if not result:
            return {"estado": MissionStatus.ERROR_NO_SAFE_ROUTE}
        oxygen_remaining -= float(result["o2_consumido_pct"])
        segments.append(_segment(
            segment_number, current_position, next_waypoint, current_mass, oxygen_remaining, result
        ))
        segment_number += 1
        current_position = next_waypoint
        current_mass += sample_mass
        itinerary.pop(0)

        if oxygen_remaining < refill_threshold:
            result = find_route_segment(current_position, habitat, terrain, current_mass, solar_storm)
            if not result:
                return {"estado": MissionStatus.ERROR_NO_EMERGENCY_RETURN}
            oxygen_remaining -= float(result["o2_consumido_pct"])
            segments.append(_segment(
                segment_number, current_position, habitat, current_mass, oxygen_remaining, result,
                tipo="EMERGENCIA_O2", alerta="RETORNO_DE_EMERGENCIA_POR_O2",
            ))
            mission_aborted = True
            break

    if not mission_aborted and current_position != habitat:
        result = find_route_segment(current_position, habitat, terrain, current_mass, solar_storm)
        if not result:
            return {"estado": MissionStatus.ERROR_NO_FINAL_RETURN}
        oxygen_remaining -= float(result["o2_consumido_pct"])
        segments.append(_segment(
            segment_number, current_position, habitat, current_mass, oxygen_remaining, result
        ))

    return {
        "estado": MissionStatus.ABORTED_FOR_SAFETY if mission_aborted else MissionStatus.COMPLETED,
        "alerta_tormenta_solar": solar_storm,
        "o2_final_pct": round(max(0.0, oxygen_remaining), 2),
        "tramos": segments,
    }
