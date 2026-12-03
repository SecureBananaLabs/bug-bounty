/**
 * Full benchmark run: start (or reuse) the API, seed data, measure every endpoint
 * in the catalogue, write JSON + Markdown to ./results, and exit non-zero when a
 * p99 or error-rate threshold in thresholds.json is exceeded.
 *
 * Usage:  npm --prefix benchmarks run bench
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalog } from "./catalog.mjs";
import { startApi } from "./server.mjs";
import { measureLatencyThroughput, measureTtfb, errorRate } from "./measure.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const RESULTS = path.resolve(HERE, "..", process.env.BENCH_RESULTS_DIR || "results");

const cfg = {
  host: process.env.BENCH_HOST || "http://localhost:4100",
  startServer: (process.env.BENCH_START_SERVER ?? "true") !== "false",
  startPort: Number(process.env.BENCH_START_PORT || 4100),
  duration: Number(process.env.BENCH_DURATION || 10),
  connections: Number(process.env.BENCH_CONNECTIONS || 50),
  pipelining: Number(process.env.BENCH_PIPELINING || 1),
  seed: (process.env.BENCH_SEED ?? "true") !== "false",
};

let thresholds = {};
try { thresholds = JSON.parse(fs.readFileSync(path.resolve(HERE, "..", "thresholds.json"), "utf8")); }
catch { console.warn("[bench] no thresholds.json: thresholds not enforced"); }

const startedAt = new Date();
let api = null;
if (cfg.startServer) {
  api = await startApi({ port: cfg.startPort });
  cfg.host = api.base;
}
if (cfg.seed && api) {
  const seeded = await api.seedData();
  console.log(`[bench] seeded ${seeded.jobs} jobs`);
}

const catalog = buildCatalog({ base: cfg.host, token: api?.token ?? null });
const results = [];
const failures = [];

for (const endpoint of catalog) {
  process.stdout.write(`[bench] ${endpoint.id} (${endpoint.method} ${endpoint.path.split("?")[0]}) `);
  try {
    const latency = await measureLatencyThroughput(endpoint, {
      duration: cfg.duration, connections: cfg.connections, pipelining: cfg.pipelining,
    });
    const ttfb = await measureTtfb(endpoint, { samples: cfg.duration >= 10 ? 40 : 10 });
    const errPct = errorRate(latency);
    const row = {
      id: endpoint.id, method: endpoint.method, path: endpoint.path,
      group: endpoint.group, authenticated: Boolean(endpoint.auth),
      latency_ms: latency.latency_ms, rps: latency.rps_avg,
      error_rate_pct: errPct, ttfb_ms: { p50: ttfb.p50_ms, p95: ttfb.p95_ms, p99: ttfb.p99_ms },
      detail: { latency, ttfb },
    };
    results.push(row);

    const t = thresholds[endpoint.id] || {};
    const breach = [];
    if (t.p99_ms && row.latency_ms.p99 > t.p99_ms) breach.push(`p99 ${row.latency_ms.p99}ms > ${t.p99_ms}ms`);
    if (t.error_rate_pct !== undefined && row.error_rate_pct > t.error_rate_pct) breach.push(`error rate ${row.error_rate_pct}% > ${t.error_rate_pct}%`);
    if (breach.length) failures.push({ id: endpoint.id, breach });
    process.stdout.write(`p50=${row.latency_ms.p50}ms p99=${row.latency_ms.p99}ms rps=${row.rps} err=${errPct}%${breach.length ? "  THRESHOLD BREACH: " + breach.join("; ") : ""}\n`);
  } catch (e) {
    results.push({ id: endpoint.id, ok: false, error: String(e?.message || e) });
    failures.push({ id: endpoint.id, breach: ["measurement failed: " + String(e?.message || e)] });
    process.stdout.write(`FAILED: ${String(e?.message || e)}\n`);
  }
}

fs.mkdirSync(RESULTS, { recursive: true });
const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
const jsonPath = path.join(RESULTS, `benchmark-${stamp}.json`);
const mdPath = path.join(RESULTS, `benchmark-${stamp}.md`);

const payload = {
  generated_at: startedAt.toISOString(),
  tool: { name: "@freelanceflow/benchmarks", autocannon: "7.x", node: process.version, platform: process.platform },
  config: { host: cfg.host, duration_s: cfg.duration, connections: cfg.connections, pipelining: cfg.pipelining },
  endpoints: results,
  summary: {
    count: results.length,
    worst_p99_ms: Math.max(...results.map((r) => r.latency_ms?.p99 ?? 0)),
    best_rps: Math.max(...results.map((r) => r.rps ?? 0)),
    any_errors: results.some((r) => (r.error_rate_pct ?? 0) > 0),
    failures,
  },
};
fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2) + "\n");
fs.writeFileSync(mdPath, toMarkdown(payload) + "\n");
console.log(`[bench] wrote ${path.relative(process.cwd(), jsonPath)} and ${path.relative(process.cwd(), mdPath)}`);

api?.stop();
if (failures.length) {
  console.error(`[bench] ${failures.length} endpoint(s) exceeded thresholds`);
  process.exit(1);
}

function toMarkdown(p) {
  const L = [];
  L.push("# Benchmark results — FreelanceFlow API");
  L.push("");
  L.push(`- Generated: ${p.generated_at}`);
  L.push(`- Target: \`${p.config.host}\``);
  L.push(`- Profile: ${p.config.duration_s}s per endpoint, ${p.config.connections} connections, pipelining ${p.config.pipelining}`);
  L.push(`- Node ${p.tool.node} on ${p.tool.platform}, autocannon ${p.tool.autocannon}`);
  L.push("");
  L.push("| Endpoint | Method | Auth | p50 (ms) | p95 (ms) | p99 (ms) | TTFB p50 (ms) | RPS | Error rate |");
  L.push("|---|---|---|---|---|---|---|---|---|");
  for (const r of p.endpoints) {
    L.push(`| ${r.id} | ${r.method} | ${r.authenticated ? "yes" : "no"} | ${r.latency_ms?.p50 ?? "-"} | ${r.latency_ms?.p97_5 ?? "-"} | ${r.latency_ms?.p99 ?? "-"} | ${r.ttfb_ms?.p50 ?? "-"} | ${r.rps ?? "-"} | ${r.error_rate_pct ?? "-"}% |`);
  }
  L.push("");
  L.push("## Threshold breaches");
  L.push("");
  if (!p.summary.failures.length) L.push("None. Every measured endpoint is inside its configured threshold.");
  else for (const f of p.summary.failures) L.push(`- **${f.id}**: ${f.breach.join("; ")}`);
  L.push("");
  L.push("## How to reproduce");
  L.push("");
  L.push("```bash");
  L.push("cp benchmarks/.env.benchmark.example benchmarks/.env.benchmark");
  L.push("npm --prefix benchmarks install");
  L.push("npm run benchmark");
  L.push("```");
  return L.join("\n");
}