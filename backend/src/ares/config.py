from dataclasses import dataclass
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]


@dataclass(frozen=True, slots=True)
class Settings:
    project_root: Path = PROJECT_ROOT
    grid_width: int = 200
    grid_height: int = 200
    resolution_m: float = 20.0
    dtm_region: tuple[float, float, float, float] = (
        -4.6504,
        -4.5840,
        137.3735,
        137.4405,
    )
    minimum_oxygen_reserve_pct: float = 15.0
    max_waypoints: int = 20
    cors_origins: tuple[str, ...] = ("*",)

    @property
    def data_dir(self) -> Path:
        return self.project_root / "datos_nasa"

    @property
    def dtm_path(self) -> Path:
        return self.data_dir / "mars_data" / "dtm" / "DTEEC_040770_1755_039280_1755_A01.IMG"

    @property
    def curiosity_waypoints_path(self) -> Path:
        return self.data_dir / "mars_data" / "route" / "MSL_waypoints.json"

    @property
    def rad_data_dir(self) -> Path:
        return self.data_dir / "mars_data" / "rad"

    @property
    def rems_data_dir(self) -> Path:
        return self.data_dir / "mars_data" / "rems"

    @property
    def frontend_dist(self) -> Path:
        return self.project_root / "frontend" / "dist"

    @property
    def terrain_paths(self) -> dict[str, str]:
        return {
            "ruta_dtm": str(self.dtm_path),
            "ruta_dem": str(self.data_dir / "dem_monte_sharp.jpg"),
            "ruta_optica": str(self.data_dir / "optica_hirise.jpg"),
            "ruta_termica": str(self.data_dir / "termica_themis.jpg"),
        }


settings = Settings()
