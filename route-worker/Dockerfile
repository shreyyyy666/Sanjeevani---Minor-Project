# The retrosynthesis worker.
#
# Pinned to Python 3.12: AiZynthFinder supports 3.10 to 3.12, and the main
# API runs on 3.13. That version gap is the whole reason this is a separate
# image rather than a module in the backend.
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        libxrender1 \
        libxext6 \
        libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /srv

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY worker ./worker

# Model files are a ~1 GB download and are NOT baked into the image. Fetch
# them once into a volume:
#   docker compose run --rm route-worker download_public_data /models
ENV AIZYNTH_CONFIG_PATH=/models/config.yml \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

RUN useradd --create-home --uid 10002 worker && mkdir -p /models && chown worker /models
USER worker

EXPOSE 8090

HEALTHCHECK --interval=30s --timeout=5s --start-period=180s \
    CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8090/health').read()"

CMD ["uvicorn", "worker.main:app", "--host", "0.0.0.0", "--port", "8090"]
