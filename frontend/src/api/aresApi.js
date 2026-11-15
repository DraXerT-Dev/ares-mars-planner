async function parseResponse(response, fallbackMessage) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || fallbackMessage);
  return data;
}

export async function getInitialData() {
  const [terrainResponse, stopsResponse] = await Promise.all([
    fetch("/api/terreno"),
    fetch("/api/paradas")
  ]);
  if (!terrainResponse.ok || !stopsResponse.ok) {
    throw new Error("No se pudieron cargar las capas del terreno.");
  }
  const [terrain, stops] = await Promise.all([
    terrainResponse.json(),
    stopsResponse.json()
  ]);
  return { terrain, stops };
}

export async function planMission(request) {
  const response = await fetch("/api/calcular-ruta", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request)
  });
  return parseResponse(response, "No fue posible calcular la ruta.");
}
