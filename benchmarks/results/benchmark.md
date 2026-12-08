# Benchmark Results

- Started: 2026-12-08T22:24:30.736Z
- Target: http://127.0.0.1:64080 (in-process Express server, loopback)
- Connections: 10 · Duration: 3s per endpoint
- Regression gate: PASS (p99 ≤ thresholds.json)

| Endpoint | p50 (ms) | p95 (ms) | p99 (ms) | TTFB mean (ms) | RPS sustained | RPS median | Error % | Total req | Gate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GET /health | 0 | 0.01 | 0 | 0.01 | 53808 | 55677 | 0 | 161425 | ✅ |
| GET /api/users | 0 | 0.01 | 0 | 0.01 | 53210.67 | 53581 | 0 | 159652 | ✅ |
| POST /api/users | 0 | 0.01 | 0 | 0.01 | 42544 | 43397 | 0 | 127596 | ✅ |
| GET /api/jobs | 0 | 0.01 | 0 | 0.01 | 52186.67 | 52733 | 0 | 156585 | ✅ |
| POST /api/jobs | 0 | 0.01 | 0 | 0.01 | 40090.67 | 40572 | 0 | 120275 | ✅ |
| GET /api/proposals | 0 | 0.01 | 0 | 0.01 | 52336 | 52516 | 0 | 156997 | ✅ |
| POST /api/proposals | 0 | 0.01 | 0 | 0.01 | 42437.34 | 42741 | 0 | 127332 | ✅ |
| POST /api/payments | 0 | 0.01 | 0 | 0.01 | 43216 | 43282 | 0 | 129647 | ✅ |
| GET /api/reviews | 0 | 0.01 | 0 | 0.01 | 51514.67 | 53097 | 0 | 154523 | ✅ |
| POST /api/reviews | 0 | 0.01 | 0 | 0.01 | 42256 | 42813 | 0 | 126795 | ✅ |
| GET /api/messages | 0 | 0.01 | 0 | 0.01 | 52186.67 | 53024 | 0 | 156529 | ✅ |
| POST /api/messages | 0 | 0.01 | 0 | 0.01 | 41722.67 | 42035 | 0 | 125176 | ✅ |
| GET /api/notifications | 0 | 0.01 | 0 | 0.01 | 52122.67 | 52562 | 0 | 156367 | ✅ |
| POST /api/notifications | 0 | 0.01 | 0 | 0.01 | 42597.34 | 42749 | 0 | 127802 | ✅ |
| GET /api/search | 0 | 0.01 | 0 | 0.01 | 48314.67 | 48454 | 0 | 144939 | ✅ |
| GET /api/admin/metrics | 0 | 0.01 | 0 | 0.01 | 31336 | 31675 | 0 | 94006 | ✅ |
