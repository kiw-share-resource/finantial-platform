-- Runs on every `duckdb` invocation via the -init flag.
-- Configures MinIO (running on host port 9002) so you can read Parquet
-- from folio-trades/ without any setup in the UI.

LOAD httpfs;
LOAD ui;

CREATE OR REPLACE SECRET minio (
    TYPE s3,
    URL_STYLE 'path',
    ENDPOINT 'localhost:9002',
    USE_SSL false,
    KEY_ID 'folio',
    SECRET 'folio123'
);

-- Convenience views over the ingested data. Add more as new symbols / sources arrive.
CREATE OR REPLACE VIEW trades_btcusdt AS
SELECT
    *,
    to_timestamp(ts_ms / 1000) AT TIME ZONE 'UTC' AS t
FROM read_parquet('s3://folio-trades/BTCUSDT/*/*/*/*.parquet', hive_partitioning=false);
