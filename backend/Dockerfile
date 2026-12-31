# ShelfMind Backend (FastAPI)
# Build context: repository root (docker build -f backend/Dockerfile .)
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    SOLO_SHIP_DB_PATH=/app/data/solo_ship.db \
    AUDIO_CACHE_DIR=/app/data/audio_cache

WORKDIR /app

# Create non-root runtime user and writable data directory
RUN addgroup --system appgroup && adduser --system --ingroup appgroup appuser \
    && mkdir -p /app/data/audio_cache \
    && chown -R appuser:appgroup /app/data

# Install dependencies first for better layer caching
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --upgrade pip && pip install -r backend/requirements.txt

# Copy backend application source and public-domain books
COPY --chown=appuser:appgroup backend ./backend

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)" || exit 1

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
