# import_data

One-off data ingestion notebooks. Each notebook pulls from an external source and writes Parquet into MinIO at the key prefix the live recorder uses, so the rest of the pipeline consumes ingested data transparently.

## Notebooks

- `binance_vision_agg_trades.ipynb` — pull daily agg-trade dumps from `data.binance.vision` for a USDT-M or COIN-M perpetual, write to `folio-trades/{SYMBOL}/{YYYY}/{MM}/{DD}/00_binance_vision.parquet`.

## How to run

1. Open the notebook in VS Code or `jupyter lab`.
2. Edit the **Config** cell (symbol, date range, market).
3. Run **Section 2** once to install `pandas` + `boto3` into the kernel.
4. Run **Section 4** for a smoke test on one day (no upload — previews the table).
5. Run **Section 5** to ingest the range.
6. Run **Section 6** to verify the objects exist and parse back to the expected schema.

MinIO must be running (`docker ps | grep folio-minio`). Defaults target the project's local dev endpoint (`localhost:9002`).
