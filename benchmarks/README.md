# API Benchmark Suite

Measures **latency (p50/p95/p99), throughput (RPS), error rate and time-to-first-byte**
for every endpoint mounted under `/api` in `apps/api`, so a regression on any one of
them is caught by a number instead of by a feeling.

## Quick start

```bash
cp .env.benchmark.example .env.benchmark   # everything has a default; this is optional
npm install
npm run benchmark
```

The suite **starts the API itself** (in-process, on `BENCH_START_PORT`), seeds realistic
data, measures every endpoint, and stops the API again. Point it at a running server
instead with `BENCH_START_SERVER=false` and `BENCH_HOST=https://staging.example.com`.

## What it measures, per endpoint

| Metric | How |
|---|---|
| p50 / p95 / p99 latency (ms) | `autocannon` percentiles over the whole run |
| Sustained RPS, and its standard deviation | `autocannon` |
| Error rate (%) | non-2xx responses + socket errors, over total requests |
| Time to first byte (ms) | independent sequential sampler — autocannon reports latency, not TTFB |
| HTTP status distribution | per-endpoint status counts |

## Configuration (`.env.benchmark`)

| Variable | Default | Meaning |
|---|---|---|
| `BENCH_HOST` | `http://localhost:4100` | Target when not starting the server |
| `BENCH_START_SERVER` | `true` | Start the API for the run |
| `BENCH_START_PORT` | `4100` | Port used when starting it |
| `BENCH_DURATION` | `10` | Seconds of measurement per endpoint |
| `BENCH_CONNECTIONS` | `50` | Concurrent connections |
| `BENCH_PIPELINING` | `1` | Requests in flight per connection |
| `BENCH_SEED` | `true` | Seed realistic data before measuring |
| `BENCH_RESULTS_DIR` | `./results` | Where JSON and Markdown land |

## Output

Every run writes two files into `results/`:

```
results/benchmark-<timestamp>.json   # full metrics, per endpoint, including status counts
results/benchmark-<timestamp>.md    # the summary table pasted into the PR description
```

## Thresholds

`thresholds.json` holds a `p99_ms` latency budget and a `error_rate_pct` ceiling per
endpoint. A run that exceeds either exits non-zero and lists the breaches.

CI runs a **smoke** profile (3 s, 5 connections, see `.github/workflows/benchmark-smoke.yml`)
on every pull request and fails the build on a breach, so the gate is cheap enough to
run on every PR and loud enough to trust.

```bash
npm run benchmark:smoke
```

## Adding an endpoint

Add it to `bench/catalog.mjs`. Declare `auth: true` when it needs the bearer token and a
`body` drawn from the route's own Zod schema so validation never fails mid-run — the
number we want is the cost of the handler, not of a 400. Add a matching entry to
`thresholds.json`.

## Measuring auth-protected routes

Setup registers and logs in a dedicated benchmark user and passes its token on the
requests flagged `auth: true`, so routes behind the auth middleware are measured with a
valid credential rather than returning 401 (which would make the error rate useless).

## Reading a report

A latency profile that climbs with concurrency while RPS stays flat means a
single-threaded bottleneck, not a slow handler; the error rate is what tells you whether
that is saturation (errors, timeouts) or queueing (high p99, no errors). Compare two runs
of the same file on the same machine before drawing conclusions from the absolute
numbers.