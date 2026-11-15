export function buildOxygenCurve(segments) {
  let currentO2 = 100.0;
  let previousPoint = null;
  const curve = [];

  segments.forEach(segment => {
    const points = segment.ruta || [];
    const targetO2 = Number(segment.o2_restante_pct ?? currentO2);
    const startO2 = currentO2;
    points.forEach((point, index) => {
      if (previousPoint && point[0] === previousPoint[0] && point[1] === previousPoint[1]) return;
      const fraction = points.length > 1 ? index / (points.length - 1) : 1;
      curve.push(startO2 + (targetO2 - startO2) * fraction);
      previousPoint = point;
    });
    currentO2 = targetO2;
  });

  return curve;
}

export function drawProfile(context, canvas, terrain, route) {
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

  const o2Curve = buildOxygenCurve(route.tramos);

  if (o2Curve.length === coordinates.length) {
    context.save();
    context.setLineDash([3, 3]);
    context.strokeStyle = "#82d4bb";
    context.lineWidth = 1.6;
    context.beginPath();
    o2Curve.forEach((o2Val, idx) => {
      const x = coordinates[idx][0];
      const normalizedO2 = Math.max(0, Math.min(1, o2Val / 100.0));
      const y = padding.top + chartHeight * (1 - normalizedO2);
      if (idx === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
    context.restore();

    context.fillStyle = "#82d4bb";
    context.fillText("O₂ 100%", width - padding.right - 35, padding.top + 9);
    context.fillText(`O₂ ${o2Curve[o2Curve.length - 1].toFixed(0)}%`, width - padding.right - 30, height - padding.bottom - 3);
  }

  return { min, max };
}
