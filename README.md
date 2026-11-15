# ARES · Planificador de exploración marciana

Prototipo educativo de planificación de travesías para la región de Gale.
FastAPI/Python expone las capas y calcula rutas con el motor A*; React y
JavaScript (Vite) implementan la interfaz interactiva 2D/3D.

## Desarrollo local en Windows

Terminal 1 — API:
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m pip install -e ".\backend[dev]"
python -m uvicorn ares.main:app --app-dir .\backend\src --host 0.0.0.0 --port 8000
```

Terminal 2 — React:
```powershell
Set-Location .\frontend
npm.cmd install
npm.cmd run dev
```

Abre <http://127.0.0.1:5173>. La portada presenta el proyecto, `/instrucciones`
explica el flujo y `/planner` abre el mapa. Vite reenvía `/api` y `/assets` a
FastAPI en el puerto 8000. Selecciona **Parada** y haz clic en el mapa, o añade un objetivo
científico; luego pulsa **Calcular travesía**. La selección de puntos se hace en
2D y **2D/3D** cambia la visualización. En 3D, arrastra para orbitar, usa la
rueda para acercar o alejar y haz doble clic para restablecer la cámara. Cada
misión admite entre 1 y 20 paradas.

## Compilar para producción

```powershell
Set-Location .\frontend
npm.cmd run build
Set-Location ..
python -m uvicorn ares.main:app --app-dir .\backend\src --host 0.0.0.0 --port 8000
```

## Publicar una demo gratuita en Render

El archivo `render.yaml` define un servicio web Free que construye el frontend y
la API desde el repositorio privado y publica una URL `onrender.com`. En Render,
conecta GitHub, concede acceso a este repositorio y crea un Blueprint desde él;
confirma el plan **Free** antes de desplegar.

La imagen de despliegue incluye el DTM, los waypoints y RAD usados por la app;
omite REMS y los rásteres fuente que no hacen falta en ejecución. Render Free
dispone de 512 MB de RAM y suspende el servicio tras 15 minutos sin tráfico, por
lo que la primera visita posterior puede tardar y el despliegue debe verificarse
antes de compartir el enlace.

## Arquitectura

La aplicación vive en `backend/src/ares` y separa API, servicios, dominio e
infraestructura. Consulta `docs/architecture.md`.

FastAPI sirve el frontend compilado desde `/` y `/frontend/`.

## Alcance y limitaciones

- La ruta A* y los cálculos de oxígeno son simulaciones demostrativas.
- Cuando está disponible `datos_nasa/mars_data/dtm/DTEEC_040770_1755_039280_1755_A01.IMG`,
  la elevación y la pendiente se derivan de ese DTM HiRISE georreferenciado. El
  motor usa un recorte local de aproximadamente 4 × 4 km a cerca de 20 m/celda;
  consulta `datos_nasa/mars_data/README.md` para la fuente y el área.
- Si ese DTM no está instalado, se conserva el cargador visual JPEG anterior.
- Con los productos locales disponibles, la interfaz superpone el recorte
  ortográfico HiRISE y el tramo del recorrido histórico de Curiosity que cae
  dentro del mapa. RAD se presenta como medición temporal, sin geolocalización
  válida en estos archivos y sin incorporarse al coste A*. La capa de radiación
  del mapa sigue siendo uniforme y provisional; la fricción también es constante
  y los obstáculos no clasifican rocas o arena.
- REMS permanece sin integrar: las muestras locales no incluyen el formato de
  columnas necesario para interpretar con rigor sus tablas.
- El tiempo de caminata, el consumo de oxígeno y los umbrales de transitabilidad
  son supuestos demostrativos, no parámetros validados para una EVA humana.
- El prototipo no valida ni garantiza la seguridad de una misión real.
- Held–Karp para ordenar múltiples visitas y Knapsack para seleccionar muestras
  quedan como extensiones; el flujo actual planifica paradas en el orden elegido.

Para uso científico, reemplaza las capas por datos georreferenciados con
metadatos y calibración documentados, y valida los modelos con especialistas.
