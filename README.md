# ARES · Martian EVA Survival Planner

[![CI](https://github.com/DraXerT-Dev/ares-mars-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/DraXerT-Dev/ares-mars-planner/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111)
![NASA Open Data](https://img.shields.io/badge/data-NASA%20Open%20Data-FC3D21)
![Tests](https://img.shields.io/badge/tests-28%20passing-62C46C)

**ARES** es un planificador interactivo de caminatas extravehiculares (EVA) para
el cráter Gale. Integra terreno e imágenes de NASA con navegación 2D/3D,
optimización de paradas científicas y simulaciones de recursos y evacuación.

> Proyecto desarrollado para **NASA Space Apps Challenge 2026** ·
> *Interplanetary Survival Guide: Martian Map*.

### [▶ Abrir demo en vivo](https://ares-mars-planner.onrender.com/)

### 🎬 Video Pitch (29 s)

https://github.com/DraXerT-Dev/ares-mars-planner/raw/main/frontend/public/ares-space-apps-pitch.mp4

![Portada de ARES](docs/images/ares-home.png)

## La misión

Los primeros astronautas en Marte necesitarán interpretar relieve, peligros,
objetivos científicos y recursos de la misión en una sola vista. ARES convierte
productos científicos dispersos en un flujo operativo: elegir una base, marcar
destinos, calcular una travesía y comprobar que existe una ruta de regreso.

![Planificador de misión de ARES](docs/images/ares-planner.png)

## Qué puede hacer

- Explorar un recorte georreferenciado de Gale en **2D y 3D**.
- Superponer la ortoimagen HiRISE, elevación, pendiente, puntos científicos y el
  recorrido histórico de Curiosity.
- Calcular rutas con **A\*** evitando celdas intransitables y pendientes extremas.
- Ordenar múltiples paradas como un circuito TSP: solución exacta hasta ocho
  destinos y heurística vecino más cercano + 2-opt para recorridos mayores.
- Estimar distancia, tiempo, consumo de oxígeno y un índice experimental de
  radiación para cada tramo.
- Mostrar el perfil de elevación y oxígeno de la travesía.
- Simular una alerta de tormenta solar y calcular una ruta directa de evacuación.
- Exportar el plan de misión como JSON.
- Usar la interfaz en español o inglés.

## Datos NASA utilizados

| Capa | Misión o producto | Uso en ARES |
|---|---|---|
| Elevación | [HiRISE DTM `DTEEC_040770_1755_039280_1755_A01`](https://hirise-pds.lpl.arizona.edu/PDS/DTM/ESP/ORB_040700_040799/ESP_040770_1755_ESP_039280_1755/DTEEC_040770_1755_039280_1755_A01.IMG) · `MRO-M-HIRISE-5-DTM-V1.0` | Relieve, pendientes y zonas intransitables |
| Imagen orbital | [Ortoimagen HiRISE `ESP_040770_1755_RED_A_01_ORTHO`](https://hirise-pds.lpl.arizona.edu/PDS/DTM/ESP/ORB_040700_040799/ESP_040770_1755_ESP_039280_1755/ESP_040770_1755_RED_A_01_ORTHO.JP2) del mismo par estéreo | Base visual alineada con el DTM |
| Recorrido | [NASA MMGIS · Curiosity waypoints](https://mars.nasa.gov/mmgis-maps/MSL/Layers/json/MSL_waypoints.json) | 132 waypoints del rover dentro del recorte |
| Radiación | [MSL RAD RDR · NASA PDS](https://pds-ppi.igpp.ucla.edu/data/MSL-M-RAD-3-RDR-V1.0/) · `MSL-M-RAD-3-RDR-V1.0` | Contexto temporal de dosis B/E por sol |
| Meteorología | [MSL REMS EDR · NASA PDS](https://atmos.nmsu.edu/PDS/data/mslrem_0001/) · `MSL-M-REMS-2-EDR-V1.0` | Ciclo estacional marciano (Ls), soles y telemetría ambiental |

El área de trabajo cubre aproximadamente **4 × 4 km**, remuestreada a una
cuadrícula de 200 × 200 celdas (~20 m/celda). El DTM se lee submuestreando
1 de cada 4 píxeles nativos (~4 m de muestreo) para acotar el uso de memoria,
y la pendiente se calcula con la distancia real entre los píxeles conservados.
La procedencia, transformación y limitaciones de cada producto están
documentadas en [`datos_nasa/mars_data/README.md`](datos_nasa/mars_data/README.md).

## Cómo funciona

```text
Productos NASA/PDS
        │
        ▼
Carga y georreferencia del terreno
        │
        ├── DTM + pendientes + obstáculos
        ├── ortoimagen HiRISE
        ├── recorrido Curiosity
        └── observaciones RAD
        │
        ▼
FastAPI ── planificación A* / TSP / evacuación
        │
        ▼
React ── mapa 2D/3D / telemetría / perfil / exportación
```

El backend es un monolito modular que separa API, servicios, dominio e
infraestructura. Consulta [`docs/architecture.md`](docs/architecture.md) para
ver las responsabilidades y el flujo de datos completo.

## Tecnologías

- **Frontend:** React 19, JavaScript, Canvas API y Vite.
- **Backend:** Python, FastAPI, NumPy y OpenCV.
- **Algoritmos:** A*, TSP exacto/heurístico y 2-opt.
- **Calidad:** Pytest, Node Test Runner, Ruff y GitHub Actions.
- **Despliegue:** Docker y Render.

## Ejecutar localmente

Requisitos: Python 3.11+, Node.js 22+ y npm.

### 1. API

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m pip install -e ".\backend[dev]"
python -m uvicorn ares.main:app --app-dir .\backend\src --host 0.0.0.0 --port 8000
```

### 2. Interfaz

En una segunda terminal:

```powershell
Set-Location .\frontend
npm.cmd install
npm.cmd run dev
```

Abre <http://127.0.0.1:5173>. Vite reenvía `/api` y `/assets` a FastAPI.

## Pruebas

```powershell
$env:PYTHONPATH = "backend/src"
.\.venv\Scripts\python.exe -m pytest backend\tests -q

Set-Location .\frontend
npm.cmd test
npm.cmd run build
```

Estado verificado: **28 pruebas de backend + 4 pruebas de frontend aprobadas (32 en total)**.

## Despliegue

`render.yaml` define un servicio web Docker en Render. Cada actualización de
`main` construye el frontend, empaqueta la API y publica una única aplicación.
El plan gratuito puede suspender el servicio tras un periodo sin tráfico, por lo
que la primera carga puede tardar unos segundos.

## Alcance científico y limitaciones

ARES usa datos auténticos de NASA, pero **no es una herramienta certificada para
operaciones reales**.

- Elevación y pendiente proceden del DTM HiRISE georreferenciado.
- La trayectoria de Curiosity es contexto histórico, no una ruta EVA validada.
- RAD se presenta como una serie temporal. Los productos locales no contienen
  ubicaciones válidas, por lo que no se interpolan sobre el mapa.
- La capa espacial de radiación es uniforme y provisional.
- Oxígeno, fricción, tiempo de marcha y umbrales de seguridad son modelos
  experimentales del prototipo.
- REMS se presenta como metadatos de telemetría y ciclo estacional marciano (longitud solar Ls y soles muestreados); las series temporales de 92 columnas no se interpolan localmente.

Estas distinciones también aparecen dentro de la interfaz para evitar confundir
observaciones científicas con estimaciones del modelo.

## Licencia

Código publicado bajo [licencia MIT](LICENSE). Los productos de datos de NASA
conservan sus propios términos de uso y deben citarse según la documentación de
cada archivo en `datos_nasa/mars_data/README.md`.

---

**ARES · Mars Surface Systems** — convertir datos planetarios abiertos en una
misión que pueda leerse de principio a fin.
