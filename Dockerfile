FROM node:22-bookworm-slim AS frontend-build

WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY static/ /app/static/
RUN npm run build

FROM python:3.12-slim

WORKDIR /app
COPY backend/ ./backend/
RUN python -m pip install --no-cache-dir ./backend

COPY datos_nasa/mars_data/dtm/DTEEC_040770_1755_039280_1755_A01.IMG ./datos_nasa/mars_data/dtm/
COPY datos_nasa/mars_data/route/MSL_waypoints.json ./datos_nasa/mars_data/route/
COPY datos_nasa/mars_data/rad/ ./datos_nasa/mars_data/rad/
COPY datos_nasa/mars_data/rems/ ./datos_nasa/mars_data/rems/
COPY datos_nasa/*.jpg ./datos_nasa/
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

ENV PYTHONUNBUFFERED=1
EXPOSE 10000
CMD ["sh", "-c", "uvicorn ares.main:app --app-dir ./backend/src --host 0.0.0.0 --port ${PORT:-10000}"]
