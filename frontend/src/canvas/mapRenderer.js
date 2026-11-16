import { getGridDimensions } from "./coordinates";
import { drawIsometric } from "./isometricRenderer";


export function createDemColorCanvas(terrain) {
  if (!terrain?.elevacion?.length) return null;
  const rows = terrain.elevacion.length;
  const columns = terrain.elevacion[0].length;
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext("2d");
  const imgData = ctx.createImageData(columns, rows);
  const data = imgData.data;

  const range = terrain.elevationRange || [-4500, -3500];
  const minElev = range[0];
  const maxElev = range[1];
  const span = Math.max(1, maxElev - minElev);

  function interpolateColor(t) {
    const val = Math.max(0, Math.min(1, t));
    let r, g, b;
    if (val < 0.25) {
      const f = val / 0.25;
      r = 20 + f * 15;
      g = 50 + f * 95;
      b = 130 + f * 20;
    } else if (val < 0.5) {
      const f = (val - 0.25) / 0.25;
      r = 35 + f * 45;
      g = 145 + f * 35;
      b = 150 - f * 70;
    } else if (val < 0.75) {
      const f = (val - 0.5) / 0.25;
      r = 80 + f * 130;
      g = 180 - f * 10;
      b = 80 - f * 20;
    } else {
      const f = (val - 0.75) / 0.25;
      r = 210 - f * 40;
      g = 170 - f * 100;
      b = 60 - f * 15;
    }
    return [Math.round(r), Math.round(g), Math.round(b)];
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const elev = terrain.elevacion[r][c];
      const norm = (elev - minElev) / span;
      const [cr, cg, cb] = interpolateColor(norm);
      const idx = (r * columns + c) * 4;
      const isImpassable = terrain.intransitable && terrain.intransitable[r][c];
      const shade = isImpassable ? 0.72 : 1.0;

      data[idx] = Math.round(cr * shade);
      data[idx + 1] = Math.round(cg * shade);
      data[idx + 2] = Math.round(cb * shade);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}


function gridToScreen(point, geometry, terrain) {
  const { rows, columns } = getGridDimensions(terrain);
  return [
    geometry.left + (point[1] / (columns - 1)) * geometry.size,
    geometry.top + (point[0] / (rows - 1)) * geometry.size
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

export function drawMap(
  context, canvas, image, terrain, route, stops, habitat, waypoints, layers, view, zoom, orbit, curiosityRoute = null
) {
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
    drawIsometric(
      context, terrain, route, stops, habitat, waypoints, layers, zoom, width, height, orbit, curiosityRoute
    );
    return;
  }

  const size = Math.min(width, height) * zoom;
  const { rows, columns } = getGridDimensions(terrain);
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
    const cellWidth = size / columns;
    const cellHeight = size / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        if (layers.elevation) {
          const slope = terrain.pendiente[row][col];
          context.fillStyle = slope > 25 ? "rgba(224, 93, 73, .52)"
            : slope > 12 ? "rgba(236, 190, 96, .31)" : "rgba(114, 190, 145, .19)";
          context.fillRect(geometry.left + col * cellWidth, geometry.top + row * cellHeight, cellWidth + 0.4, cellHeight + 0.4);
          if (terrain.intransitable[row][col]) {
            context.fillStyle = "rgba(29, 24, 21, .53)";
            context.fillRect(geometry.left + col * cellWidth, geometry.top + row * cellHeight, cellWidth + 0.4, cellHeight + 0.4);
          }
        }
        if (layers.radiation) {
          const value = terrain.radiacion_proxy[row][col];
          context.fillStyle = `rgba(218, ${Math.round(104 + 80 * (1 - value))}, 78, ${0.08 + value * 0.28})`;
          context.fillRect(geometry.left + col * cellWidth, geometry.top + row * cellHeight, cellWidth + 0.4, cellHeight + 0.4);
        }
      }
    }
  }

  const drawPath = points => {
    if (points.length < 2) return;
    context.beginPath();
    points.forEach((point, index) => {
      const [x, y] = gridToScreen(point, geometry, terrain);
      if (index) context.lineTo(x, y); else context.moveTo(x, y);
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
  if (layers.curiosity) {
    context.save();
    context.setLineDash([7, 5]);
    context.strokeStyle = "#71d4cc";
    context.lineWidth = Math.max(1.5, size / 420);
    context.lineJoin = "round";
    context.lineCap = "round";
    context.shadowColor = "#0c1715";
    context.shadowBlur = 5;
    (curiosityRoute?.segments || []).forEach(points => {
      if (points.length < 2) return;
      context.beginPath();
      points.forEach((point, index) => {
        const [x, y] = gridToScreen(point, geometry, terrain);
        if (index) context.lineTo(x, y); else context.moveTo(x, y);
      });
      context.stroke();
    });
    context.restore();
  }
  if (route?.tramos?.length) route.tramos.forEach(segment => drawPath(segment.ruta || []));
  else if (waypoints.length) drawPath([habitat, ...waypoints]);

  const evacuation = route?.evacuacion_tormenta;
  if (evacuation?.ruta?.length) {
    context.save();
    context.setLineDash([6, 4]);
    context.strokeStyle = "#ff4d4d";
    context.lineWidth = Math.max(2.5, size / 240);
    context.lineJoin = "round";
    context.lineCap = "round";
    context.shadowColor = "#380f0f";
    context.shadowBlur = 8;
    context.beginPath();
    evacuation.ruta.forEach((point, index) => {
      const [x, y] = gridToScreen(point, geometry, terrain);
      if (index) context.lineTo(x, y); else context.moveTo(x, y);
    });
    context.stroke();
    context.restore();
  }

  const drawMarker = (point, color, label) => {
    const [x, y] = gridToScreen(point, geometry, terrain);
    drawPin(context, x, y, color, label);
  };
  if (evacuation?.punto_alerta) {
    drawMarker(evacuation.punto_alerta, "#ff4d4d", "ALERTA EVAC");
  }
  if (layers.geology) stops.forEach((stop, index) =>
    drawMarker(stop.posicion, "#edcc75", `${String(index + 1).padStart(2, "0")}  ${stop.nombre}`)
  );
  waypoints.forEach((point, index) => drawMarker(point, "#edcc75", `PARADA ${index + 1}`));
  drawMarker(habitat, "#92d8d1", "BASE EVA");
  context.restore();
}
