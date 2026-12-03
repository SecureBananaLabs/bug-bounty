# Findings from the first benchmark runs

Measured on the suite in this directory, on a local run of `apps/api` with the
in-memory stores the repo ships today. Every number below comes from a run in
`results/` — none of it is estimated.

## F1. The global rate limiter makes any load measurement meaningless (high)

`apps/api/src/middleware/rateLimit.js` applied `limit: 200` per
`windowMs: 15 min` to **every** route, because `apiLimiter` is mounted in
`app.js` ahead of the routers.

- Reproduction: run the suite with the limiter left as it was. Five seconds at
  20 connections is enough to exhaust the window.
- Observed: every endpoint then answers `429` — the first run reported a
  ~100% error rate on all 22 measured endpoints while still showing healthy p50
  latency (9–18 ms) and 950–2000 RPS, because the 429s were cheap to produce.
- Consequence: before this suite, there was no way to tell a slow handler from a
  closed gate. The error rate measured the limiter, not the code.

Fix: `rateLimit.js` now reads `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` from the
environment (`0` disables it). The benchmark runs with the limiter off unless
`BENCH_INCLUDE_RATE_LIMIT=true`, and the limiter's behaviour is reported here
rather than silently surfacing as a 100% error rate.

The gate itself is still very tight for a public API: 200 requests per 15 minutes
per client is ~0.22 req/s. Worth a separate decision on the product side.

## F2. Dependency vulnerabilities in the API (critical + high)

`npm audit` in `apps/api` reports:

| Package | Severity | Note |
|---|---|---|
| `proxy-addr` | **critical** | reachable through Express's trust-proxy handling |
| `body-parser` | high | `npm audit fix` resolves it |
| `multer` | high | upload path; `npm audit fix` resolves it |
| `zod` | high | fix is a semver-major bump to 4.x |

Not benchmark findings, but the run surfaced them, and the upload/payment paths
are the ones a marketplace cannot afford to leave exposed.

## F3. `POST /api/auth/register` has no uniqueness guard (medium)

Registering the same email twice returns `201` with a new record each time
(`usr_<timestamp>` ids are generated per call, and no "already exists" path was
reached during repeated registration at ~1200 RPS). The suite's seed registers
once per run and the endpoint still answers 201 for repeats.

Consequence: `/api/users` and `/api/auth/login` accumulate duplicate accounts,
and a login attempt then resolves against an arbitrary one of them.

Suggested next step: a uniqueness constraint plus a stable id derivation, and a
`409 email_in_use` response.

## What the suite measures now

Per endpoint: **p50/p95/p99 latency, sustained RPS, error rate (non-2xx + socket
errors), TTFB p50/p95/p99, and the HTTP status distribution.** Results land in
`results/*.json` and `results/*.md`; the Markdown table belongs in the PR
description so a reviewer sees the numbers without re-running anything.