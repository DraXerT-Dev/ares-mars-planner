import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../static/styles.css";
import { getInitialData } from "./api/aresApi";
import hiriseOrthoTile from "./assets/hirise_ortho_tile.png";
import { eventToGridPoint } from "./canvas/coordinates";
import { drawMap } from "./canvas/mapRenderer";
import { DEFAULT_ORBIT } from "./canvas/isometricRenderer";
import { drawProfile } from "./canvas/profileRenderer";
import { LayerToggle, Metric, SectionTitle, Segment } from "./components/MissionUi";
import { EMPTY_SEGMENTS, WALKING_SPEED_METERS_PER_MINUTE } from "./config/mission";
import { useMissionPlanner } from "./hooks/useMissionPlanner";

function App() {
  const [terrain, setTerrain] = useState(null);
  const [stops, setStops] = useState([]);
  const [curiosityRoute, setCuriosityRoute] = useState(null);
  const [radiationData, setRadiationData] = useState(null);
  const [image, setImage] = useState(null);
  const [view, setView] = useState("2d");
  const [layers, setLayers] = useState({
    image: true, elevation: false, radiation: false, geology: true, curiosity: true
  });
  const [zoom, setZoom] = useState(1);
  const [orbit, setOrbit] = useState(DEFAULT_ORBIT);
  const orbitDragRef = useRef(null);
  const orbitMovedRef = useRef(false);
  const {
    habitat, waypoints, mode, route, selectedStop, storm, busy, notice,
    setMode, setStorm, setNotice, resetMission, addScientificStop,
    selectMapPoint, undoWaypoint, calculateRoute
  } = useMissionPlanner();
  const [cursor, setCursor] = useState("RETÍCULA LOCAL · DEMO");
  const [tooltip, setTooltip] = useState(null);
  const [profileRange, setProfileRange] = useState(null);
  const [loading, setLoading] = useState(true);
  const mapCanvasRef = useRef(null);
  const profileCanvasRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const {
          terrain: terrainData, stops: stopsData, curiosity, radiation, dataWarnings
        } = await getInitialData();
        const values = terrainData.elevacion.flat();
        if (!active) return;
        terrainData.elevationRange = [Math.min(...values), Math.max(...values)];
        setTerrain(terrainData);
        setStops(stopsData);
        setCuriosityRoute(curiosity);
        setRadiationData(radiation);
        if (dataWarnings.length) setNotice(dataWarnings.join(" "));
        const hasDtm = Boolean(terrainData.geografia);
        setLayers(current => ({ ...current, image: true, elevation: hasDtm }));
        setCursor(hasDtm ? "DTM HiRISE · GALE" : "RETÍCULA LOCAL · DEMO");
        const reference = new Image();
        reference.onload = () => {
          if (active) setImage(reference);
        };
        reference.onerror = () => {
          if (active) setNotice("No se cargó la imagen de referencia; se mostrará el modelo de relieve.");
        };
        reference.src = hasDtm ? hiriseOrthoTile : "/assets/optica_hirise.jpg";
      } catch (error) {
        if (active) setNotice(error.message || "No se pudieron cargar los datos.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadData();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return undefined;
    const context = canvas.getContext("2d");
    const render = () => drawMap(
      context, canvas, image, terrain, route, stops, habitat, waypoints, layers, view, zoom, orbit, curiosityRoute
    );
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [image, terrain, route, stops, habitat, waypoints, layers, view, zoom, orbit, curiosityRoute]);

  function resetView() {
    setZoom(1);
    setOrbit(DEFAULT_ORBIT);
  }

  function startOrbit(event) {
    if (view !== "3d") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    orbitMovedRef.current = false;
    orbitDragRef.current = { x: event.clientX, y: event.clientY, orbit };
  }

  function updateOrbit(event) {
    const drag = orbitDragRef.current;
    if (!drag || view !== "3d") return;
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 3) orbitMovedRef.current = true;
    const rotation = drag.orbit.rotation + (event.clientX - drag.x) * 0.008;
    const tilt = Math.max(0.16, Math.min(0.72, drag.orbit.tilt + (event.clientY - drag.y) * 0.004));
    setOrbit({ rotation, tilt });
  }

  function stopOrbit(event) {
    if (!orbitDragRef.current) return;
    orbitDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleMapWheel(event) {
    if (view !== "3d") return;
    event.preventDefault();
    setZoom(value => Math.max(0.65, Math.min(2, value + (event.deltaY < 0 ? 0.1 : -0.1))));
  }

  useEffect(() => {
    const canvas = profileCanvasRef.current;
    if (!canvas) return undefined;
    const context = canvas.getContext("2d");
    const render = () => setProfileRange(drawProfile(context, canvas, terrain, route));
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [terrain, route]);

  function setLayer(name, checked) {
    setLayers(current => ({ ...current, [name]: checked }));
  }

  function handleMapClick(event) {
    if (!terrain) return;
    if (view !== "2d") {
      if (orbitMovedRef.current) {
        orbitMovedRef.current = false;
        return;
      }
      setNotice("Selecciona o mueve puntos en la vista 2D.");
      return;
    }
    const selection = eventToGridPoint(event, terrain, zoom);
    if (!selection) return;
    const { point } = selection;
    selectMapPoint(point);
  }

  function handleMapMove(event) {
    if (!terrain || view !== "2d") return;
    const selection = eventToGridPoint(event, terrain, zoom);
    if (!selection) {
      setTooltip(null);
      return;
    }
    const { point, rect, x, y } = selection;
    const slope = terrain.pendiente[point[0]][point[1]];
    const risk = terrain.radiacion_proxy[point[0]][point[1]];
    const geography = terrain.geografia;
    const coordinates = geography
      ? `LAT ${(geography.lat_max - point[0] / (terrain.height - 1) * (geography.lat_max - geography.lat_min)).toFixed(5)}° · LON ${(geography.lon_oeste + point[1] / (terrain.width - 1) * (geography.lon_este - geography.lon_oeste)).toFixed(5)}°E`
      : `CELDA ${point[0]} · ${point[1]}`;
    setCursor(coordinates);
    setTooltip({
      text: `${coordinates} · pendiente ${slope.toFixed(1)}° · radiación provisional ${risk.toFixed(2)}`,
      x: Math.min(rect.width - 220, x + 12),
      y: Math.min(rect.height - 52, y + 10)
    });
  }

  const totals = (route?.tramos || []).reduce((result, segment) => ({
    distance: result.distance + (Number(segment.distancia_m) || 0),
    radiation: result.radiation + (Number(segment.radiacion_mSv) || 0)
  }), { distance: 0, radiation: 0 });
  const distanceKm = totals.distance / 1000;
  const distanceText = route ? `${distanceKm.toFixed(2)} km` : "—";
  const missionStatus = route?.estado ? route.estado.replaceAll("_", " ") : "EN ESPERA";
  const isViable = Boolean(route?.viable);
  const hasGeoreferencedDtm = Boolean(terrain?.geografia);

  return (
    <>
      <header className="topbar">
        <a className="brand" href="/" aria-label="ARES, inicio">
          <span className="brand-mark">A</span>
          <span><strong>ARES</strong><small> MARS SURFACE SYSTEMS</small></span>
        </a>
        <div className="topbar-center"><span className="live-dot" /> CENTRO DE PLANIFICACIÓN <i>/</i> GALE · MONTE SHARP</div>
        <div className="topbar-meta"><span className="orbit-tag">SIMULACIÓN</span><span className="mission-id">MISIÓN EVA-01</span></div>
      </header>

      <main className="workspace">
        <aside className="sidebar panel">
          <div className="panel-heading">
            <div><span className="eyebrow">PLANIFICADOR DE MISIÓN</span><h1>Exploración de Gale</h1></div>
            <span className="region-mark">REGIÓN<br />GALE · MARTE</span>
          </div>

          <section className="section-block">
            <SectionTitle number="01">CAPAS DEL TERRENO</SectionTitle>
            <LayerToggle
              icon="◈"
              iconClass="icon-image"
              label="Imagen de superficie"
              description={hasGeoreferencedDtm
                ? "Ortoimagen HiRISE · proyección alineada"
                : "JPEG visual · alineación no verificada"}
              checked={layers.image}
              onChange={value => setLayer("image", value)}
            />
            <LayerToggle icon="⌁" iconClass="icon-elevation" label="Elevación y pendiente" description={hasGeoreferencedDtm ? "Pendiente del DTM HiRISE" : "Modelo visual · demostración"} checked={layers.elevation} onChange={value => setLayer("elevation", value)} />
            <LayerToggle icon="◉" iconClass="icon-radiation" label="Radiación (simulada)" description={hasGeoreferencedDtm ? "Placeholder uniforme · RAD histórico aparte" : "Proxy visual · no es medición RAD"} checked={layers.radiation} onChange={value => setLayer("radiation", value)} />
            <LayerToggle icon="◇" iconClass="icon-geology" label="Puntos científicos" description="Paradas educativas de referencia" checked={layers.geology} onChange={value => setLayer("geology", value)} />
            <LayerToggle
              icon="⌁"
              iconClass="icon-curiosity"
              label="Recorrido histórico Curiosity"
              description={curiosityRoute
                ? `NASA/MMGIS · soles ${curiosityRoute.soles_en_recorte?.join("–") || "—"}`
                : "Recorrido NASA no disponible"}
              checked={layers.curiosity}
              onChange={value => setLayer("curiosity", value)}
            />
          </section>

          <section className="section-block route-section">
            <SectionTitle number="02">DISEÑA LA TRAVESÍA</SectionTitle>
            <div className="mode-grid" role="group" aria-label="Modo de selección del mapa">
              <button className={`mode-button ${mode === "habitat" ? "selected" : ""}`} onClick={() => setMode("habitat")}><span className="mode-dot habitat-dot" /> Base</button>
              <button className={`mode-button ${mode === "waypoint" ? "selected" : ""}`} onClick={() => setMode("waypoint")}><span className="mode-dot waypoint-dot" /> Parada</button>
            </div>
            <p className="helper-text">{view === "3d" ? "Cambia a 2D para editar los puntos." : mode === "habitat" ? "Haz clic en el mapa para ubicar la base." : "Haz clic en el mapa para añadir una parada."}</p>
            <div className="point-list" id="waypoint-list">
              <div className="point-item"><span className="point-symbol habitat-dot" /><span>Base EVA</span><code>{habitat.join(", ")}</code></div>
              {waypoints.length ? waypoints.map((point, index) => (
                <div className="point-item" key={`${point.join("-")}-${index}`}><span className="point-symbol waypoint-dot" /><span>Parada {index + 1}</span><code>{point.join(", ")}</code></div>
              )) : <div className="empty-points">Aún no hay paradas añadidas.</div>}
            </div>
            <div className="button-row">
              <button className="button button-quiet" onClick={undoWaypoint}>Deshacer parada</button>
              <button className="button button-quiet" onClick={resetMission}>Limpiar</button>
            </div>
            <label className="storm-option">
              <span className="storm-icon">⚡</span>
              <span><b>Escenario de tormenta solar</b><small>Simula una alerta y retorno de emergencia</small></span>
              <input type="checkbox" checked={storm} onChange={event => setStorm(event.target.checked)} /><span className="switch" />
            </label>
            <button id="calculate-button" className="button button-primary" disabled={busy} onClick={calculateRoute}>
              <span>{busy ? "Calculando ruta…" : "Calcular travesía"}</span><span aria-hidden="true">↗</span>
            </button>
          </section>

          <section className="science-section">
            <SectionTitle number="03">OBJETIVOS CIENTÍFICOS</SectionTitle>
            <div className="science-list" id="science-list">
              {loading ? <div className="loading-note">Cargando puntos de interés…</div> : stops.map((stop, index) => (
                <button className="science-stop" key={stop.id} onClick={() => addScientificStop(stop)}>
                  <span className="stop-number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="stop-copy"><b>{stop.nombre}</b><small>{stop.tipo} · ubicación ilustrativa</small></span>
                  <span className="stop-arrow">›</span>
                </button>
              ))}
            </div>
          </section>
          <div className="sidebar-foot"><span className="foot-indicator" /> DEMO DE INVESTIGACIÓN · DATOS EXPERIMENTALES</div>
        </aside>

        <section className="main-column">
          <div className="map-card panel">
            <div className="map-toolbar">
              <div className="map-title"><span className="eyebrow">SUPERFICIE MARCIANA</span><h2>{hasGeoreferencedDtm ? "Recorte HiRISE" : "Monte Sharp"} <span>·</span> Cráter Gale</h2></div>
              <div className="map-actions">
                <div className="view-switch" role="group" aria-label="Vista del mapa">
                  <button className={`view-button ${view === "2d" ? "active" : ""}`} onClick={() => setView("2d")}>2D</button>
                  <button className={`view-button ${view === "3d" ? "active" : ""}`} onClick={() => setView("3d")}>3D</button>
                </div>
                <button className="icon-button" onClick={resetView} title="Restablecer vista" aria-label="Restablecer vista">⟳</button>
              </div>
            </div>
            <div className="map-stage">
              <canvas ref={mapCanvasRef} id="terrain-map" className={view === "3d" ? "orbit-enabled" : ""} onClick={handleMapClick} onMouseMove={handleMapMove} onMouseLeave={() => setTooltip(null)} onPointerDown={startOrbit} onPointerMove={updateOrbit} onPointerUp={stopOrbit} onPointerCancel={stopOrbit} onWheel={handleMapWheel} onDoubleClick={resetView} aria-label="Mapa interactivo del terreno de Marte" />
              <div className="map-coordinates"><span className="coordinate-cross">⌖</span> {cursor}</div>
              <div className="map-legend">
                <span className="legend-line" /> Ruta calculada
                {layers.curiosity && curiosityRoute?.segments?.length > 0 && <><span className="legend-rover" /> Curiosity</>}
                <span className="legend-pin" /> Punto científico
              </div>
              <div className="map-tools"><button onClick={() => setZoom(value => Math.min(1.7, value + 0.15))} aria-label="Acercar">+</button><button onClick={() => setZoom(value => Math.max(0.75, value - 0.15))} aria-label="Alejar">−</button></div>
              <div className="north-mark"><span>N</span><b>↑</b></div>
              {view === "3d" && <div className="orbit-hint">ARRASTRA PARA ORBITAR · RUEDA PARA ZOOM · DOBLE CLIC PARA REINICIAR</div>}
              {loading && <div className="map-loading"><span className="loader" /><span>Cargando datos del terreno</span></div>}
              {tooltip && <div className="map-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>{tooltip.text}</div>}
            </div>
            <div className="map-footer">
              <span><i className="footer-dot" /> Área de estudio · Gale Crater</span>
              <span>Resolución de trabajo <b>{Number(terrain?.resolucion_m || 20).toFixed(1)} m/celda*</b></span>
              <span className="map-footer-note">{hasGeoreferencedDtm ? "*DTM fuente ~1 m/px; cuadrícula remuestreada." : "*Resolución de simulación, no escala cartográfica validada"}</span>
            </div>
          </div>

          <section className="profile-card panel">
            <div className="profile-header">
              <div><span className="eyebrow">PERFIL DE LA TRAVESÍA</span><h2>Elevación a lo largo de la ruta</h2></div>
              <div className="distance-total"><strong>{distanceText}</strong><span>DISTANCIA ESTIMADA</span></div>
            </div>
            <div className="profile-chart-wrap">
              <canvas ref={profileCanvasRef} id="profile-chart" aria-label="Perfil de elevación estimado" />
              {!route?.tramos?.length && <div className="profile-empty">Calcula una ruta para ver su perfil topográfico.</div>}
            </div>
            <div className="profile-footer"><span>{hasGeoreferencedDtm ? "PERFIL DERIVADO DEL DTM HiRISE" : "MODELO VISUAL EXPERIMENTAL"}</span><span id="profile-range">{profileRange ? `Rango del modelo: ${profileRange.min.toFixed(1)}–${profileRange.max.toFixed(1)} m` : "Sin perfil disponible"}</span></div>
          </section>
          <div className="safety-notice"><span>ⓘ</span><p>{hasGeoreferencedDtm ? "Elevación y pendiente derivan del DTM HiRISE del recorte mostrado. Radiación, oxígeno y seguridad de ruta son simulaciones; no usar para operaciones reales." : "Prototipo educativo. Las capas y métricas son estimaciones visuales: no deben usarse para operaciones reales ni interpretarse como garantía de supervivencia."}</p></div>
        </section>

        <aside className="mission-rail">
          <section className="panel mission-card">
            <div className="rail-heading"><span className="eyebrow">ESTADO DE LA MISIÓN</span><span className={`status-pill ${route ? isViable ? "ok" : "error" : ""}`}>{missionStatus}</span></div>
            <div className="mission-message">{route ? (isViable ? "Ruta calculada dentro de las restricciones configuradas del modelo demostrativo." : route.alerta || "El modelo no considera viable esta travesía. Revisa las paradas o el escenario.") : "Configura la base y al menos una parada científica para planificar la travesía."}</div>
            <div className="metric-list">
              <Metric id="metric-distance" icon="↔" color="orange" label="Distancia total">{distanceText}</Metric>
              <Metric id="metric-time" icon="◷" color="cyan" label="Tiempo estimado">{route ? `${Math.round(totals.distance / WALKING_SPEED_METERS_PER_MINUTE)} min*` : "—"}</Metric>
              <Metric id="metric-o2" icon="⌁" color="yellow" label="Oxígeno restante*">{route ? `${Number(route.o2_final_pct || 0).toFixed(1)} %` : "—"}</Metric>
              <Metric id="metric-radiation" icon="◉" color="violet" label="Índice de radiación*">{route ? `${totals.radiation.toFixed(3)} índice*` : "—"}</Metric>
            </div>
            <div className="mission-divider" />
            <SectionTitle number="04">TRAMOS DE LA RUTA</SectionTitle>
            <div className="segment-list">
              {route?.tramos?.length ? route.tramos.map((segment, index) => (
                <Segment key={`${segment.tramo}-${index}`} segment={segment} index={index} />
              )) : <div className="empty-segments">{EMPTY_SEGMENTS}</div>}
            </div>
          </section>
          <section className="panel science-detail">
            <span className="eyebrow">CONTEXTO CIENTÍFICO</span>
            <h3>{selectedStop?.nombre || "Un laboratorio natural"}</h3>
            <p>{selectedStop?.descripcion || "Gale conserva rocas sedimentarias que ayudan a reconstruir la historia del agua y los cambios ambientales de Marte."}</p>
            <span className="detail-source">{selectedStop ? "Parada ilustrativa · Gale / Curiosity" : "NASA · Curiosity / Mars Science Laboratory"}</span>
          </section>
          <section className="panel rad-card">
            <span className="eyebrow">RAD · MEDICIONES HISTÓRICAS</span>
            <h3>Radiation Assessment Detector</h3>
            {radiationData?.observations?.length ? (
              <div className="rad-observations">
                {radiationData.observations.map(item => (
                  <div className="rad-observation" key={item.sol}>
                    <span><b>SOL {String(item.sol).padStart(4, "0")}</b><small>{item.utc}</small></span>
                    <strong>B {item.dose_b_ugy_h.toFixed(1)} · E {item.dose_e_ugy_h.toFixed(1)} µGy/h</strong>
                  </div>
                ))}
              </div>
            ) : <p className="rad-empty">Mediciones RAD no disponibles en este entorno.</p>}
            <p className="rad-note">
              {radiationData?.advertencia || "Sin datos RAD cargados; no se usa como mapa."}
              {radiationData?.observations?.length
                && radiationData.observations.every(item => item.ubicaciones_validas === 0)
                ? " Los archivos no contienen coordenadas válidas; no se geolocalizan."
                : ""}
            </p>
            {radiationData?.omitted_products?.length > 0 && (
              <small className="detail-source">
                {radiationData.omitted_products.length} producto(s) sin campos compatibles para esta vista.
              </small>
            )}
          </section>
          <div className="rail-foot">*El RAD histórico no es un mapa ni entra al coste A*. Tiempo de marcha simulado.</div>
        </aside>
      </main>
      {notice && <div className="toast visible" role="status" aria-live="polite">{notice}</div>}
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
