import heapq
import itertools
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


def optimize_waypoint_order(
    habitat: Coordinate,
    waypoints: list[Coordinate],
) -> list[Coordinate]:
    """Reordena los waypoints para minimizar la distancia de travesía en circuito (TSP).

    Para N <= 8 evalúa todas las permutaciones exactas por fuerza bruta.
    Para N > 8 aplica una heurística voraz del vecino más cercano con refinamiento 2-opt.
    """
    n = len(waypoints)
    if n <= 1:
        return list(waypoints)

    def dist(p1: Coordinate, p2: Coordinate) -> float:
        return math.hypot(p1[0] - p2[0], p1[1] - p2[1])

    if n <= 8:
        best_order: tuple[int, ...] = tuple(range(n))
        best_cost = float("inf")
        for perm in itertools.permutations(range(n)):
            cost = dist(habitat, waypoints[perm[0]])
            for i in range(n - 1):
                cost += dist(waypoints[perm[i]], waypoints[perm[i + 1]])
            cost += dist(waypoints[perm[-1]], habitat)
            first_dist = dist(habitat, waypoints[perm[0]])
            best_first_dist = dist(habitat, waypoints[best_order[0]])
            if cost < best_cost - 1e-6 or (abs(cost - best_cost) <= 1e-6 and first_dist < best_first_dist):
                best_cost = cost
                best_order = perm
        return [waypoints[idx] for idx in best_order]

    # Heurística greedy vecino más cercano para N > 8
    unvisited = list(range(n))
    current_pt = habitat
    order = []
    while unvisited:
        nearest_idx = min(unvisited, key=lambda idx: dist(current_pt, waypoints[idx]))
        order.append(nearest_idx)
        unvisited.remove(nearest_idx)
        current_pt = waypoints[nearest_idx]

    # 2-opt básico para eliminar cruces
    improved = True
    while improved:
        improved = False
        for i in range(n - 1):
            for j in range(i + 1, n):
                p_prev = habitat if i == 0 else waypoints[order[i - 1]]
                p_curr = waypoints[order[i]]
                p_next = waypoints[order[j]]
                p_after = habitat if j == n - 1 else waypoints[order[j + 1]]
                current_dist = dist(p_prev, p_curr) + dist(p_next, p_after)
                reversed_dist = dist(p_prev, p_next) + dist(p_curr, p_after)
                if reversed_dist + 1e-6 < current_dist:
                    order[i : j + 1] = reversed(order[i : j + 1])
                    improved = True

    return [waypoints[idx] for idx in order]
