# API Benchmark Suite

Measures `p50`, `p95`, `p99` latency, `TTFB`, `RPS`, and `error rate` across `/health` and all `/api/*` routes using a dedicated benchmark JWT token.

## Run
```bash
npm run benchmark
```

## Optional Tuning
```bash
BENCHMARK_DURATION_MS=3000 BENCHMARK_CONCURRENCY=16 npm run benchmark
```

Outputs reproducible `benchmarks/report.json` and `benchmarks/REPORT.md`.
