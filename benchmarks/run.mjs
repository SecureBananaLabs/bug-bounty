import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import autocannon from "autocannon";
import { createAppWith } from "../apps/api/src/app.js";
import { createRateLimiter } from "../apps/api/src/middleware/rateLimit.js";
import { signAccessToken } from "../apps/api/src/utils/jwt.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function readArgs() {
  const args = process.argv.slice(2);
  const opts = { host: "127.0.0.1", connections: 10, duration: 5, threshold: 500 };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--host") opts.host = args[i + 1], i += 1;
    else if (args[i] === "--connections") opts.connections = Number(args[i + 1]), i += 1;
    else if (args[i] === "--duration") opts.duration = Number(args[i + 1]), i += 1;
    else if (args[i] === "--threshold") opts.threshold = Number(args[i + 1]), i += 1;
  }
  return opts;
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

async function runAutocannon(opts, url, method, headers, body) {
  return new Promise((resolve, reject) => {
    const instance = autocannon(
      { url, method, headers, ...(body ? { body } : {}), connections: opts.connections, duration: opts.duration, quiet: true },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    instance.on("done", () => {});
  });
}

function extractMetrics(result) {
  const sent = Math.max(result.requests.sent ?? result.requests.total, 1);
  return {
    p50Ms: round3(result.latency.p50 ?? result.latency.mean),
    p95Ms: round3(result.latency.p95 ?? result.latency.mean),
    p99Ms: round3(result.latency.p99 ?? result.latency.max),
    ttfbMs: {
      mean: round3(result.latency.mean)
    },
    latencyMaxMs: round3(result.latency.max),
    rps: {
      sustained: round3(result.requests.average),
      peak: round3(result.requests.max ?? result.requests.median)
    },
    errorRatePct: round3(((result.non2xx + result.errors) / sent) * 100),
    statusCodes: result.statusCodeStats,
    totalRequests: result.requests.total,
    timeouts: result.timeouts
  };
}

async function main() {
  const opts = readArgs();
  // Benchmarks run against a fresh app with an effectively unlimited
  // limiter: the stock 200 req / 15 min per-IP apiLimiter would start
  // 429-ing partway through the suite.
  const benchmarkLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 10_000_000 });
  const server = createAppWith({ limiter: benchmarkLimiter }).listen(0);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const { port } = server.address();
  const baseUrl = `http://${opts.host}:${port}`;

  // Dedicated benchmark token for auth-protected routes (same secret as auth middleware).
  const benchmarkToken = signAccessToken({ sub: "usr_benchmark", role: "admin" });
  const authHeaders = { authorization: `Bearer ${benchmarkToken}` };

  const endpoints = [
    { name: "GET /health", path: "/health", method: "GET", auth: false },
    { name: "GET /api/users", path: "/api/users", method: "GET", auth: false },
    { name: "POST /api/users", path: "/api/users", method: "POST", auth: false,
      body: JSON.stringify({ email: "bench@example.com", password: "benchmark123", role: "client" }),
      headers: { "content-type": "application/json" } },
    { name: "GET /api/jobs", path: "/api/jobs", method: "GET", auth: false },
    { name: "POST /api/jobs", path: "/api/jobs", method: "POST", auth: false,
      body: JSON.stringify({ title: "Benchmark job", description: "Payload sized like production job posts.", budgetMin: 100, budgetMax: 500, categoryId: "cat_1", skills: ["node"] }),
      headers: { "content-type": "application/json" } },
    { name: "GET /api/proposals", path: "/api/proposals", method: "GET", auth: false },
    { name: "POST /api/proposals", path: "/api/proposals", method: "POST", auth: false,
      body: JSON.stringify({ jobId: "job_1", freelancerId: "usr_1", amount: 250, coverLetter: "Benchmark proposal payload of realistic length." }),
      headers: { "content-type": "application/json" } },
    { name: "POST /api/payments", path: "/api/payments", method: "POST", auth: false,
      body: JSON.stringify({ amount: 2500, currency: "usd", jobId: "job_1" }),
      headers: { "content-type": "application/json" } },
    { name: "GET /api/reviews", path: "/api/reviews", method: "GET", auth: false },
    { name: "POST /api/reviews", path: "/api/reviews", method: "POST", auth: false,
      body: JSON.stringify({ jobId: "job_1", reviewerId: "usr_2", rating: 5, comment: "Benchmark review comment with realistic length." }),
      headers: { "content-type": "application/json" } },
    { name: "GET /api/messages", path: "/api/messages", method: "GET", auth: false },
    { name: "POST /api/messages", path: "/api/messages", method: "POST", auth: false,
      body: JSON.stringify({ senderId: "usr_1", receiverId: "usr_2", body: "Benchmark message payload with realistic length." }),
      headers: { "content-type": "application/json" } },
    { name: "GET /api/notifications", path: "/api/notifications", method: "GET", auth: false },
    { name: "POST /api/notifications", path: "/api/notifications", method: "POST", auth: false,
      body: JSON.stringify({ userId: "usr_1", title: "Benchmark notification", body: "Realistic length notification body." }),
      headers: { "content-type": "application/json" } },
    { name: "GET /api/search", path: "/api/search?q=node", method: "GET", auth: false },
    { name: "GET /api/admin/metrics", path: "/api/admin/metrics", method: "GET", auth: true }
  ];

  const thresholds = JSON.parse(readFileSync(join(ROOT, "benchmarks", "thresholds.json"), "utf8"));
  const startedAt = new Date().toISOString();
  const results = [];

  for (const endpoint of endpoints) {
    const headers = { ...(endpoint.headers ?? {}) };
    if (endpoint.auth) Object.assign(headers, authHeaders);
    const result = await runAutocannon(opts, baseUrl + endpoint.path, endpoint.method, headers, endpoint.body);
    const metrics = extractMetrics(result);
    const limit = thresholds[endpoint.name]?.p99Ms ?? opts.threshold;
    results.push({
      endpoint: endpoint.name,
      method: endpoint.method,
      authenticated: endpoint.auth,
      connections: opts.connections,
      durationSec: opts.duration,
      ...metrics,
      p99ThresholdMs: limit,
      gatePassed: metrics.p99Ms <= limit
    });
    console.log(`${endpoint.name} p99=${metrics.p99Ms}ms rps=${metrics.rps.sustained} err=${metrics.errorRatePct}% gate=${metrics.p99Ms <= limit ? "PASS" : "FAIL"}`);
  }

  const gatePassed = results.every((r) => r.gatePassed);
  mkdirSync(join(ROOT, "benchmarks", "results"), { recursive: true });

  writeFileSync(
    join(ROOT, "benchmarks", "results", "benchmark.json"),
    JSON.stringify({ startedAt, target: baseUrl, opts: { ...opts }, gatePassed, results }, null, 2) + "\n"
  );

  const lines = [
    "# Benchmark Results",
    "",
    `- Started: ${startedAt}`,
    `- Target: ${baseUrl} (in-process Express server, loopback)`,
    `- Connections: ${opts.connections} · Duration: ${opts.duration}s per endpoint`,
    `- Regression gate: ${gatePassed ? "PASS" : "FAIL"} (p99 ≤ thresholds.json)`,
    "",
    "| Endpoint | p50 (ms) | p95 (ms) | p99 (ms) | TTFB mean (ms) | RPS sustained | RPS median | Error % | Total req | Gate |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"
  ];
  for (const r of results) {
    lines.push(`| ${r.endpoint} | ${r.p50Ms} | ${r.p95Ms} | ${r.p99Ms} | ${r.ttfbMs.mean} | ${r.rps.sustained} | ${r.rps.peak} | ${r.errorRatePct} | ${r.totalRequests} | ${r.gatePassed ? "✅" : "❌"} |`);
  }
  writeFileSync(join(ROOT, "benchmarks", "results", "benchmark.md"), lines.join("\n") + "\n");

  console.log(`\nGate ${gatePassed ? "PASSED" : "FAILED"} · results written to benchmarks/results/`);
  server.close();
  process.exit(gatePassed ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
