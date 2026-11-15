export function getGridDimensions(terrain) {
  return {
    rows: terrain?.height || terrain?.elevacion?.length || 1,
    columns: terrain?.width || terrain?.elevacion?.[0]?.length || 1
  };
}

export function eventToGridPoint(event, terrain, zoom) {
  const rect = event.currentTarget.getBoundingClientRect();
  const size = Math.min(rect.width, rect.height) * zoom;
  const left = (rect.width - size) / 2;
  const top = (rect.height - size) / 2;
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  if (x < left || y < top || x > left + size || y > top + size) return null;

  const { rows, columns } = getGridDimensions(terrain);
  return {
    point: [
      Math.max(1, Math.min(rows - 2, Math.round(((y - top) / size) * (rows - 1)))),
      Math.max(1, Math.min(columns - 2, Math.round(((x - left) / size) * (columns - 1))))
    ],
    rect,
    x,
    y
  };
}
