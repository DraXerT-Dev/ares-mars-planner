import React, { createContext, useContext, useMemo, useState } from "react";


const messages = {
  es: {
    navHome: "Inicio", navInstructions: "Instrucciones", navPlanner: "Abrir planificador",
    language: "Idioma", simulation: "SIMULACIÓN", help: "AYUDA", mission: "MISIÓN EVA-01",
    center: "CENTRO DE PLANIFICACIÓN", region: "GALE · MONTE SHARP",
    heroKicker: "SISTEMA DE PLANIFICACIÓN EVA · GALE", heroTitle: <>Explora Marte antes<br />de dar el primer paso.</>,
    heroBody: "Diseña una travesía sobre terreno real de Gale, inspecciona el relieve en 2D y 3D y evalúa una misión simulada con datos de NASA y el recorrido de Curiosity.",
    start: "Iniciar planificación", viewInstructions: "Ver instrucciones", scope: "ALCANCE",
    disclaimer: "Herramienta educativa. Radiación, oxígeno y seguridad son modelos experimentales.",
    source: "FUENTE PRINCIPAL", capabilities: "CAPACIDADES DEL PROTOTIPO", capabilitiesTitle: "Una misión legible de principio a fin",
    capabilityItems: [
      ["01", "Terreno HiRISE", "Elevación y pendientes derivadas de un DTM estéreo georreferenciado de Gale."],
      ["02", "Planificación A* y TSP", "Rutas con distancia, oxígeno, índice de radiación y optimización de circuito."],
      ["03", "Contexto de misión", "Recorrido histórico Curiosity, observaciones RAD y puntos científicos educativos."],
      ["04", "Seguridad y Evacuación", "Protocolos de alerta solar, evacuación de emergencia y exportación de telemetría."],
    ],
    educational: "ARES · PROTOTIPO EDUCATIVO", notOperational: "No apto para operaciones reales",
    guide: "GUÍA DE OPERACIÓN", guideTitle: <>Planifica una travesía<br />en ocho pasos.</>,
    guideIntro: "La edición de puntos se realiza en 2D. La vista 3D sirve para inspeccionar el relieve y la ruta calculada.", openMap: "Abrir el mapa",
    steps: [
      ["01", "Ubica la base", "En la vista 2D selecciona Base y haz clic sobre una celda transitable del mapa."],
      ["02", "Añade y edita paradas", "Marca destinos en el mapa o añade objetivos científicos. Puedes eliminar cualquier parada con su botón ✕."],
      ["03", "Optimiza el recorrido", "Activa 'Optimizar orden (TSP)' para que el algoritmo reordene las visitas minimizando la distancia y consumo total."],
      ["04", "Configura las capas", "Superpone la ortoimagen HiRISE, pendientes, puntos científicos y la ruta histórica de Curiosity."],
      ["05", "Calcula la travesía", "Pulsa Calcular travesía para obtener la ida, el retorno y las métricas estimadas de la misión."],
      ["06", "Revisa perfil y telemetría", "Inspecciona el perfil topográfico con la curva superpuesta de reserva de O₂ restante."],
      ["07", "Inspecciona en 3D", "Cambia a 3D, arrastra para orbitar la cámara, usa la rueda para zoom y haz doble clic para reiniciar."],
      ["08", "Simula alerta y exporta", "Activa tormenta solar para consultar la ruta de escape y descarga el plan en JSON con coordenadas reales."],
    ],
    notes: [
      ["LECTURA DEL MAPA", "Rojo indica pendiente extrema o celda bloqueada. La línea naranja es la ruta ARES, la turquesa es Curiosity y la línea roja discontinua es la ruta de evacuación."],
      ["DATOS RAD", "Las mediciones históricas se muestran como contexto temporal. No forman un mapa y no deben interpretarse como una predicción local."],
      ["SEGURIDAD", "El resultado es una simulación educativa y no certifica una EVA ni reemplaza validación científica u operacional."],
    ],
    plannerTitle: "Exploración de Gale", terrainLayers: "CAPAS DEL TERRENO", surface: "Imagen de superficie",
    ortho: "Ortoimagen HiRISE · proyección alineada", elevation: "Elevación y pendiente", dtmSlope: "Pendiente del DTM HiRISE",
    radiation: "Radiación (simulada)", radiationDesc: "Placeholder uniforme · RAD histórico aparte", sciencePoints: "Puntos científicos",
    scienceDesc: "Paradas educativas de referencia", curiosity: "Recorrido histórico Curiosity", unavailable: "Recorrido NASA no disponible",
    design: "DISEÑA LA TRAVESÍA", base: "Base", stop: "Parada", clickBase: "Haz clic en el mapa para ubicar la base.",
    clickStop: "Haz clic en el mapa para añadir una parada.", switch2d: "Cambia a 2D para editar los puntos.", baseEva: "Base EVA",
    noStops: "Aún no hay paradas añadidas.", undo: "Deshacer parada", clear: "Limpiar", storm: "Escenario de tormenta solar",
    stormDesc: "Simula una alerta y retorno de emergencia", calculate: "Calcular travesía", calculating: "Calculando ruta…",
    objectives: "OBJETIVOS CIENTÍFICOS", loadingPoints: "Cargando puntos de interés…", illustrative: "ubicación ilustrativa",
    surfaceMars: "SUPERFICIE MARCIANA", hiriseCrop: "Recorte HiRISE", galeCrater: "Cráter Gale", reset: "Restablecer vista",
    calculatedRoute: "Ruta calculada", sciencePoint: "Punto científico", orbitHint: "ARRASTRA PARA ORBITAR · RUEDA PARA ZOOM · DOBLE CLIC PARA REINICIAR",
    studyArea: "Área de estudio · Gale Crater", workResolution: "Resolución de trabajo", profile: "PERFIL DE LA TRAVESÍA",
    profileTitle: "Elevación a lo largo de la ruta", estimatedDistance: "DISTANCIA ESTIMADA", noProfile: "Calcula una ruta para ver su perfil topográfico.",
    missionState: "ESTADO DE LA MISIÓN", waiting: "EN ESPERA", totalDistance: "Distancia total", estimatedTime: "Tiempo estimado",
    oxygen: "Oxígeno restante*", radiationIndex: "Índice de radiación*", segments: "TRAMOS DE LA RUTA", context: "CONTEXTO CIENTÍFICO",
    naturalLab: "Un laboratorio natural", radHistory: "RAD · MEDICIONES HISTÓRICAS", radUnavailable: "Mediciones RAD no disponibles en este entorno.",
    remsStation: "REMS · ESTACIÓN METEOROLÓGICA", remsDesc: "Rover Environmental Monitoring Station · MSL Curiosity",
    remsRecords: "registros telemetría", remsSeason: "Estación marciana",
    approved: "MISIÓN APROBADA", configureMission: "Configura la base y al menos una parada científica para planificar la travesía.",
    approvedMessage: "Ruta calculada dentro de las restricciones configuradas del modelo demostrativo.",
    regionLabel: "REGIÓN", mars: "MARTE", selectionMode: "Modo de selección del mapa", researchDemo: "DEMO DE INVESTIGACIÓN · DATOS EXPERIMENTALES",
    mapLabel: "Mapa interactivo del terreno de Marte", zoomIn: "Acercar", zoomOut: "Alejar", loadingTerrain: "Cargando datos del terreno",
    dtmProfile: "PERFIL DERIVADO DEL DTM HiRISE", noProfileAvailable: "Sin perfil disponible", modelRange: "Rango del modelo",
    safetyNotice: "Elevación y pendiente derivan del DTM HiRISE del recorte mostrado. Radiación, oxígeno y seguridad de ruta son simulaciones; no usar para operaciones reales.",
    scienceSource: "Parada ilustrativa · Gale / Curiosity", productsOmitted: "producto(s) sin campos compatibles para esta vista.",
    unlocatedRad: "Los archivos no contienen coordenadas válidas; no se geolocalizan.", railFoot: "*El RAD histórico no es un mapa ni entra al coste A*. Tiempo de marcha simulado.",
    navLabel: "Navegación principal", homeLabel: "ARES, inicio", viewMap: "Vista del mapa", dtmSourceNote: "*DTM fuente ~1 m/px; cuadrícula remuestreada.", planetVisual: "Representación del terreno del cráter Gale", addStopFirst: "Añade al menos una parada para calcular la travesía.",
    maxStops: "La misión admite un máximo de 20 paradas.", plannerConnection: "No se pudo conectar con el planificador.", edit2d: "Selecciona o mueve puntos en la vista 2D.",
    noSegments: "Los tramos aparecerán al calcular la travesía.", segment: "Tramo", emergencyReturn: "Retorno de emergencia", refillReturn: "Retorno para recarga",
    destination: "destino", radiationShort: "índice rad.", defaultScience: "Gale conserva rocas sedimentarias que ayudan a reconstruir la historia del agua y los cambios ambientales de Marte.",
    radNote: "Las mediciones se resumen por producto y canal; no forman un mapa ni se incorporan al coste de ruta.",
    evacuationProtocol: "PROTOCOLO DE EVACUACIÓN", evacViable: "RETORNO VIABLE", evacCritical: "RIESGO DE O₂",
    evacuationRouteDesc: "Ruta de retorno directo de emergencia calculada hacia el hábitat.",
    evacCalculated: "Ruta de evacuación calculada con éxito.", triggerEvac: "Simular evacuación directa",
    exportPlan: "Exportar misión (JSON)", exportedSuccess: "Plan de misión descargado.",
    optimizeStops: "Optimizar orden (TSP)", optimizeStopsDesc: "Reordena las paradas para minimizar la distancia total",
    deleteStop: "Eliminar parada", elevationAndO2: "ELEVACIÓN Y O₂ ESTIMADO",
    textureHirise: "HiRISE Orto", textureMonteSharp: "Monte Sharp", textureDem: "DEM Color",
    stops: {
      estratos: ["Afloramiento estratificado", "Sedimentología", "Las capas sedimentarias de Gale conservan indicios de antiguos ambientes con agua."],
      arcillas: ["Zona de minerales arcillosos", "Mineralogía", "Los minerales arcillosos del entorno de Aeolis Mons son compatibles con alteración por agua."],
      dunas: ["Terreno de dunas", "Procesos eólicos", "Las dunas de Gale permiten estudiar arena activa y transporte de sedimentos por el viento."],
    },
  },
  en: {
    navHome: "Home", navInstructions: "Instructions", navPlanner: "Open planner",
    language: "Language", simulation: "SIMULATION", help: "HELP", mission: "EVA MISSION-01",
    center: "MISSION PLANNING CENTER", region: "GALE · MOUNT SHARP",
    heroKicker: "EVA PLANNING SYSTEM · GALE", heroTitle: <>Explore Mars before<br />taking the first step.</>,
    heroBody: "Design a traverse on real Gale terrain, inspect the relief in 2D and 3D, and evaluate a simulated mission with NASA data and Curiosity's historical route.",
    start: "Start planning", viewInstructions: "View instructions", scope: "SCOPE",
    disclaimer: "Educational tool. Radiation, oxygen and safety are experimental models.",
    source: "PRIMARY SOURCE", capabilities: "PROTOTYPE CAPABILITIES", capabilitiesTitle: "A mission you can read from start to finish",
    capabilityItems: [
      ["01", "HiRISE terrain", "Elevation and slopes derived from a georeferenced stereo DTM of Gale."],
      ["02", "A* & TSP Planning", "Traverse routes with distance, oxygen, radiation index and loop optimization."],
      ["03", "Mission context", "Curiosity's historical traverse, RAD observations and educational science points."],
      ["04", "Safety & Evacuation", "Solar alert protocols, emergency evacuation previews, and telemetry export."],
    ],
    educational: "ARES · EDUCATIONAL PROTOTYPE", notOperational: "Not for real-world operations",
    guide: "OPERATIONS GUIDE", guideTitle: <>Plan a traverse<br />in eight steps.</>,
    guideIntro: "Edit points in the 2D view. Use the 3D view to inspect terrain and the calculated route.", openMap: "Open the map",
    steps: [
      ["01", "Place the base", "In the 2D view, select Base and click a traversable cell on the map."],
      ["02", "Add & edit stops", "Mark destinations or add science stops. You can delete any stop using its individual ✕ button."],
      ["03", "Optimize itinerary", "Toggle 'Optimize order (TSP)' so the engine reorders stops to minimize total distance and O₂ consumption."],
      ["04", "Configure layers", "Overlay the HiRISE orthoimage, slope, science points or Curiosity's historical traverse."],
      ["05", "Calculate the traverse", "Select Calculate traverse to obtain outbound and return legs with estimated metrics."],
      ["06", "Review profile & telemetry", "Inspect the elevation profile along with the superimposed remaining O₂ reserve curve."],
      ["07", "Inspect in 3D", "Switch to 3D, drag to orbit the camera, use the wheel to zoom and double-click to reset."],
      ["08", "Simulate alert & export", "Enable solar storm to check the escape route, and download the mission plan as JSON with real coordinates."],
    ],
    notes: [
      ["READING THE MAP", "Red marks extreme slopes or blocked cells. The orange line is the ARES route, cyan is Curiosity, and the dashed red line is the evacuation route."],
      ["RAD DATA", "Historical measurements provide temporal context. They are not a map and must not be read as a local forecast."],
      ["SAFETY", "The result is an educational simulation and does not certify an EVA or replace scientific and operational validation."],
    ],
    plannerTitle: "Gale Exploration", terrainLayers: "TERRAIN LAYERS", surface: "Surface imagery",
    ortho: "HiRISE orthoimage · aligned projection", elevation: "Elevation and slope", dtmSlope: "Slope derived from HiRISE DTM",
    radiation: "Radiation (simulated)", radiationDesc: "Uniform placeholder · historical RAD shown separately", sciencePoints: "Science points",
    scienceDesc: "Educational reference stops", curiosity: "Curiosity historical traverse", unavailable: "NASA traverse unavailable",
    design: "DESIGN THE TRAVERSE", base: "Base", stop: "Stop", clickBase: "Click the map to place the base.",
    clickStop: "Click the map to add a stop.", switch2d: "Switch to 2D to edit points.", baseEva: "EVA Base",
    noStops: "No stops have been added yet.", undo: "Undo stop", clear: "Clear", storm: "Solar storm scenario",
    stormDesc: "Simulates an alert and emergency return", calculate: "Calculate traverse", calculating: "Calculating route…",
    objectives: "SCIENCE OBJECTIVES", loadingPoints: "Loading points of interest…", illustrative: "illustrative location",
    surfaceMars: "MARTIAN SURFACE", hiriseCrop: "HiRISE crop", galeCrater: "Gale Crater", reset: "Reset view",
    calculatedRoute: "Calculated route", sciencePoint: "Science point", orbitHint: "DRAG TO ORBIT · WHEEL TO ZOOM · DOUBLE-CLICK TO RESET",
    studyArea: "Study area · Gale Crater", workResolution: "Working resolution", profile: "TRAVERSE PROFILE",
    profileTitle: "Elevation along the route", estimatedDistance: "ESTIMATED DISTANCE", noProfile: "Calculate a route to view its elevation profile.",
    missionState: "MISSION STATUS", waiting: "STANDBY", totalDistance: "Total distance", estimatedTime: "Estimated time",
    oxygen: "Oxygen remaining*", radiationIndex: "Radiation index*", segments: "ROUTE SEGMENTS", context: "SCIENCE CONTEXT",
    naturalLab: "A natural laboratory", radHistory: "RAD · HISTORICAL MEASUREMENTS", radUnavailable: "RAD measurements are unavailable in this environment.",
    remsStation: "REMS · WEATHER STATION", remsDesc: "Rover Environmental Monitoring Station · MSL Curiosity",
    remsRecords: "telemetry records", remsSeason: "Martian season",
    approved: "MISSION APPROVED", configureMission: "Set the base and at least one science stop to plan a traverse.",
    approvedMessage: "Route calculated within the configured constraints of the demonstration model.",
    regionLabel: "REGION", mars: "MARS", selectionMode: "Map selection mode", researchDemo: "RESEARCH DEMO · EXPERIMENTAL DATA",
    mapLabel: "Interactive map of Martian terrain", zoomIn: "Zoom in", zoomOut: "Zoom out", loadingTerrain: "Loading terrain data",
    dtmProfile: "PROFILE DERIVED FROM HiRISE DTM", noProfileAvailable: "No profile available", modelRange: "Model range",
    safetyNotice: "Elevation and slope are derived from the displayed HiRISE DTM crop. Radiation, oxygen and route safety are simulations; do not use for real operations.",
    scienceSource: "Illustrative stop · Gale / Curiosity", productsOmitted: "product(s) without compatible fields for this view.",
    unlocatedRad: "The files do not contain valid coordinates, so observations are not geolocated.", railFoot: "*Historical RAD is not a map and is not part of A* cost. Walking time is simulated.",
    navLabel: "Main navigation", homeLabel: "ARES, home", viewMap: "Map view", dtmSourceNote: "*Source DTM ~1 m/px; resampled working grid.", planetVisual: "Representation of the terrain at Gale Crater", addStopFirst: "Add at least one stop before calculating the traverse.",
    maxStops: "A mission can include up to 20 stops.", plannerConnection: "Could not connect to the planner.", edit2d: "Select or move points in the 2D view.",
    noSegments: "Route segments will appear after calculating the traverse.", segment: "Segment", emergencyReturn: "Emergency return", refillReturn: "Return for oxygen refill",
    destination: "destination", radiationShort: "rad. index", defaultScience: "Gale preserves sedimentary rocks that help reconstruct the history of water and environmental change on Mars.",
    radNote: "Measurements are summarized by product and channel; they do not form a map and are not included in route cost.",
    evacuationProtocol: "EVACUATION PROTOCOL", evacViable: "RETURN VIABLE", evacCritical: "O₂ RISK",
    evacuationRouteDesc: "Direct emergency return route calculated back to habitat.",
    evacCalculated: "Emergency evacuation route calculated successfully.", triggerEvac: "Simulate direct evacuation",
    exportPlan: "Export mission (JSON)", exportedSuccess: "Mission plan downloaded.",
    optimizeStops: "Optimize order (TSP)", optimizeStopsDesc: "Reorder stops to minimize total traverse distance",
    deleteStop: "Delete stop", elevationAndO2: "ELEVATION & ESTIMATED O₂",
    textureHirise: "HiRISE Ortho", textureMonteSharp: "Mount Sharp", textureDem: "DEM Color",
    stops: {
      estratos: ["Layered outcrop", "Sedimentology", "Gale's sedimentary layers preserve evidence of ancient environments involving water."],
      arcillas: ["Clay-bearing region", "Mineralogy", "Clay minerals around Aeolis Mons are consistent with alteration by water."],
      dunas: ["Dune field", "Aeolian processes", "Gale's dunes support the study of active sand and wind-driven sediment transport."],
    },
  },
};

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => localStorage.getItem("ares-language") || "en");
  const value = useMemo(() => ({
    language,
    setLanguage(next) {
      localStorage.setItem("ares-language", next);
      document.documentElement.lang = next;
      setLanguageState(next);
    },
    t: messages[language] || messages.es,
  }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function LanguageSwitch() {
  const { language, setLanguage, t } = useLanguage();
  return (
    <div className="language-switch" role="group" aria-label={t.language}>
      <button className={language === "es" ? "active" : ""} onClick={() => setLanguage("es")}>ES</button>
      <button className={language === "en" ? "active" : ""} onClick={() => setLanguage("en")}>EN</button>
    </div>
  );
}
