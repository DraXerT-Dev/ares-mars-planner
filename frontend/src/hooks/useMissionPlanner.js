import { useCallback, useEffect, useState } from "react";

import { planMission } from "../api/aresApi";
import { INITIAL_HABITAT, MAX_WAYPOINTS } from "../config/mission";


export function useMissionPlanner() {
  const [habitat, setHabitat] = useState(INITIAL_HABITAT);
  const [waypoints, setWaypoints] = useState([]);
  const [mode, setMode] = useState("habitat");
  const [route, setRoute] = useState(null);
  const [selectedStop, setSelectedStop] = useState(null);
  const [storm, setStorm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const clearRoute = useCallback(() => setRoute(null), []);

  function resetMission() {
    setWaypoints([]);
    setSelectedStop(null);
    clearRoute();
  }

  function addScientificStop(stop) {
    if (waypoints.length >= MAX_WAYPOINTS) {
      setNotice(`La misión admite un máximo de ${MAX_WAYPOINTS} paradas.`);
      return;
    }
    setMode("waypoint");
    setWaypoints(current => [...current, [...stop.posicion]]);
    setSelectedStop(stop);
    clearRoute();
  }

  function selectMapPoint(point) {
    if (mode === "habitat") setHabitat(point);
    else if (waypoints.length >= MAX_WAYPOINTS) {
      setNotice(`La misión admite un máximo de ${MAX_WAYPOINTS} paradas.`);
      return false;
    } else setWaypoints(current => [...current, point]);
    setSelectedStop(null);
    clearRoute();
    return true;
  }

  function undoWaypoint() {
    setWaypoints(current => current.slice(0, -1));
    clearRoute();
  }

  async function calculateRoute() {
    if (!waypoints.length) {
      setNotice("Añade al menos una parada para calcular la travesía.");
      return;
    }
    setBusy(true);
    try {
      setRoute(await planMission({ habitat, waypoints, tormenta_solar: storm }));
    } catch (error) {
      setNotice(error.message || "No se pudo conectar con el planificador.");
    } finally {
      setBusy(false);
    }
  }

  return {
    habitat, waypoints, mode, route, selectedStop, storm, busy, notice,
    setMode, setStorm, setNotice, clearRoute, resetMission, addScientificStop,
    selectMapPoint, undoWaypoint, calculateRoute
  };
}
