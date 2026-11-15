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

Abre <http://127.0.0.1:5173>. Vite reenvía `/api` y `/assets` a FastAPI en el
puerto 8000. Selecciona **Parada** y haz clic en el mapa, o añade un objetivo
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

## Arquitectura

La aplicación vive en `backend/src/ares` y separa API, servicios, dominio e
infraestructura. Consulta `docs/architecture.md`.

FastAPI sirve el frontend compilado desde `/` y `/frontend/`.

## Alcance y limitaciones

- La ruta A* y los cálculos de oxígeno son simulaciones demostrativas.
- Las imágenes de entrada son JPEG visuales, no un DEM numérico y
  georreferenciado. La capa de radiación es un proxy experimental, no una
  medición local de RAD; los marcadores geológicos son ilustrativos.
- La resolución de celda y el tiempo de caminata son supuestos de demostración.
- El prototipo no valida ni garantiza la seguridad de una misión real.
- Held–Karp para ordenar múltiples visitas y Knapsack para seleccionar muestras
  quedan como extensiones; el flujo actual planifica paradas en el orden elegido.

Para uso científico, reemplaza las capas por datos georreferenciados con
metadatos y calibración documentados, y valida los modelos con especialistas.
