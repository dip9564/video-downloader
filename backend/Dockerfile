FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# Install ffmpeg and CA certificates
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install Deno (official recommended JS runtime for yt-dlp YouTube EJS solver)
COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

# Create non-root user
RUN useradd -m -u 10001 grabit
WORKDIR /app

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY app ./app

RUN mkdir -p /tmp/grabit_downloads && chown -R grabit:grabit /app /tmp/grabit_downloads
USER grabit

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
