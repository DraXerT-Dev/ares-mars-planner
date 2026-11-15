import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../static/styles.css";
import { getInitialData, planMission } from "./api/aresApi";
import { LayerToggle, Metric, SectionTitle, Segment } from "./components/MissionUi";
import { DEFAULT_GRID_SIZE, EMPTY_SEGMENTS, INITIAL_HABITAT, MAX_WAYPOINTS, WALKING_SPEED_METERS_PER_MINUTE } from "./config/mission";

let GRID_SIZE = DEFAULT_GRID_SIZE;

function gridToScreen(point, geometry) {
  return [
    geometry.left + (point[1] / (GRID_SIZE - 1)) * geometry.size,
    geometry.top + (point[0] / (GRID_SIZE - 1)) * geometry.size
  ];
}

function drawPin(context, x, y, color, label) {
  context.beginPath();
  context.arc(x, y, 7, 0, Math.PI * 2);
  context.fillStyle = "#1a1b17";
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = color;
  context.stroke();
  context.beginPath();
  context.arc(x, y, 2.4, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
  context.font = "600 9px 'DM Sans', sans-serif";
  const width = context.measureText(label).width + 13;
  context.fillStyle = "#171814e8";
  context.fillRect(x + 11, y - 10, width, 19);
  context.fillStyle = "#f3eee4";
  context.fillText(label, x + 17, y + 3);
}

function drawIsometric(context, terrain, route, stops, habitat, waypoints, layers, zoom, width, height) {
  const step = 5;
  const background = context.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, "#272722");
  background.addColorStop(1, "#171815");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  const range = terrain.elevationRange;
  const project = (row, col) => {
    const elevation = terrain.elevacion[row][col];
    const normalized = (elevation - range[0]) / (range[1] - range[0] || 1);
    const unitX = Math.min(width / 470, height / 350) * zoom;
    const unitY = unitX * 0.46;
    const z = normalized * unitX * 65;
    return [
      width * 0.5 + (col - row) * unitX,
      height * 0.43 + (col + row - GRID_SIZE) * unitY - z
    ];
  };
  const terrainColor = value => `hsl(${18 + value * 13}, 28%, ${24 + value * 22}%)`;

  for (let row = 0; row < GRID_SIZE - step; row += step) {
    for (let col = 0; col < GRID_SIZE - step; col += step) {
      const corners = [
        project(row, col),
        project(row, col + step),
        project(row + step, col + step),
        project(row + step, col)
      ];
      const normalized = (terrain.elevacion[row][col] - range[0]) / (range[1] - range[0] || 1);
      context.beginPath();
      corners.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
      context.closePath();
      if (layers.radiation) {
        const risk = terrain.radiacion_proxy[row][col];
        context.fillStyle = `rgba(220, ${Math.round(103 + 82 * (1 - risk))}, 76, .82)`;
      } else if (layers.elevation) {
        const slope = terrain.pendiente[row][col];
        context.fillStyle = slope > 25 ? "#9e5447" : slope > 12 ? "#aa8451" : terrainColor(normalized);
      } else {
        context.fillStyle = terrainColor(normalized);
      }
      context.fill();
      context.strokeStyle = "rgba(253, 220, 184, .11)";
      context.lineWidth = 0.55;
      context.stroke();
    }
  }

  const drawPath = points => {
    if (points.length < 2) return;
    context.beginPath();
    points.forEach((point, index) => {
      const [x, y] = project(point[0], point[1]);
      if (index) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.strokeStyle = "#ffad78";
    context.lineWidth = 3;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.shadowColor = "#170c08";
    context.shadowBlur = 9;
    context.stroke();
    context.shadowBlur = 0;
  };

  if (route?.tramos?.length) route.tramos.forEach(segment => drawPath(segment.ruta || []));
  else if (waypoints.length) drawPath([habitat, ...waypoints]);

  const drawMarker = (point, color, label) => {
    const [x, y] = project(point[0], point[1]);
    context.beginPath();
    context.ellipse(x, y, 7, 4, 0, 0, Math.PI * 2);
    context.fillStyle = "#171815";
    context.fill();
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = color;
    context.font = "600 8px 'DM Mono', monospace";
    context.fillText(label, x + 9, y - 5);
  };

  if (layers.geology) stops.forEach((stop, index) => drawMarker(stop.posicion, "#edcc75", String(index + 1).padStart(2, "0")));
  waypoints.forEach((point, index) => drawMarker(point, "#edcc75", String(index + 1).padStart(2, "0")));
  drawMarker(habitat, "#92d8d1", "BASE");
}

function drawMap(context, canvas, image, terrain, route, stops, habitat, waypoints, layers, view, zoom) {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = rect.width;
  const height = rect.height;
  const pixelWidth = Math.max(1, Math.round(width * ratio));
  const pixelHeight = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#191b17";
  context.fillRect(0, 0, width, height);
  if (!terrain) return;

  if (view === "3d") {
    drawIsometric(context, terrain, route, stops, habitat, waypoints, layers, zoom, width, height);
    return;
  }

  const size = Math.min(width, height) * zoom;
  const geometry = { size, left: (width - size) / 2, top: (height - size) / 2 };
  context.save();
  context.beginPath();
  context.rect(Math.max(0, geometry.left), Math.max(0, geometry.top), Math.min(width, size), Math.min(height, size));
  context.clip();
  if (layers.image && image?.complete) {
    context.globalAlpha = 0.84;
    context.drawImage(image, geometry.left, geometry.top, size, size);
    context.globalAlpha = 1;
  } else {
    context.fillStyle = "#363831";
    context.fillRect(geometry.left, geometry.top, size, size);
  }

  if (layers.elevation || layers.radiation) {
    const cellSize = size / GRID_SIZE;
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        if (layers.elevation) {
          const slope = terrain.pendiente[row][col];
          context.fillStyle = slope > 25
            ? "rgba(224, 93, 73, .52)"
            : slope > 12
              ? "rgba(236, 190, 96, .31)"
              : "rgba(114, 190, 145, .19)";
          context.fillRect(geometry.left + col * cellSize, geometry.top + row * cellSize, cellSize + 0.4, cellSize + 0.4);
          if (terrain.intransitable[row][col]) {
            context.fillStyle = "rgba(29, 24, 21, .53)";
            context.fillRect(geometry.left + col * cellSize, geometry.top + row * cellSize, cellSize + 0.4, cellSize + 0.4);
          }
        }
        if (layers.radiation) {
          const value = terrain.radiacion_proxy[row][col];
          context.fillStyle = `rgba(218, ${Math.round(104 + 80 * (1 - value))}, 78, ${0.08 + value * 0.28})`;
          context.fillRect(geometry.left + col * cellSize, geometry.top + row * cellSize, cellSize + 0.4, cellSize + 0.4);
        }
      }
    }
  }

  const drawPath = points => {
    if (points.length < 2) return;
    context.beginPath();
    points.forEach((point, index) => {
      const [x, y] = gridToScreen(point, geometry);
      if (index) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.strokeStyle = "#ffad78";
    context.lineWidth = Math.max(2, size / 260);
    context.lineJoin = "round";
    context.lineCap = "round";
    context.shadowColor = "#1b1009";
    context.shadowBlur = 7;
    context.stroke();
    context.shadowBlur = 0;
  };

  if (route?.tramos?.length) route.tramos.forEach(segment => drawPath(segment.ruta || []));
  else if (waypoints.length) drawPath([habitat, ...waypoints]);

  const drawMarker = (point, color, label) => {
    const [x, y] = gridToScreen(point, geometry);
    drawPin(context, x, y, color, label);
  };
  if (layers.geology) stops.forEach((stop, index) =>
    drawMarker(stop.posicion, "#edcc75", `${String(index + 1).padStart(2, "0")}  ${stop.nombre}`)
  );
  waypoints.forEach((point, index) => drawMarker(point, "#edcc75", `PARADA ${index + 1}`));
  drawMarker(habitat, "#92d8d1", "BASE EVA");
  context.restore();
}

function drawProfile(context, canvas, terrain, route) {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = rect.width;
  const height = rect.height;
  const pixelWidth = Math.max(1, Math.round(width * ratio));
  const pixelHeight = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  if (!terrain || !route?.tramos?.length) return null;

  const points = [];
  route.tramos.forEach(segment => (segment.ruta || []).forEach(point => {
    const previous = points[points.length - 1];
    if (!previous || previous[0] !== point[0] || previous[1] !== point[1]) points.push(point);
  }));
  if (points.length < 2) return null;

  const values = points.map(([row, col]) => terrain.elevacion[row][col]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = { left: 37, right: 12, top: 12, bottom: 20 };
  const chartWidth = Math.max(1, width - padding.left - padding.right);
  const chartHeight = Math.max(1, height - padding.top - padding.bottom);
  context.strokeStyle = "rgba(221, 218, 204, .13)";
  context.fillStyle = "#8b8e84";
  context.font = "8px 'DM Mono', monospace";
  for (let index = 0; index < 3; index++) {
    const y = padding.top + chartHeight * index / 2;
    context.beginPath();
    context.setLineDash([2, 4]);
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.setLineDash([]);
    context.fillText(`${(max - (max - min) * index / 2).toFixed(0)} m`, 1, y + 3);
  }
  const coordinates = values.map((value, index) => [
    padding.left + chartWidth * index / (values.length - 1),
    padding.top + chartHeight * (1 - (value - min) / (max - min || 1))
  ]);
  const fill = context.createLinearGradient(0, padding.top, 0, height);
  fill.addColorStop(0, "rgba(243, 146, 92, .35)");
  fill.addColorStop(1, "rgba(243, 146, 92, 0)");
  context.beginPath();
  coordinates.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
  context.lineTo(coordinates.at(-1)[0], height - padding.bottom);
  context.lineTo(coordinates[0][0], height - padding.bottom);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  context.beginPath();
  coordinates.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
  context.strokeStyle = "#f5a474";
  context.lineWidth = 2;
  context.stroke();
  coordinates.forEach(([x, y], index) => {
    if (index === 0 || index === coordinates.length - 1 || index % Math.ceil(coordinates.length / 7) === 0) {
      context.beginPath();
      context.arc(x, y, 2.3, 0, Math.PI * 2);
      context.fillStyle = "#f5d4bd";
      context.fill();
    }
  });
  return { min, max };
}

function App() {
  const [terrain, setTerrain] = useState(null);
  const [stops, setStops] = useState([]);
  const [image, setImage] = useState(null);
  const [habitat, setHabitat] = useState(INITIAL_HABITAT);
  const [waypoints, setWaypoints] = useState([]);
  const [mode, setMode] = useState("habitat");
  const [view, setView] = useState("2d");
  const [route, setRoute] = useState(null);
  const [selectedStop, setSelectedStop] = useState(null);
  const [storm, setStorm] = useState(false);
  const [layers, setLayers] = useState({ image: true, elevation: false, radiation: false, geology: true });
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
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
        const { terrain: terrainData, stops: stopsData } = await getInitialData();
        GRID_SIZE = terrainData.width || DEFAULT_GRID_SIZE;
        const values = terrainData.elevacion.flat();
        if (!active) return;
        terrainData.elevationRange = [Math.min(...values), Math.max(...values)];
        setTerrain(terrainData);
        setStops(stopsData);
        const reference = new Image();
        reference.onload = () => {
          if (active) setImage(reference);
        };
        reference.onerror = () => {
          if (active) setNotice("No se cargó la imagen de referencia; se mostrará el modelo de relieve.");
        };
        reference.src = "/assets/optica_hirise.jpg";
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
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return undefined;
    const context = canvas.getContext("2d");
    const render = () => drawMap(context, canvas, image, terrain, route, stops, habitat, waypoints, layers, view, zoom);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [image, terrain, route, stops, habitat, waypoints, layers, view, zoom]);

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

  const clearRoute = useCallback(() => setRoute(null), []);

  function setLayer(name, checked) {
    setLayers(current => ({ ...current, [name]: checked }));
  }

  function resetMission() {
    setWaypoints([]);
    setSelectedStop(null);
    clearRoute();
  }

  function addStop(stop) {
    if (waypoints.length >= MAX_WAYPOINTS) {
      setNotice(`La misión admite un máximo de ${MAX_WAYPOINTS} paradas.`);
      return;
    }
    setMode("waypoint");
    setWaypoints(current => [...current, [...stop.posicion]]);
    setSelectedStop(stop);
    clearRoute();
  }

  function handleMapClick(event) {
    if (!terrain) return;
    if (view !== "2d") {
      setNotice("Selecciona o mueve puntos en la vista 2D.");
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height) * zoom;
    const left = (rect.width - size) / 2;
    const top = (rect.height - size) / 2;
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < left || y < top || x > left + size || y > top + size) return;
    const point = [
      Math.max(1, Math.min(GRID_SIZE - 2, Math.round(((y - top) / size) * (GRID_SIZE - 1)))),
      Math.max(1, Math.min(GRID_SIZE - 2, Math.round(((x - left) / size) * (GRID_SIZE - 1))))
    ];
    if (mode === "habitat") setHabitat(point);
    else if (waypoints.length >= MAX_WAYPOINTS) {
      setNotice(`La misión admite un máximo de ${MAX_WAYPOINTS} paradas.`);
      return;
    } else setWaypoints(current => [...current, point]);
    setSelectedStop(null);
    clearRoute();
  }

  function handleMapMove(event) {
    if (!terrain || view !== "2d") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height) * zoom;
    const left = (rect.width - size) / 2;
    const top = (rect.height - size) / 2;
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < left || y < top || x > left + size || y > top + size) {
      setTooltip(null);
      return;
    }
    const point = [
      Math.max(1, Math.min(GRID_SIZE - 2, Math.round(((y - top) / size) * (GRID_SIZE - 1)))),
      Math.max(1, Math.min(GRID_SIZE - 2, Math.round(((x - left) / size) * (GRID_SIZE - 1))))
    ];
    const slope = terrain.pendiente[point[0]][point[1]];
    const risk = terrain.radiacion_proxy[point[0]][point[1]];
    setCursor(`CELDA ${point[0]} · ${point[1]}`);
    setTooltip({
      text: `Celda ${point.join(", ")} · pendiente ${slope.toFixed(1)}° · índice de riesgo ${risk.toFixed(2)} (proxy)`,
      x: Math.min(rect.width - 220, x + 12),
      y: Math.min(rect.height - 52, y + 10)
    });
  }

  async function calculateRoute() {
    if (!waypoints.length) {
      setNotice("Añade al menos una parada para calcular la travesía.");
      return;
    }
    setBusy(true);
    try {
      const data = await planMission({ habitat, waypoints, tormenta_solar: storm });
      setRoute(data);
    } catch (error) {
      setNotice(error.message || "No se pudo conectar con el planificador.");
    } finally {
      setBusy(false);
    }
  }

  const totals = (route?.tramos || []).reduce((result, segment) => ({
    distance: result.distance + (Number(segment.distancia_m) || 0),
    radiation: result.radiation + (Number(segment.radiacion_mSv) || 0)
  }), { distance: 0, radiation: 0 });
  const distanceKm = totals.distance / 1000;
  const distanceText = route ? `${distanceKm.toFixed(2)} km` : "—";
  const missionStatus = route?.estado ? route.estado.replaceAll("_", " ") : "EN ESPERA";
  const isViable = Boolean(route?.viable);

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
            <LayerToggle icon="◈" iconClass="icon-image" label="Imagen de superficie" description="Referencia visual · HiRISE" checked={layers.image} onChange={value => setLayer("image", value)} />
            <LayerToggle icon="⌁" iconClass="icon-elevation" label="Elevación y pendiente" description="Modelo visual · demostración" checked={layers.elevation} onChange={value => setLayer("elevation", value)} />
            <LayerToggle icon="◉" iconClass="icon-radiation" label="Radiación estimada" description="Proxy experimental · no medición local" checked={layers.radiation} onChange={value => setLayer("radiation", value)} />
            <LayerToggle icon="◇" iconClass="icon-geology" label="Puntos científicos" description="Paradas educativas de referencia" checked={layers.geology} onChange={value => setLayer("geology", value)} />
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
              <button className="button button-quiet" onClick={() => { setWaypoints(current => current.slice(0, -1)); clearRoute(); }}>Deshacer parada</button>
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
                <button className="science-stop" key={stop.id} onClick={() => addStop(stop)}>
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
              <div className="map-title"><span className="eyebrow">SUPERFICIE MARCIANA</span><h2>Monte Sharp <span>·</span> Cráter Gale</h2></div>
              <div className="map-actions">
                <div className="view-switch" role="group" aria-label="Vista del mapa">
                  <button className={`view-button ${view === "2d" ? "active" : ""}`} onClick={() => setView("2d")}>2D</button>
                  <button className={`view-button ${view === "3d" ? "active" : ""}`} onClick={() => setView("3d")}>3D</button>
                </div>
                <button className="icon-button" onClick={() => setZoom(1)} title="Restablecer vista" aria-label="Restablecer vista">⟳</button>
              </div>
            </div>
            <div className="map-stage">
              <canvas ref={mapCanvasRef} id="terrain-map" onClick={handleMapClick} onMouseMove={handleMapMove} onMouseLeave={() => setTooltip(null)} aria-label="Mapa interactivo del terreno de Marte" />
              <div className="map-coordinates"><span className="coordinate-cross">⌖</span> {cursor}</div>
              <div className="map-legend"><span className="legend-line" /> Ruta calculada <span className="legend-pin" /> Punto científico</div>
              <div className="map-tools"><button onClick={() => setZoom(value => Math.min(1.7, value + 0.15))} aria-label="Acercar">+</button><button onClick={() => setZoom(value => Math.max(0.75, value - 0.15))} aria-label="Alejar">−</button></div>
              <div className="north-mark"><span>N</span><b>↑</b></div>
              {loading && <div className="map-loading"><span className="loader" /><span>Cargando datos del terreno</span></div>}
              {tooltip && <div className="map-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>{tooltip.text}</div>}
            </div>
            <div className="map-footer">
              <span><i className="footer-dot" /> Área de estudio · Gale Crater</span>
              <span>Resolución de trabajo <b>{terrain?.resolucion_m || 20} m/celda*</b></span>
              <span className="map-footer-note">*Resolución de simulación, no escala cartográfica validada</span>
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
            <div className="profile-footer"><span>MODELO VISUAL EXPERIMENTAL</span><span id="profile-range">{profileRange ? `Rango del modelo: ${profileRange.min.toFixed(1)}–${profileRange.max.toFixed(1)} m` : "Sin perfil disponible"}</span></div>
          </section>
          <div className="safety-notice"><span>ⓘ</span><p>Prototipo educativo. Las capas y métricas son estimaciones visuales: no deben usarse para operaciones reales ni interpretarse como garantía de supervivencia.</p></div>
        </section>

        <aside className="mission-rail">
          <section className="panel mission-card">
            <div className="rail-heading"><span className="eyebrow">ESTADO DE LA MISIÓN</span><span className={`status-pill ${route ? isViable ? "ok" : "error" : ""}`}>{missionStatus}</span></div>
            <div className="mission-message">{route ? (isViable ? "Ruta calculada dentro de las restricciones configuradas del modelo demostrativo." : route.alerta || "El modelo no considera viable esta travesía. Revisa las paradas o el escenario.") : "Configura la base y al menos una parada científica para planificar la travesía."}</div>
            <div className="metric-list">
              <Metric id="metric-distance" icon="↔" color="orange" label="Distancia total">{distanceText}</Metric>
              <Metric id="metric-time" icon="◷" color="cyan" label="Tiempo estimado">{route ? `${Math.max(1, Math.round(totals.distance / WALKING_SPEED_METERS_PER_MINUTE))} min*` : "—"}</Metric>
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
          <div className="rail-foot">*Radiación sin calibrar · tiempo supone 50 m/min · no es telemetría real</div>
        </aside>
      </main>
      {notice && <div className="toast visible" role="status" aria-live="polite">{notice}</div>}
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
