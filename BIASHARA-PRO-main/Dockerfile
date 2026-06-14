# ============================================================
# Multi-stage Dockerfile for BIASHARA POS System
# Stage 1: Build dependencies
# Stage 2: Lean production image
# ============================================================

# --- Stage 1: Build ---
FROM python:3.12-slim AS builder

WORKDIR /build

# System dependencies needed to compile psycopg2 (if binary not used)
RUN apt-get update && apt-get install -y --no-install-recommends \
        gcc \
        libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt


# --- Stage 2: Production ---
FROM python:3.12-slim AS production

# Install runtime library only (no compiler)
RUN apt-get update && apt-get install -y --no-install-recommends \
        libpq5 \
        curl \
    && rm -rf /var/lib/apt/lists/*

# Security: run as non-root user
RUN groupadd --system app && useradd --system --gid app --home /app app

WORKDIR /app

# Copy installed Python packages from builder stage
COPY --from=builder /install /usr/local

# Copy only application code (no venv, no .env, no __pycache__)
COPY app.py models.py config.py security.py gunicorn.conf.py oauth_config.py run.py ./
COPY blueprints/  blueprints/
COPY templates/   templates/
COPY static/      static/

# Create writable directories and set ownership
RUN mkdir -p logs instance uploads \
    && chown -R app:app /app

USER app

# Expose application port
EXPOSE 5000

# Health check — pings the dedicated /health endpoint
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:5000/health || exit 1

# Run with gunicorn using the config file
CMD ["gunicorn", "-c", "gunicorn.conf.py", "app:app"]
