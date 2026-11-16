async function parseResponse(response, fallbackMessage) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || fallbackMessage);
  return data;
}

async function optionalData(path, fallbackMessage) {
  try {
    const response = await fetch(path);
    const data = await response.json();
    if (!response.ok) return { data: null, error: data.detail || fallbackMessage };
    return { data, error: null };
  } catch (error) {
    return { data: null, error: error.message || fallbackMessage };
  }
}

export async function getInitialData() {
  const [terrainResponse, stopsResponse, curiosityResult, radiationResult, remsResult] = await Promise.all([
    fetch("/api/terreno"),
    fetch("/api/paradas"),
    optionalData("/api/recorrido-curiosity", "No se pudo cargar el recorrido Curiosity."),
    optionalData("/api/observaciones-rad", "No se pudieron cargar las mediciones RAD."),
    optionalData("/api/observaciones-rems", "No se pudieron cargar las observaciones REMS.")
  ]);
  if (!terrainResponse.ok || !stopsResponse.ok) {
    throw new Error("No se pudieron cargar las capas del terreno.");
  }
  const [terrain, stops] = await Promise.all([
    terrainResponse.json(),
    stopsResponse.json()
  ]);
  return {
    terrain,
    stops,
    curiosity: curiosityResult.data,
    radiation: radiationResult.data,
    rems: remsResult.data,
    dataWarnings: [curiosityResult.error, radiationResult.error, remsResult.error].filter(Boolean)
  };
}

export async function planMission(request) {
  const response = await fetch("/api/calcular-ruta", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request)
  });
  return parseResponse(response, "No fue posible calcular la ruta.");
}

export async function calculateEvacuation(request) {
  const response = await fetch("/api/calcular-evacuacion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request)
  });
  return parseResponse(response, "No fue posible calcular la ruta de evacuación.");
}
