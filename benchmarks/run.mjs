import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

import { createApp } from "../apps/api/src/app.js";
import { signAccessToken } from "../apps/api/src/utils/jwt.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DURATION_MS = Number(process.env.BENCHMARK_DURATION_MS || 1500);
const CONCURRENCY = Number(process.env.BENCHMARK_CONCURRENCY || 8);

export function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function buildEndpoints(token) {
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  return [
    { name: "GET /health", method: "GET", path: "/health", headers: {} },
    {
      name: "POST /api/auth/login",
      method: "POST",
      path: "/api/auth/login",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "bench@example.com", password: "BenchmarkPassword123!" }),
    },
    { name: "GET /api/users/me", method: "GET", path: "/api/users/me", headers: authHeaders },
    { name: "GET /api/jobs", method: "GET", path: "/api/jobs?limit=20&page=1", headers: authHeaders },
    {
      name: "POST /api/jobs",
      method: "POST",
      path: "/api/jobs",
      headers: authHeaders,
      body: JSON.stringify({
        title: "Senior TypeScript API Engineer",
        description: "Build high-throughput Node.js microservices and benchmark suites.",
        budget: 1500,
        categoryId: "engineering",
        skills: ["typescript", "nodejs", "express"],
      }),
    },
    {
      name: "POST /api/proposals",
      method: "POST",
      path: "/api/proposals",
      headers: authHeaders,
      body: JSON.stringify({
        jobId: "job-bench-1",
        coverLetter: "Experienced backend engineer ready to deliver within 48 hours.",
        bidAmount: 1200,
      }),
    },
    {
      name: "POST /api/payments/escrow",
      method: "POST",
      path: "/api/payments/escrow",
      headers: authHeaders,
      body: JSON.stringify({ contractId: "contract-bench-1", amount: 500, currency: "USD" }),
    },
    {
      name: "POST /api/reviews",
      method: "POST",
      path: "/api/reviews",
      headers: authHeaders,
      body: JSON.stringify({ targetUserId: "user-2", rating: 5, comment: "Fast delivery and clean code." }),
    },
    {
      name: "POST /api/messages",
      method: "POST",
      path: "/api/messages",
      headers: authHeaders,
      body: JSON.stringify({ threadId: "thread-1", body: "Benchmark message payload check." }),
    },
    { name: "GET /api/notifications", method: "GET", path: "/api/notifications", headers: authHeaders },
    { name: "GET /api/search", method: "GET", path: "/api/search?q=engineer&limit=10", headers: authHeaders },
    { name: "GET /api/admin/audit-logs", method: "GET", path: "/api/admin/audit-logs", headers: authHeaders },
    {
      name: "POST /api/uploads",
      method: "POST",
      path: "/api/uploads",
      headers: authHeaders,
      body: JSON.stringify({ filename: "portfolio.pdf", sizeBytes: 102400 }),
    },
  ];
}

function sendOnce(baseUrl, ep) {
  return new Promise((resolve) => {
    const url = new URL(ep.path, baseUrl);
    const start = performance.now();
    let ttfb = 0;

    const req = http.request(
      url,
      {
        method: ep.method,
        headers: {
          ...ep.headers,
          ...(ep.body ? { "Content-Length": Buffer.byteLength(ep.body) } : {}),
        },
      },
      (res) => {
        res.once("data", () => {
          ttfb = performance.now() - start;
        });
        res.on("data", () => {});
        res.on("end", () => {
          const total = performance.now() - start;
          if (!ttfb) ttfb = total;
          resolve({
            ok: res.statusCode < 500,
            rateLimited: res.statusCode === 429,
            status: res.statusCode,
            ttfb,
            total,
          });
        });
      }
    );

    req.on("error", () => {
      const total = performance.now() - start;
      resolve({ ok: false, status: 0, ttfb: total, total });
    });

    if (ep.body) req.write(ep.body);
    req.end();
  });
}

async function benchmarkEndpoint(baseUrl, ep) {
  const latencies = [];
  const ttfbs = [];
  let totalCount = 0;
  let errorCount = 0;
  let rateLimitedCount = 0;
  const deadline = performance.now() + DURATION_MS;

  async function worker() {
    while (performance.now() < deadline) {
      const res = await sendOnce(baseUrl, ep);
      totalCount += 1;
      if (!res.ok) errorCount += 1;
      if (res.rateLimited) rateLimitedCount += 1;
      latencies.push(res.total);
      ttfbs.push(res.ttfb);
    }
  }

  const startedAt = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const elapsedSec = Math.max(0.001, (performance.now() - startedAt) / 1000);

  latencies.sort((a, b) => a - b);
  ttfbs.sort((a, b) => a - b);

  return {
    endpoint: ep.name,
    requests: totalCount,
    rps: Number((totalCount / elapsedSec).toFixed(1)),
    errorRatePct: Number(((errorCount / Math.max(1, totalCount)) * 100).toFixed(2)),
    rateLimited429: rateLimitedCount,
    ttfbP50Ms: percentile(ttfbs, 50),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
  };
}

export async function runBenchmarks() {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const token = signAccessToken({ id: "bench-user-1", role: "admin", email: "bench@example.com" });
  const endpoints = buildEndpoints(token);
  const results = [];

  try {
    for (const ep of endpoints) {
      results.push(await benchmarkEndpoint(baseUrl, ep));
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  const report = {
    generatedAt: new Date().toISOString(),
    config: { durationMs: DURATION_MS, concurrency: CONCURRENCY },
    results,
  };

  fs.writeFileSync(path.join(__dirname, "report.json"), JSON.stringify(report, null, 2));

  const mdLines = [
    "# API Benchmark Report",
    "",
    `- Generated: \`${report.generatedAt}\``,
    `- Concurrency: \`${CONCURRENCY}\` | Duration per endpoint: \`${DURATION_MS}ms\``,
    "",
    "| Endpoint | Requests | RPS | 5xx Error % | 429 Rate-Limited | TTFB p50 (ms) | p50 (ms) | p95 (ms) | p99 (ms) |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...results.map(
      (r) =>
        `| \`${r.endpoint}\` | ${r.requests} | ${r.rps} | ${r.errorRatePct}% | ${r.rateLimited429} | ${r.ttfbP50Ms} | ${r.p50Ms} | ${r.p95Ms} | ${r.p99Ms} |`
    ),
    "",
  ];
  fs.writeFileSync(path.join(__dirname, "REPORT.md"), mdLines.join("\n"));

  console.table(results);
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runBenchmarks().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
