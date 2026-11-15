import { getGridDimensions } from "./coordinates";


export const DEFAULT_ORBIT = Object.freeze({ rotation: Math.PI / 4, tilt: 0.46 });

export function drawIsometric(
  context, terrain, route, stops, habitat, waypoints, layers, zoom, width, height, orbit = DEFAULT_ORBIT,
  curiosityRoute = null
) {
  const step = 5;
  const { rows, columns } = getGridDimensions(terrain);
  const background = context.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, "#272722");
  background.addColorStop(1, "#171815");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  const range = terrain.elevationRange;
  const angle = orbit.rotation ?? DEFAULT_ORBIT.rotation;
  const tilt = orbit.tilt ?? DEFAULT_ORBIT.tilt;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const project = (row, col) => {
    const elevation = terrain.elevacion[row][col];
    const normalized = (elevation - range[0]) / (range[1] - range[0] || 1);
    const unitX = Math.min(width / 470, height / 350) * zoom * Math.SQRT2;
    const centeredX = col - (columns - 1) / 2;
    const centeredY = row - (rows - 1) / 2;
    const rotatedX = centeredX * cosine - centeredY * sine;
    const rotatedY = centeredX * sine + centeredY * cosine;
    const z = normalized * (unitX / Math.SQRT2) * 65;
    return [
      width * 0.5 + rotatedX * unitX,
      height * 0.48 + rotatedY * unitX * tilt - z
    ];
  };
  const terrainColor = value => `hsl(${18 + value * 13}, 28%, ${24 + value * 22}%)`;

  for (let row = 0; row < rows - step; row += step) {
    for (let col = 0; col < columns - step; col += step) {
      const corners = [
        project(row, col), project(row, col + step),
        project(row + step, col + step), project(row + step, col)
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
      } else context.fillStyle = terrainColor(normalized);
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

  if (layers.curiosity) {
    context.save();
    context.setLineDash([7, 5]);
    context.strokeStyle = "#71d4cc";
    context.lineWidth = 2;
    context.lineJoin = "round";
    context.lineCap = "round";
    (curiosityRoute?.segments || []).forEach(points => {
      if (points.length < 2) return;
      context.beginPath();
      points.forEach((point, index) => {
        const [x, y] = project(point[0], point[1]);
        if (index) context.lineTo(x, y);
        else context.moveTo(x, y);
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
    context.setLineDash([5, 4]);
    context.strokeStyle = "#ff4d4d";
    context.lineWidth = 2.5;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.beginPath();
    evacuation.ruta.forEach((point, index) => {
      const [x, y] = project(point[0], point[1]);
      if (index) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.stroke();
    context.restore();
  }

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

  if (evacuation?.punto_alerta) {
    drawMarker(evacuation.punto_alerta, "#ff4d4d", "EVAC");
  }

  if (layers.geology) stops.forEach((stop, index) =>
    drawMarker(stop.posicion, "#edcc75", String(index + 1).padStart(2, "0"))
  );
  waypoints.forEach((point, index) =>
    drawMarker(point, "#edcc75", String(index + 1).padStart(2, "0"))
  );
  drawMarker(habitat, "#92d8d1", "BASE");
}
