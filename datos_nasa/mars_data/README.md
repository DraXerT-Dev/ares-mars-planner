# Datos NASA para planificación de rutas — Gale Crater (Curiosity/MSL)

Datos descargados de fuentes oficiales NASA/PDS/USGS para un proyecto de
planificación de rutas y análisis de seguridad en el crater Gale. Este README
documenta **de dónde viene cada dato, cómo se descargó y qué limitaciones tiene**.

---

## 1. Elevación del terreno (DEM/DTM) — base para pendientes y relieve

**Fuente:** HiRISE DTM (PDS Imaging Node, University of Arizona), originalmente
producido vía USGS Astrogeology / ISIS + SOCET Set.

| Campo | Valor |
|---|---|
| Producto | `DTEEC_040770_1755_039280_1755_A01.IMG` |
| Título oficial | "Gale Crater dunes and Curiosity rover" |
| Dataset PDS | `MRO-M-HIRISE-5-DTM-V1.0` |
| Par estéreo | ESP_040770_1755 + ESP_039280_1755 |
| Resolución | **1,0118 m/píxel** (MAP_SCALE) |
| Tamaño | 12.171 × 6.220 píxeles, 32-bit float (PC_REAL) |
| Elevaciones | Metros sobre Mars 2000 Datum; rango válido −4500,73 a −3493,10 m |
| Proyección | Equirectangular planetocéntrica, centro 137,39°E |
| Cobertura | Lat −4,7903° a −4,5826°, Lon 137,3349° a 137,4410° (≈ 6,3 × 23,7 km) |
| Archivo local | `dtm/DTEEC_040770_1755_039280_1755_A01.IMG` (302.839.360 bytes, label PDS3 adjunto) |
| URL original | `https://hirise-pds.lpl.arizona.edu/PDS/DTM/ESP/ORB_040700_040799/ESP_040770_1755_ESP_039280_1755/DTEEC_040770_1755_039280_1755_A01.IMG` |

**Por qué este DTM:** es el único del catálogo HiRISE (~24 DTMs de Gale verificados
en `https://www.uahirise.org/hiwish/maps/dtms.jsp`) que cubre la franja inicial del
recorrido de Curiosity (Bradbury Landing, sol 3, 137,44°E / −4,59°) con buena
resolución y tamaño razonable. El área actual del rover (−4,83°, sols >4000)
queda **fuera** de este DTM; para esa zona hay otros DTMs listados abajo.

**Cómo derivar pendientes (método documentado):** el DTM es elevación real en
metros, por lo que la pendiente se calcula como gradiente local (diferencias
finitas entre píxeles vecinos, con MAP_SCALE = 1,0118 m/píxel como paso espacial).
**No se debe** usar ninguna otra imagen como elevación.

**Otros DTMs de Gale verificados (por si se necesita más cobertura):**
- `DTEEC_019698_1750_019988_1750_U01` — laderas del monte Sharp, 542 MB, centro 137,38°E / −4,89°
- `DTEEC_023957_1755_024023_1755_U01` — zona del landing site de MSL
- `DTEED_018643_1745_019065_1745_A01` — candidate landing site, 138,4°E / −5,5°

**Contexto regional (opcional, pendiente):** MOLA tiene resolución ~460 m/píxel
(insuficiente para rutas locales); solo útil como mapa de contexto regional.

---

## 2. Imagen orbital ortorrectificada alineada con el DTM

**Fuente:** HiRISE ortoimágenes generadas junto con el mismo DTM (mismo par
estéreo, mismas proyección y resolución) — alineadas por construcción.

| Campo | Valor |
|---|---|
| Archivos | `ortho/ESP_040770_1755_RED_A_01_ORTHO.JP2` (294 MB) y su `.LBL`; también está el label de `_02_ORTHO`, pero no su raster |
| Recorte usado por ARES | `frontend/src/assets/hirise_ortho_tile.png`, 200 × 200 píxeles, remuestreado desde el JP2 y alineado a la cuadrícula del DTM |
| También disponibles | Ortos de la segunda imagen del par (`ESP_039280_1755_*`) y de PSP_003453_1750 |

**Importante:** la orto es una capa *visual*. Su brillo **no** es elevación ni
radiación. La aplicación distribuye un recorte pequeño ya remuestreado para no
decodificar el JP2 de 1,23 mil millones de píxeles al arrancar.

---

## 3. Capa de zonas transitables y obstáculos (pendiente)

**Estado:** capa **derivada, por construir** a partir del DTM. Método propuesto
(documentación honesta, sin prometer una "seguridad universal"):

1. Leer el DTM (32-bit float, escala fija en m/píxel).
2. Calcular gradiente local (pendiente en grados) por diferencias finitas
   centradas en X e Y; la resolución real (~1 m) permite pendientes locales fiables.
3. Umbrales de ejemplo (a documentar y ajustar): <15° tránsito fácil (rover
   Curiosity está limitado a ~30° y en la práctica usa <25°); >30° marcado como
   obstáculo probable.
4. **Limitaciones que deben quedar explícitas:** la pendiente derivada no mide
   rugosidad (rocas/bloques), ni estabilidad del suelo (arenas blandas — el propio
   DTM cubre dunas), ni otros peligros. Una ruta de rover **no** demuestra que sea
   segura para una persona (EVA): Curiosity pesa ~900 kg, va lento y está
   diseñado para Marte; un humano tiene otras limitaciones.

---

## 4. Radiación — RAD (Radiation Assessment Detector), datos temporales

**Fuente:** PDS Planetary Data System — nodo PPI (reubicado; el antiguo
`pds-ppi.jpl.nasa.gov` ya no existe).

| Campo | Valor |
|---|---|
| Volumen | `MSL-M-RAD-3-RDR-V1.0` (RDR, datos reducidos/calibrados, ASCII) |
| Nodo actual | `https://pds-ppi.igpp.ucla.edu/data/MSL-M-RAD-3-RDR-V1.0/` |
| Estructura | `DATA/SOL_XXXXX_XXXXX/RAD_RDR_YYYY_DDD_HH_MM_NNNN_V00.TXT` (+ `.LBL` adjunto por producto) — desde CRUISE hasta sol ~4843 |
| Soles descargados | Sol 1 (`RAD_RDR_2012_220_02_25_0001_V00.TXT`, 6,3 MB), sol ~268 (`2013_127_23_30_0268`), sol ~807 (`2014_316_18_16_0807`), sol ~1420 (`2016_216_14_39_1420`, 62 MB), sol ~2953 (`2020_330_18_13_2953`, 34 MB), sol ~4716 (`2025_315_05_36_4716`, 66 MB) — cada uno con su `.LBL`; más formatos `rad/L1_CNTR.FMT`, `rad/L2_CNTR.FMT` y `rad/AAREADME.TXT` |
| Serie temporal | 5 productos con dosis B/E utilizables, distribuidos del sol 1 al 4716; el del sol 2953 se omite |
| Dato clave | Los labels de cinco productos declaran `TOT_DOSE_B/E` en microGray/hour. El producto del sol 2953 no declara esos campos. |

**Uso correcto:** los cinco productos compatibles se resumen en la interfaz con
la mediana de sus observaciones B/E, por sol. Aunque los archivos contienen los
campos `ROVER_LAT/LON`, las ubicaciones de las muestras descargadas son `0.000`;
por ello no se dibujan en el mapa ni se usan para calcular el coste de ruta. No
se extrapolan como un mapa de radiación de Gale. El producto del sol 2953 se
omite porque su label no expone los campos de dosis usados por esta vista.

---

## 5. Clima — REMS (Rover Environmental Monitoring Station), datos temporales

**Fuente:** PDS Atmospheres Node (`atmos.nmsu.edu`).

| Campo | Valor |
|---|---|
| Volumen | `mslrem_0001` (raw); existe también `mslrem_1001` (reduced/derived) |
| Base URL | `https://atmos.nmsu.edu/PDS/data/mslrem_0001/DATA/` |
| Estructura | `DATA/SOL_XXXXX_XXXXX/SOLxxxxx/RME_*.TAB` + `.LBL` |
| Archivos descargados | `rems/AAREADME.TXT`, `rems/inventory.csv` (inventario completo de la colección, 2,5 MB) y muestras ACQ (TAB+LBL) de **6 soles**: 1, 250, 850, 1500, 3000 y 4750 — casi 13 años de misión |

**Uso correcto:** REMS son mediciones ambientales en el punto y momento de cada
medición. No se integran todavía: los labels locales solo declaran una tabla de
92 columnas y no incluyen el archivo de formato que identifica sus nombres y
unidades. El inventario CSV permite localizar cualquier sol para descargarlo
bajo demanda.

---

## 6. Recorrido histórico y puntos científicos de Curiosity

**Fuente:** mapa oficial de NASA/MMGIS (`https://mars.nasa.gov/msl-map/`, el
mismo que usa la página "Where is Curiosity"), que expone los datos como GeoJSON.

| Archivo local | Contenido |
|---|---|
| `route/MSL_traverse.json` (1,3 MB) | Ruta completa: 1.317 features MultiLineString con `Length` (m) por tramo |
| `route/MSL_waypoints.json` (665 KB) | **1.389 waypoints** con: site/drive (RMC), **sol**, lon/lat (Gale: 137,44°E −4,59° → 137,39°E −4,83°), easting/northing, elev_geoid, roll/pitch/**tilt**, distancia acumulada (**38,32 km**, sol 3 → sol 5073) |
| `route/MSL_waypoints_current.json` | Última posición (FeatureCollection) |
| `route/MSL_waypoints_legend.csv` | Leyenda de símbolos |

URLs originales:
- `https://mars.nasa.gov/mmgis-maps/MSL/Layers/json/MSL_traverse.json`
- `https://mars.nasa.gov/mmgis-maps/MSL/Layers/json/MSL_waypoints.json`
- `https://mars.nasa.gov/mmgis-maps/MSL/Layers/json/MSL_waypoints_current.json`
- `https://mars.nasa.gov/mmgis-maps/MSL/Layers/MSL_waypoints_legend.csv`

**Uso correcto:** contexto histórico de paradas científicas y comparación visual
con el terreno. La trayectoria del rover **no valida la seguridad de una EVA
humana** (ver limitaciones en §3).

---

## 7. Notas técnicas

- El nodo PPI antiguo (`pds-ppi.jpl.nasa.gov`) fue desmantelado: RAD vive ahora
  en `pds-ppi.igpp.ucla.edu`.
- Los DTMs/ortos HiRISE usan equirectangular planetocéntrica con radio local
  (3396,19 km); los waypoints MMGIS usan easting/northing en la misma familia de
  proyección — verificar la conversión al superponer capas.
- Directorio de trabajo en OneDrive: la sincronización puede ralentizar lecturas
  del DTM (302 MB).
- Descarga verificada por `Content-Length` HTTP + tamaño en disco exacto
  (302.839.360 bytes) para el DTM.
- Para no agotar la cuota gratuita de Git LFS, el JP2 de la ortoimagen
  (294 MB), los `.TAB` de REMS (83 MB) y `MSL_traverse.json` (1,3 MB) se
  conservan solo en local y están excluidos en `.gitignore`: la aplicación no
  los necesita en tiempo de ejecución.

## Integración actual en ARES

- `backend/src/ares/config.py` selecciona el DTM de la sección 1 y un recorte
  cercano a Bradbury Landing: latitud −4,6504° a −4,5840°, longitud Este
  137,3735° a 137,4405°. La cobertura queda dentro de los límites del producto.
- El motor remuestrea ese recorte a 200 × 200 celdas, aproximadamente 20 m entre
  celdas. Para acotar el uso de memoria, el DTM se lee submuestreando 1 de cada
  4 píxeles nativos (~4 m de paso) y la pendiente se calcula con la distancia
  real entre los píxeles conservados. Las celdas sin elevación válida se marcan
  como intransitables.
- El recorte ortográfico de 200 × 200 se distribuye con el frontend y queda
  alineado con los límites de trabajo. El recorrido NASA/MMGIS aporta 132
  waypoints consecutivos en el mapa, entre los soles 347 y 669; no representa
  una ruta recomendada para una EVA.
- La interfaz resume las medianas RAD B/E de los soles 1, 268, 807, 1420 y 4716.
  Las coordenadas de esos registros son cero, así que no hay una capa espacial
  RAD y el valor de radiación del motor sigue siendo un placeholder uniforme.
- REMS, la fricción y la clasificación de obstáculos permanecen sin integrar.
- Si el DTM configurado no está presente, el backend recurre al cargador de
  demostración basado en las imágenes JPEG de `datos_nasa/`.
