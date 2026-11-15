import heapq
import math

from ares.domain.models import Coordinate, Terrain

MOVEMENTS = (
    (-1, 0, 1.0), (1, 0, 1.0), (0, -1, 1.0), (0, 1, 1.0),
    (-1, -1, math.sqrt(2)), (-1, 1, math.sqrt(2)),
    (1, -1, math.sqrt(2)), (1, 1, math.sqrt(2)),
)


def calculate_step_cost(
    start: Coordinate,
    end: Coordinate,
    normalized_distance: float,
    terrain: Terrain,
    total_mass_kg: float,
    solar_storm: bool,
) -> tuple[float, float, float, float]:
    start_row, start_col = start
    end_row, end_col = end
    resolution = float(terrain["resolucion_m"])
    distance_m = normalized_distance * resolution
    elevation = terrain["dem"]
    elevation_delta = elevation[end_row, end_col] - elevation[start_row, start_col]
    uphill_slope = max(0.0, elevation_delta / distance_m)
    mass_factor = total_mass_kg / 160.0
    friction = terrain["friccion_suelo"][end_row, end_col]
    oxygen_spent = distance_m * 0.018 * mass_factor * friction * (1.0 + 12.0 * uphill_slope**2)
    weather_factor = 12.0 if solar_storm else 1.0
    radiation_dose = distance_m * 0.002 * terrain["radiacion"][end_row, end_col] * weather_factor
    radiation_weight = 25.0 if solar_storm else 4.0
    total_cost = oxygen_spent + radiation_weight * radiation_dose
    return total_cost, oxygen_spent, radiation_dose, distance_m


def find_route_segment(
    start: Coordinate,
    goal: Coordinate,
    terrain: Terrain,
    total_mass_kg: float,
    solar_storm: bool = False,
) -> dict | None:
    height, width = terrain["dem"].shape
    impassable = terrain["intransitable"]
    if impassable[start] or impassable[goal]:
        raise ValueError("El punto de inicio o destino cae sobre un obstáculo o pendiente extrema.")

    queue = [(0.0, start)]
    came_from: dict[Coordinate, Coordinate] = {}
    scores = {start: 0.0}
    telemetry = {start: (0.0, 0.0, 0.0)}
    resolution = float(terrain["resolucion_m"])
    minimum_cost_per_meter = 0.018 * (total_mass_kg / 160.0)

    def heuristic(point: Coordinate) -> float:
        return math.hypot(point[0] - goal[0], point[1] - goal[1]) * resolution * minimum_cost_per_meter

    while queue:
        _, current = heapq.heappop(queue)
        if current == goal:
            route = []
            cursor = current
            while cursor in came_from:
                route.append(cursor)
                cursor = came_from[cursor]
            route.append(start)
            route.reverse()
            oxygen, radiation, distance = telemetry[goal]
            return {
                "ruta": route,
                "o2_consumido_pct": round(oxygen, 2),
                "radiacion_mSv": round(radiation, 3),
                "distancia_m": round(distance, 1),
            }

        for row_delta, col_delta, multiplier in MOVEMENTS:
            row, col = current[0] + row_delta, current[1] + col_delta
            if not (0 <= row < height and 0 <= col < width) or impassable[row, col]:
                continue
            neighbor = (row, col)
            cost, oxygen, radiation, distance = calculate_step_cost(
                current, neighbor, multiplier, terrain, total_mass_kg, solar_storm
            )
            new_score = scores[current] + cost
            if new_score >= scores.get(neighbor, float("inf")):
                continue
            came_from[neighbor] = current
            scores[neighbor] = new_score
            previous_oxygen, previous_radiation, previous_distance = telemetry[current]
            telemetry[neighbor] = (
                previous_oxygen + oxygen,
                previous_radiation + radiation,
                previous_distance + distance,
            )
            heapq.heappush(queue, (new_score + heuristic(neighbor), neighbor))
    return None
