/**
 * Measurement helpers: autocannon for throughput/latency/errors, an independent
 * sequential sampler for TTFB (autocannon reports latency, not time-to-first-byte).
 */
import autocannon from "autocannon";

export async function measureLatencyThroughput(endpoint, { duration, connections, pipelining }) {
  const result = await autocannon({
    url: endpoint.url,
    method: endpoint.method,
    headers: endpoint.headers,
    body: endpoint.requestBody,
    connections,
    pipelining,
    duration,
  });
  return {
    rps_avg: round(result.requests.average),
    rps_sd: round(result.requests.sd),
    rps_mean_all: round(result.requests.mean ?? 0),
    latency_ms: {
      p2_5: round(result.latency.p2_5),
      p50: round(result.latency.p50),
      p97_5: round(result.latency.p97_5),
      p99: round(result.latency.p99),
      avg: round(result.latency.average),
      min: round(result.latency.min),
      max: round(result.latency.max),
    },
    throughput_bytes_per_s: round(result.throughput.average),
    total_requests: result.requests.total,
    errors: result.errors,
    non2xx: result.non2xx,
    timeouts: result.timeouts,
    mismatches: result.mismatches,
    status_codes: result.statusCodeStatistics,
  };
}

export async function measureTtfb(endpoint, { samples = 40 }) {
  const times = [];
  const statuses = {};
  for (let i = 0; i < samples; i++) {
    const t0 = process.hrtime.bigint();
    try {
      const r = await fetch(endpoint.url, {
        method: endpoint.method,
        headers: endpoint.headers,
        body: endpoint.requestBody,
      });
      await r.arrayBuffer();
      statuses[r.status] = (statuses[r.status] || 0) + 1;
    } catch {
      statuses.network_error = (statuses.network_error || 0) + 1;
    }
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  times.sort((a, b) => a - b);
  return {
    samples,
    p50_ms: round(percentile(times, 0.5)),
    p95_ms: round(percentile(times, 0.95)),
    p99_ms: round(percentile(times, 0.99)),
    min_ms: round(times[0]),
    max_ms: round(times[times.length - 1]),
    statuses,
  };
}

export function errorRate({ total_requests, errors, non2xx }) {
  const bad = errors + non2xx;
  if (!total_requests) return 100;
  return round((bad / total_requests) * 100, 3);
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx];
}

function round(n, digits = 2) {
  if (!Number.isFinite(n)) return 0;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}