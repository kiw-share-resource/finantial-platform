# DuckDB Web UI (Docker)

One-command SQL browser over the ingested Parquet in MinIO.

## Build + run

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
docker build -t folio-duckdb-ui docker/duckdb-ui
docker run --rm -it --network host --name folio-duckdb-ui folio-duckdb-ui
```

`--network host` is required so the container can reach MinIO at `localhost:9002` *and* the browser can reach the DuckDB UI at `localhost:4213`.

Open **http://localhost:4213** in your browser.

## Try it

The init script pre-loads the `httpfs` + `ui` extensions, sets up the MinIO secret, and creates a `trades_btcusdt` view across every day in the bucket.

```sql
-- count rows per day
SELECT date_trunc('day', t) AS day, count(*) AS trades
FROM trades_btcusdt
GROUP BY 1 ORDER BY 1;

-- hourly volume (March 2026)
SELECT date_trunc('hour', t) AS h, sum(qty::double) AS vol_btc
FROM trades_btcusdt
WHERE t >= '2026-03-01' AND t < '2026-04-01'
GROUP BY 1 ORDER BY 1;

-- biggest trades
SELECT t, price, qty, is_buyer_maker
FROM trades_btcusdt
ORDER BY qty::double DESC LIMIT 20;
```

## Stop

`Ctrl-C` in the terminal running the container, or `docker kill folio-duckdb-ui`.

## Notes

- The image pre-installs DuckDB's `httpfs` and `ui` extensions so startup has no download hop.
- `/workspace/folio.duckdb` inside the container persists only for the container's lifetime. Views and secrets re-initialise from `init.sql` on every start, so there's nothing important to persist.
- To query other symbols once they're ingested, either add a view to `init.sql` or query `read_parquet('s3://folio-trades/<SYMBOL>/*/*/*/*.parquet')` directly.
