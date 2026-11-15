from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from ares.api.router import router
from ares.config import settings
from ares.services.mission_service import MissionService
from ares.services.terrain_service import TerrainService


@asynccontextmanager
async def lifespan(app: FastAPI):
    terrain_service = TerrainService(settings)
    terrain_service.load()
    app.state.terrain_service = terrain_service
    app.state.mission_service = MissionService(terrain_service, settings)
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="ARES-NAV Mars EVA Engine", version="0.1.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)
    app.mount("/assets", StaticFiles(directory=settings.data_dir), name="assets")
    app.mount("/frontend", StaticFiles(directory=settings.frontend_dist, check_dir=False), name="frontend")

    def frontend_index():
        index_file = settings.frontend_dist / "index.html"
        if not index_file.is_file():
            raise HTTPException(503, "Frontend React no compilado. Ejecuta npm run dev o npm run build.")
        return FileResponse(index_file)

    @app.get("/", include_in_schema=False)
    def index():
        return frontend_index()

    @app.get("/planner", include_in_schema=False)
    def planner():
        return frontend_index()

    @app.get("/instrucciones", include_in_schema=False)
    def instructions():
        return frontend_index()

    return app


app = create_app()
