FROM debian:bookworm-slim

ARG DUCKDB_VERSION=1.4.2

RUN apt-get update && apt-get install -y --no-install-recommends \
      curl ca-certificates unzip \
    && rm -rf /var/lib/apt/lists/* \
    && curl -fsSL "https://github.com/duckdb/duckdb/releases/download/v${DUCKDB_VERSION}/duckdb_cli-linux-amd64.zip" -o /tmp/d.zip \
    && unzip /tmp/d.zip -d /usr/local/bin \
    && rm /tmp/d.zip \
    && chmod +x /usr/local/bin/duckdb \
    && duckdb -c "INSTALL httpfs; INSTALL ui;"

WORKDIR /workspace
COPY init.sql /init.sql

EXPOSE 4213

# Use host networking via --network host at `docker run` time so MinIO at
# localhost:9002 is reachable and the UI (which binds 127.0.0.1:4213 inside
# the container) is reachable from the host browser at localhost:4213.
CMD ["duckdb", "-ui", "-init", "/init.sql", "/workspace/folio.duckdb"]
