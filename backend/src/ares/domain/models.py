from enum import StrEnum
from typing import TypeAlias

import numpy as np
from numpy.typing import NDArray

Coordinate: TypeAlias = tuple[int, int]
Terrain: TypeAlias = dict[str, NDArray[np.generic] | float]


class MissionStatus(StrEnum):
    COMPLETED = "MISION_COMPLETADA"
    ABORTED_FOR_SAFETY = "ABORTADA_POR_SEGURIDAD"
    ERROR_NO_SAFE_ROUTE = "ERROR_SIN_RUTA_SEGURA"
    ERROR_NO_REFILL_RETURN = "ERROR_SIN_RUTA_REGRESO_RECARGA"
    ERROR_NO_EMERGENCY_RETURN = "ERROR_SIN_RUTA_REGRESO_EMERGENCIA"
    ERROR_NO_FINAL_RETURN = "ERROR_SIN_RUTA_REGRESO_FINAL"
