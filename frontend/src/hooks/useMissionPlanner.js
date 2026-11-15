import { useCallback, useEffect, useState } from "react";

import { calculateEvacuation, planMission } from "../api/aresApi";
import { INITIAL_HABITAT, MAX_WAYPOINTS } from "../config/mission";
import { useLanguage } from "../i18n";


export function useMissionPlanner() {
  const { t } = useLanguage();
  const [habitat, setHabitat] = useState(INITIAL_HABITAT);
  const [waypoints, setWaypoints] = useState([]);
  const [mode, setMode] = useState("habitat");
  const [route, setRoute] = useState(null);
  const [selectedStop, setSelectedStop] = useState(null);
  const [storm, setStorm] = useState(false);
  const [optimizeOrder, setOptimizeOrder] = useState(false);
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
      setNotice(t.maxStops);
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
      setNotice(t.maxStops);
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

  function removeWaypoint(indexToRemove) {
    setWaypoints(current => current.filter((_, idx) => idx !== indexToRemove));
    clearRoute();
  }

  async function calculateRoute() {
    if (!waypoints.length) {
      setNotice(t.addStopFirst);
      return;
    }
    setBusy(true);
    try {
      setRoute(await planMission({
        habitat,
        waypoints,
        tormenta_solar: storm,
        optimizar_orden: optimizeOrder,
      }));
    } catch (error) {
      setNotice(error.message || t.plannerConnection);
    } finally {
      setBusy(false);
    }
  }

  async function triggerDirectEvacuation(point = null, remainingO2 = 100.0) {
    const targetPoint = point || (waypoints.length ? waypoints[waypoints.length - 1] : habitat);
    setBusy(true);
    try {
      const evacResult = await calculateEvacuation({
        punto_alerta: targetPoint,
        habitat,
        o2_restante: remainingO2,
      });
      setRoute(current => ({
        ...(current || {
          estado: "ABORTADA_POR_SEGURIDAD",
          viable: false,
          tramos: [],
          o2_final_pct: evacResult.o2_tras_evacuacion,
        }),
        evacuacion_tormenta: evacResult,
      }));
      setNotice(t.evacCalculated || "Ruta de evacuación de emergencia calculada.");
    } catch (error) {
      setNotice(error.message || "Error al calcular la evacuación.");
    } finally {
      setBusy(false);
    }
  }

  return {
    habitat, waypoints, mode, route, selectedStop, storm, optimizeOrder, busy, notice,
    setMode, setStorm, setOptimizeOrder, setNotice, clearRoute, resetMission, addScientificStop,
    selectMapPoint, undoWaypoint, removeWaypoint, calculateRoute, triggerDirectEvacuation
  };
}
