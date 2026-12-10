FROM python:3.13-slim

# Java is needed by OPSIN (IUPAC name -> structure) once name conversion is
# enabled; RDKit needs the X11/GL stubs for its drawing code.
RUN apt-get update && apt-get install -y --no-install-recommends \
        default-jre-headless \
        libxrender1 \
        libxext6 \
        libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /srv

COPY requirements.txt requirements-ml.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# ML extras are a separate layer: ~2.5 GB, and it changes far less often
# than application code.
ARG INSTALL_ML=true
RUN if [ "$INSTALL_ML" = "true" ]; then \
        pip install --no-cache-dir -r requirements-ml.txt; \
    fi

COPY app ./app

# Unprivileged user. The container writes only to the model cache.
RUN useradd --create-home --uid 10001 sanjeevani \
    && mkdir -p /home/sanjeevani/.cache \
    && chown -R sanjeevani /home/sanjeevani
USER sanjeevani

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    HF_HOME=/home/sanjeevani/.cache/huggingface

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=90s \
    CMD python -c "import httpx; httpx.get('http://127.0.0.1:8080/health').raise_for_status()"

CMD ["uvicorn", "app.api:app", "--host", "0.0.0.0", "--port", "8080"]
