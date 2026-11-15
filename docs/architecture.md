# Arquitectura de ARES

ARES utiliza un monolito modular: React se encarga de la interacción y visualización;
FastAPI expone los casos de uso; el dominio Python conserva las reglas y algoritmos.

## Backend

- `api/`: transporte HTTP, validación de solicitudes y dependencias.
- `services/`: coordinación de casos de uso.
- `domain/`: A*, consumo y planificación sin dependencias de FastAPI.
- `infrastructure/`: lectura del DTM PDS3 HiRISE, cálculo de pendientes y
  carga visual JPEG de respaldo.
- `config.py`: rutas y parámetros de ejecución.

El estado del terreno pertenece a `TerrainService` y se crea durante el lifespan de
FastAPI. No existe un global de módulo mutable en la aplicación nueva.

Cuando está instalado el producto HiRISE configurado, `dtm_loader.py` lee sus
muestras PDS3 y la georreferencia equirectangular. `terrain_loader.py` recorta
una región local antes de remuestrear la elevación y la pendiente a la cuadrícula
del motor. La interfaz usa una imagen HiRISE reducida y alineada con esa cuadrícula,
y `mars_data_loader.py` proyecta los waypoints históricos de Curiosity sobre el
recorte sin unir tramos que queden fuera. También resume los canales B/E de los
productos RAD que declaran dosis; al no tener coordenadas válidas, esas mediciones
son contexto temporal y no modifican el mapa ni el coste A*. La capa de radiación
del motor continúa siendo uniforme y provisional. REMS no se interpreta porque
los archivos locales no incluyen el formato de columnas requerido.

El dominio conserva el estado autoritativo de la misión. La capa de servicio solamente
convierte una misión completada en aprobada o en aborto por reserva crítica; nunca puede
convertir un aborto de seguridad en aprobación. Las solicitudes admiten entre 1 y 20
paradas para mantener acotado el coste del planificador.

## Frontend

- `api/`: comunicación HTTP.
- `components/`: componentes visuales reutilizables.
- `canvas/`: conversión de coordenadas y renderizadores independientes del perfil.
- `hooks/`: estado y acciones del planificador separados de la composición visual.
- `config/`: valores de presentación y simulación consumidos por la interfaz.
- `main.jsx`: composición temporal de la pantalla y renderizado canvas.

El perfil, la conversión de coordenadas y los renderizadores 2D/3D son módulos
independientes y admiten mapas rectangulares. `main.jsx` se limita a cargar datos,
conectar los canvas y componer la pantalla.

La cámara 3D mantiene rotación, inclinación y zoom como estado de presentación.
La interacción orbital se realiza con Pointer Events para soportar ratón y entrada
táctil sin afectar la selección científica, que permanece limitada a la vista 2D.

## Implementación única

La implementación heredada de la raíz fue retirada después de validar equivalencia y
contratos HTTP. `backend/src/ares` es el único origen de verdad del backend. Las pruebas
de regresión conservan las métricas representativas de la implementación validada.
