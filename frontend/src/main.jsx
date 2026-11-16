import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../static/styles.css";
import { getInitialData } from "./api/aresApi";
import hiriseOrthoTile from "./assets/hirise_ortho_tile.png";
import { eventToGridPoint } from "./canvas/coordinates";
import { drawMap } from "./canvas/mapRenderer";
import { DEFAULT_ORBIT } from "./canvas/isometricRenderer";
import { drawProfile } from "./canvas/profileRenderer";
import { LayerToggle, Metric, SectionTitle, Segment } from "./components/MissionUi";
import { InstructionsPage, LandingPage } from "./components/WelcomePages";
import { WALKING_SPEED_METERS_PER_MINUTE } from "./config/mission";
import { useMissionPlanner } from "./hooks/useMissionPlanner";
import { LanguageProvider, LanguageSwitch, useLanguage } from "./i18n";

function PlannerApp() {
  const { t, language } = useLanguage();
  const [terrain, setTerrain] = useState(null);
  const [stops, setStops] = useState([]);
  const [curiosityRoute, setCuriosityRoute] = useState(null);
  const [radiationData, setRadiationData] = useState(null);
  const [remsData, setRemsData] = useState(null);
  const [mapTexture, setMapTexture] = useState("hirise");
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
    habitat, waypoints, mode, route, selectedStop, storm, optimizeOrder, busy, notice,
    setMode, setStorm, setOptimizeOrder, setNotice, resetMission, addScientificStop,
    selectMapPoint, undoWaypoint, removeWaypoint, calculateRoute, triggerDirectEvacuation
  } = useMissionPlanner();
  const [cursor, setCursor] = useState("RETÍCULA LOCAL · DEMO");
  const [tooltip, setTooltip] = useState(null);
  const [profileRange, setProfileRange] = useState(null);
  const [loading, setLoading] = useState(true);
  const mapCanvasRef = useRef(null);
  const profileCanvasRef = useRef(null);
  const localizedStops = useMemo(() => stops.map(stop => {
    const translation = t.stops[stop.id];
    return translation ? { ...stop, nombre: translation[0], tipo: translation[1], descripcion: translation[2] } : stop;
  }), [stops, t]);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const {
          terrain: terrainData, stops: stopsData, curiosity, radiation, rems, dataWarnings
        } = await getInitialData();
        const values = terrainData.elevacion.flat();
        if (!active) return;
        terrainData.elevationRange = [Math.min(...values), Math.max(...values)];
        setTerrain(terrainData);
        setStops(stopsData);
        setCuriosityRoute(curiosity);
        setRadiationData(radiation);
        setRemsData(rems);
        if (dataWarnings.length) setNotice(dataWarnings.join(" "));
        const hasDtm = Boolean(terrainData.geografia);
        setLayers(current => ({ ...current, image: true, elevation: hasDtm }));
        setCursor(hasDtm ? "DTM HiRISE · GALE" : "RETÍCULA LOCAL · DEMO");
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
    if (!terrain) return undefined;
    let active = true;
    const hasDtm = Boolean(terrain.geografia);
    const reference = new Image();
    reference.onload = () => {
      if (active) setImage(reference);
    };
    reference.onerror = () => {
      if (active) setNotice("No se cargó la textura seleccionada; se mostrará el relieve sintético.");
    };
    if (mapTexture === "hirise") {
      reference.src = hasDtm ? hiriseOrthoTile : "/assets/optica_hirise.jpg";
    } else if (mapTexture === "monte_sharp") {
      reference.src = "/assets/optica_hirise.jpg";
    } else if (mapTexture === "dem") {
      reference.src = "/assets/dem_monte_sharp.jpg";
    }
    return () => { active = false; };
  }, [mapTexture, terrain]);

  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return undefined;
    const context = canvas.getContext("2d");
    const render = () => drawMap(
      context, canvas, image, terrain, route, localizedStops, habitat, waypoints, layers, view, zoom, orbit, curiosityRoute
    );
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [image, terrain, route, localizedStops, habitat, waypoints, layers, view, zoom, orbit, curiosityRoute]);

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
      setNotice(t.edit2d);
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
  const missionStatus = route?.estado
    ? (route.estado === "MISION_APROBADA" ? t.approved : route.estado.replaceAll("_", " "))
    : t.waiting;
  const isViable = Boolean(route?.viable);
  const hasGeoreferencedDtm = Boolean(terrain?.geografia);

  function handleExportPlan() {
    if (!route) return;
    const geography = terrain?.geografia;
    const toGeo = ([row, col]) => geography ? {
      lat: Number((geography.lat_max - (row / (terrain.height - 1)) * (geography.lat_max - geography.lat_min)).toFixed(6)),
      lon: Number((geography.lon_oeste + (col / (terrain.width - 1)) * (geography.lon_este - geography.lon_oeste)).toFixed(6))
    } : null;

    const payload = {
      mision: "ARES-EVA",
      timestamp: new Date().toISOString(),
      estado: route.estado,
      viable: route.viable,
      distancia_total_m: totals.distance,
      tiempo_estimado_min: Math.round(totals.distance / WALKING_SPEED_METERS_PER_MINUTE),
      o2_final_pct: route.o2_final_pct,
      radiacion_total_proxy: totals.radiation,
      habitat: { celda: habitat, geo: toGeo(habitat) },
      waypoints: waypoints.map(pt => ({ celda: pt, geo: toGeo(pt) })),
      tramos: (route.tramos || []).map(tramo => ({
        tramo: tramo.tramo,
        origen: { celda: tramo.origen, geo: toGeo(tramo.origen) },
        destino: { celda: tramo.destino, geo: toGeo(tramo.destino) },
        distancia_m: tramo.distancia_m,
        o2_restante_pct: tramo.o2_restante_pct,
        radiacion_mSv: tramo.radiacion_mSv,
        puntos_ruta: (tramo.ruta || []).map(pt => ({ celda: pt, geo: toGeo(pt) }))
      })),
      evacuacion_tormenta: route.evacuacion_tormenta ? {
        ...route.evacuacion_tormenta,
        punto_alerta: {
          celda: route.evacuacion_tormenta.punto_alerta,
          geo: toGeo(route.evacuacion_tormenta.punto_alerta)
        }
      } : null
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ARES_mision_gale_${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(t.exportedSuccess);
  }

  return (
    <>
      <header className="topbar">
        <a className="brand" href="/" aria-label={t.homeLabel}>
          <span className="brand-mark">A</span>
          <span><strong>ARES</strong><small> MARS SURFACE SYSTEMS</small></span>
        </a>
        <div className="topbar-center"><span className="live-dot" /> {t.center} <i>/</i> {t.region}</div>
        <div className="topbar-meta"><LanguageSwitch /><a className="topbar-help" href="/instrucciones">{t.help}</a><span className="orbit-tag">{t.simulation}</span><span className="mission-id">{t.mission}</span></div>
      </header>

      <main className="workspace">
        <aside className="sidebar panel">
          <div className="panel-heading">
            <div><span className="eyebrow">ARES MISSION PLANNER</span><h1>{t.plannerTitle}</h1></div>
            <span className="region-mark">{t.regionLabel}<br />GALE · {t.mars}</span>
          </div>

          <section className="section-block">
            <SectionTitle number="01">{t.terrainLayers}</SectionTitle>
            <LayerToggle
              icon="◈"
              iconClass="icon-image"
              label={t.surface}
              description={hasGeoreferencedDtm
                ? t.ortho
                : "JPEG visual · alineación no verificada"}
              checked={layers.image}
              onChange={value => setLayer("image", value)}
            />
            <LayerToggle icon="⌁" iconClass="icon-elevation" label={t.elevation} description={hasGeoreferencedDtm ? t.dtmSlope : "Visual demonstration model"} checked={layers.elevation} onChange={value => setLayer("elevation", value)} />
            <LayerToggle icon="◉" iconClass="icon-radiation" label={t.radiation} description={hasGeoreferencedDtm ? t.radiationDesc : "Visual proxy · not a RAD measurement"} checked={layers.radiation} onChange={value => setLayer("radiation", value)} />
            <LayerToggle icon="◇" iconClass="icon-geology" label={t.sciencePoints} description={t.scienceDesc} checked={layers.geology} onChange={value => setLayer("geology", value)} />
            <LayerToggle
              icon="⌁"
              iconClass="icon-curiosity"
              label={t.curiosity}
              description={curiosityRoute
                ? `NASA/MMGIS · ${language === "en" ? "sols" : "soles"} ${curiosityRoute.soles_en_recorte?.join("–") || "—"}`
                : t.unavailable}
              checked={layers.curiosity}
              onChange={value => setLayer("curiosity", value)}
            />
          </section>

          <section className="section-block route-section">
            <SectionTitle number="02">{t.design}</SectionTitle>
            <div className="mode-grid" role="group" aria-label={t.selectionMode}>
              <button className={`mode-button ${mode === "habitat" ? "selected" : ""}`} onClick={() => setMode("habitat")}><span className="mode-dot habitat-dot" /> {t.base}</button>
              <button className={`mode-button ${mode === "waypoint" ? "selected" : ""}`} onClick={() => setMode("waypoint")}><span className="mode-dot waypoint-dot" /> {t.stop}</button>
            </div>
            <p className="helper-text">{view === "3d" ? t.switch2d : mode === "habitat" ? t.clickBase : t.clickStop}</p>
            <div className="point-list" id="waypoint-list">
              <div className="point-item"><span className="point-symbol habitat-dot" /><span>{t.baseEva}</span><code>{habitat.join(", ")}</code></div>
              {waypoints.length ? waypoints.map((point, index) => (
                <div className="point-item" key={`${point.join("-")}-${index}`}>
                  <span className="point-symbol waypoint-dot" />
                  <span>{t.stop} {index + 1}</span>
                  <code>{point.join(", ")}</code>
                  <button
                    className="point-delete"
                    onClick={(e) => { e.stopPropagation(); removeWaypoint(index); }}
                    title={t.deleteStop}
                    aria-label={t.deleteStop}
                  >
                    ✕
                  </button>
                </div>
              )) : <div className="empty-points">{t.noStops}</div>}
            </div>
            <div className="button-row">
              <button className="button button-quiet" onClick={undoWaypoint}>{t.undo}</button>
              <button className="button button-quiet" onClick={resetMission}>{t.clear}</button>
            </div>
            <label className="optimize-option">
              <span className="optimize-icon">⟲</span>
              <span><b>{t.optimizeStops}</b><small>{t.optimizeStopsDesc}</small></span>
              <input type="checkbox" checked={optimizeOrder} onChange={event => setOptimizeOrder(event.target.checked)} /><span className="switch" />
            </label>
            <label className="storm-option">
              <span className="storm-icon">⚡</span>
              <span><b>{t.storm}</b><small>{t.stormDesc}</small></span>
              <input type="checkbox" checked={storm} onChange={event => setStorm(event.target.checked)} /><span className="switch" />
            </label>
            <button id="calculate-button" className="button button-primary" disabled={busy} onClick={calculateRoute}>
              <span>{busy ? t.calculating : t.calculate}</span><span aria-hidden="true">↗</span>
            </button>
          </section>

          <section className="science-section">
            <SectionTitle number="03">{t.objectives}</SectionTitle>
            <div className="science-list" id="science-list">
              {loading ? <div className="loading-note">{t.loadingPoints}</div> : localizedStops.map((stop, index) => (
                <button className="science-stop" key={stop.id} onClick={() => addScientificStop(stop)}>
                  <span className="stop-number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="stop-copy"><b>{stop.nombre}</b><small>{stop.tipo} · {t.illustrative}</small></span>
                  <span className="stop-arrow">›</span>
                </button>
              ))}
            </div>
          </section>
          <div className="sidebar-foot"><span className="foot-indicator" /> {t.researchDemo}</div>
        </aside>

        <section className="main-column">
          <div className="map-card panel">
            <div className="map-toolbar">
              <div className="map-title"><span className="eyebrow">{t.surfaceMars}</span><h2>{hasGeoreferencedDtm ? t.hiriseCrop : "Mount Sharp"} <span>·</span> {t.galeCrater}</h2></div>
              <div className="map-actions">
                <div className="view-switch texture-switch" role="group" aria-label="Fondo del mapa">
                  <button className={`view-button ${mapTexture === "hirise" ? "active" : ""}`} onClick={() => setMapTexture("hirise")} title="HiRISE Ortoimagen">🛰️ {t.textureHirise}</button>
                  <button className={`view-button ${mapTexture === "monte_sharp" ? "active" : ""}`} onClick={() => setMapTexture("monte_sharp")} title="Monte Sharp Óptico">🏔️ {t.textureMonteSharp}</button>
                  <button className={`view-button ${mapTexture === "dem" ? "active" : ""}`} onClick={() => setMapTexture("dem")} title="Topografía DEM Falso Color">🗺️ {t.textureDem}</button>
                </div>
                <div className="view-switch" role="group" aria-label={t.viewMap}>
                  <button className={`view-button ${view === "2d" ? "active" : ""}`} onClick={() => setView("2d")}>2D</button>
                  <button className={`view-button ${view === "3d" ? "active" : ""}`} onClick={() => setView("3d")}>3D</button>
                </div>
                <button className="icon-button" onClick={resetView} title={t.reset} aria-label={t.reset}>⟳</button>
              </div>
            </div>
            <div className="map-stage">
              <canvas ref={mapCanvasRef} id="terrain-map" className={view === "3d" ? "orbit-enabled" : ""} onClick={handleMapClick} onMouseMove={handleMapMove} onMouseLeave={() => setTooltip(null)} onPointerDown={startOrbit} onPointerMove={updateOrbit} onPointerUp={stopOrbit} onPointerCancel={stopOrbit} onWheel={handleMapWheel} onDoubleClick={resetView} aria-label={t.mapLabel} />
              <div className="map-coordinates"><span className="coordinate-cross">⌖</span> {cursor}</div>
              <div className="map-legend">
                <span className="legend-line" /> {t.calculatedRoute}
                {layers.curiosity && curiosityRoute?.segments?.length > 0 && <><span className="legend-rover" /> Curiosity</>}
                {route?.evacuacion_tormenta && <><span className="legend-evac" style={{ display: "inline-block", width: 12, height: 2, background: "#ff4d4d", verticalAlign: "middle", marginRight: 4, marginLeft: 8 }} /> {t.evacuationProtocol}</>}
                <span className="legend-pin" /> {t.sciencePoint}
              </div>
              <div className="map-tools"><button onClick={() => setZoom(value => Math.min(1.7, value + 0.15))} aria-label={t.zoomIn}>+</button><button onClick={() => setZoom(value => Math.max(0.75, value - 0.15))} aria-label={t.zoomOut}>−</button></div>
              <div className="north-mark"><span>N</span><b>↑</b></div>
              {view === "3d" && <div className="orbit-hint">{t.orbitHint}</div>}
              {loading && <div className="map-loading"><span className="loader" /><span>{t.loadingTerrain}</span></div>}
              {tooltip && <div className="map-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>{tooltip.text}</div>}
            </div>
            <div className="map-footer">
              <span><i className="footer-dot" /> {t.studyArea}</span>
              <span>{t.workResolution} <b>{Number(terrain?.resolucion_m || 20).toFixed(1)} m/{language === "en" ? "cell" : "celda"}*</b></span>
              <span className="map-footer-note">{hasGeoreferencedDtm ? t.dtmSourceNote : "*Simulated resolution; not a validated cartographic scale"}</span>
            </div>
          </div>

          <section className="profile-card panel">
            <div className="profile-header">
              <div><span className="eyebrow">{t.profile}</span><h2>{t.profileTitle}</h2></div>
              <div className="distance-total"><strong>{distanceText}</strong><span>{t.estimatedDistance}</span></div>
            </div>
            <div className="profile-chart-wrap">
              <canvas ref={profileCanvasRef} id="profile-chart" aria-label={t.profileTitle} />
              {!route?.tramos?.length && <div className="profile-empty">{t.noProfile}</div>}
            </div>
            <div className="profile-footer"><span>{hasGeoreferencedDtm ? t.dtmProfile : "EXPERIMENTAL VISUAL MODEL"}</span><span id="profile-range">{profileRange ? `${t.modelRange}: ${profileRange.min.toFixed(1)}–${profileRange.max.toFixed(1)} m` : t.noProfileAvailable}</span></div>
          </section>
          <div className="safety-notice"><span>ⓘ</span><p>{t.safetyNotice}</p></div>
        </section>

        <aside className="mission-rail">
          <section className="panel mission-card">
            <div className="rail-heading"><span className="eyebrow">{t.missionState}</span><span className={`status-pill ${route ? isViable ? "ok" : "error" : ""}`}>{missionStatus}</span></div>
            <div className="mission-message">{route ? (isViable ? t.approvedMessage : route.alerta || "This traverse is not viable under the selected scenario.") : t.configureMission}</div>
            <div className="metric-list">
              <Metric id="metric-distance" icon="↔" color="orange" label={t.totalDistance}>{distanceText}</Metric>
              <Metric id="metric-time" icon="◷" color="cyan" label={t.estimatedTime}>{route ? `${Math.round(totals.distance / WALKING_SPEED_METERS_PER_MINUTE)} min*` : "—"}</Metric>
              <Metric id="metric-o2" icon="⌁" color="yellow" label={t.oxygen}>{route ? `${Number(route.o2_final_pct || 0).toFixed(1)} %` : "—"}</Metric>
              <Metric id="metric-radiation" icon="◉" color="violet" label={t.radiationIndex}>{route ? `${totals.radiation.toFixed(3)} ${language === "en" ? "index" : "índice"}*` : "—"}</Metric>
            </div>
            <div className="mission-divider" />
            <SectionTitle number="04">{t.segments}</SectionTitle>
            <div className="segment-list">
              {route?.tramos?.length ? route.tramos.map((segment, index) => (
                <Segment key={`${segment.tramo}-${index}`} segment={segment} index={index} />
              )) : <div className="empty-segments">{t.noSegments}</div>}
            </div>
            {route?.evacuacion_tormenta && (
              <div className="evacuation-card">
                <div className="evacuation-header">
                  <span className="evac-badge">⚡ {t.evacuationProtocol}</span>
                  <span className="evac-status">{route.evacuacion_tormenta.supervivencia ? t.evacViable : t.evacCritical}</span>
                </div>
                <p>{t.evacuationRouteDesc}</p>
                <div className="evac-metrics">
                  <span>↔ {Number(route.evacuacion_tormenta.distancia_m || 0).toFixed(0)} m</span>
                  <span>⌁ O₂ -{Number(route.evacuacion_tormenta.o2_consumido_pct || 0).toFixed(1)}%</span>
                  <span>◉ {Number(route.evacuacion_tormenta.radiacion_mSv || 0).toFixed(3)} mSv</span>
                </div>
              </div>
            )}
            {route?.tramos?.length > 0 && (
              <button className="button button-quiet export-button" onClick={handleExportPlan}>
                <span>📥 {t.exportPlan}</span>
              </button>
            )}
          </section>
          <section className="panel science-detail">
            <span className="eyebrow">{t.context}</span>
            <h3>{selectedStop?.nombre || t.naturalLab}</h3>
            <p>{selectedStop?.descripcion || t.defaultScience}</p>
            <span className="detail-source">{selectedStop ? t.scienceSource : "NASA · Curiosity / Mars Science Laboratory"}</span>
          </section>
          <section className="panel rad-card">
            <span className="eyebrow">{t.radHistory}</span>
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
            ) : <p className="rad-empty">{t.radUnavailable}</p>}
            <p className="rad-note">
              {radiationData?.observations?.length ? t.radNote : t.radUnavailable}
              {radiationData?.observations?.length
                && radiationData.observations.every(item => item.ubicaciones_validas === 0)
                ? ` ${t.unlocatedRad}`
                : ""}
            </p>
            {radiationData?.omitted_products?.length > 0 && (
              <small className="detail-source">
                {radiationData.omitted_products.length} {t.productsOmitted}
              </small>
            )}
          </section>
          {remsData?.observaciones?.length > 0 && (
            <section className="panel rad-card">
              <span className="eyebrow">{t.remsStation}</span>
              <h3>{t.remsDesc}</h3>
              <div className="rad-observations">
                {remsData.observaciones.map(item => (
                  <div className="rad-observation" key={item.sol}>
                    <span><b>SOL {String(item.sol).padStart(4, "0")}</b><small>{item.estacion} (Ls {item.solar_longitude_deg}°)</small></span>
                    <strong>{item.registros_adquisicion} {t.remsRecords}</strong>
                  </div>
                ))}
              </div>
              <p className="rad-note">
                {remsData.advertencia}
              </p>
            </section>
          )}
          <div className="rail-foot">{t.railFoot}</div>
        </aside>
      </main>
      {notice && <div className="toast visible" role="status" aria-live="polite">{notice}</div>}
    </>
  );
}

function Root() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/planner") return <PlannerApp />;
  if (path === "/instrucciones") return <InstructionsPage />;
  return <LandingPage />;
}

createRoot(document.getElementById("root")).render(<LanguageProvider><Root /></LanguageProvider>);
