FROM python:3.12-slim

# uv — fast package install
RUN pip install --no-cache-dir uv==0.6.0

WORKDIR /app

# Copy dependency manifests first for better layer caching
COPY pyproject.toml uv.lock README.md ./

# Install deps (no dev) into a project-local .venv
RUN uv sync --frozen --no-dev

# Copy source
COPY src/ ./src/

# Healthcheck helper
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

EXPOSE 8000

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

CMD ["uv", "run", "uvicorn", "strategy_api.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
