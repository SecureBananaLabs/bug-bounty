import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { cpus, totalmem } from "node:os";
import { performance } from "node:perf_hooks";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import https from "node:https";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const autocannon = require("autocannon");
const jwt = require("jsonwebtoken");
const isSmoke = process.argv.includes("--smoke");

function loadBenchmarkEnv() {
  const envPath = resolve(root, ".env.benchmark");
  if (!existsSync(envPath)) return;

  for (const line of readFileSync(envPath).split(/\r?\n/)) {
    const entry = line.trim();
    if (!entry || entry.startsWith("#")) continue;
    const separator = entry.indexOf("=");
    if (separator < 1) continue;

    const key = entry.slice(0, separator).trim();
    let value = entry.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function readFileSync(path) {
  return require("node:fs").readFileSync(path, "utf8");
}

loadBenchmarkEnv();
const { endpoints } = await import("./manifest.mjs");
await import("./check-coverage.mjs");

const durationSeconds = Number(isSmoke ? 1 : process.env.BENCHMARK_DURATION_SECONDS ?? 10);
const connections = Number(isSmoke ? 1 : process.env.BENCHMARK_CONNECTIONS ?? 10);
const ttfbSamples = Number(isSmoke ? 1 : process.env.BENCHMARK_TTFB_SAMPLES ?? 5);
const port = Number(process.env.BENCHMARK_PORT ?? 4010);
const thresholds = JSON.parse(await readFile(resolve(root, "benchmarks/thresholds.json"), "utf8"));

for (const [name, value] of Object.entries({ durationSeconds, connections, ttfbSamples, port })) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive number`);
}

function requestOnce(baseUrl, endpoint, token) {
  const requestData = endpoint.setupRequest
    ? endpoint.setupRequest({ method: endpoint.method, path: endpoint.path, headers: { ...endpoint.headers }, body: endpoint.body }, {})
    : endpoint;
  const target = new URL(endpoint.path, baseUrl);
  const client = target.protocol === "https:" ? https : http;
  const started = performance.now();
  const headers = {
    ...requestData.headers,
    authorization: `Bearer ${token}`,
    "content-length": requestData.body === undefined ? undefined : Buffer.byteLength(requestData.body)
  };
  for (const key of Object.keys(headers)) {
    if (headers[key] === undefined) delete headers[key];
  }

  return new Promise((resolvePromise, rejectPromise) => {
    const req = client.request(target, { method: requestData.method, headers }, (res) => {
      const ttfbMs = performance.now() - started;
      res.resume();
      res.on("end", () => resolvePromise({ ttfbMs, statusCode: res.statusCode }));
    });
    req.setTimeout(10000, () => req.destroy(new Error("TTFB probe timed out")));
    req.on("error", rejectPromise);
    if (requestData.body !== undefined) req.write(requestData.body);
    req.end();
  });
}

function runAutocannon(baseUrl, endpoint, token) {
  return new Promise((resolvePromise, rejectPromise) => {
    const responseTimes = [];
    const runner = autocannon({
      url: baseUrl,
      requests: [{
        method: endpoint.method,
        path: endpoint.path,
        headers: { ...endpoint.headers, authorization: `Bearer ${token}` },
        body: endpoint.body,
        ...(endpoint.setupRequest ? { setupRequest: endpoint.setupRequest } : {})
      }],
      connections,
      pipelining: 1,
      duration: durationSeconds,
      title: `${endpoint.method} ${endpoint.path}`
    }, (error, result) => {
      if (error) rejectPromise(error);
      else resolvePromise({ result, responseTimes });
    });
    runner.on("response", (_client, _statusCode, _responseBytes, responseTime) => responseTimes.push(responseTime));
    runner.on("error", rejectPromise);
  });
}

async function waitForServer(baseUrl, child) {
  const deadline = Date.now() + 15000;
  let lastError;
  while (Date.now() < deadline) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`Local API exited with code ${child.exitCode}`);
    }
    try {
      await new Promise((resolvePromise, rejectPromise) => {
        const target = new URL("/health", baseUrl);
        const client = target.protocol === "https:" ? https : http;
        const req = client.get(target, (res) => {
          res.resume();
          res.on("end", () => res.statusCode >= 200 && res.statusCode < 300
            ? resolvePromise()
            : rejectPromise(new Error(`Health check returned ${res.statusCode}`)));
        });
        req.setTimeout(1000, () => req.destroy(new Error("Health check timed out")));
        req.on("error", rejectPromise);
      });
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
    }
  }
  throw new Error(`API did not become healthy at ${baseUrl}: ${lastError?.message ?? "timeout"}`);
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

function round(value) {
  return Number(value.toFixed(2));
}

function formatMarkdown(report) {
  const lines = [
    "# API benchmark results",
    "",
    `- Started: ${report.startedAt}`,
    `- Target: ${report.target}`,
    `- Runtime: Node ${report.runtime.node}, ${report.runtime.platform}/${report.runtime.arch}, ${report.runtime.logicalCpus} logical CPUs, ${report.runtime.totalMemoryGiB} GiB RAM`,
    `- Load: ${report.configuration.connections} connection(s), ${report.configuration.durationSeconds}s per endpoint, ${report.configuration.ttfBProbeSamples} TTFB probe(s) per endpoint`,
    "- TTFB is measured from request dispatch until response headers arrive.",
    "",
    "| Endpoint | p50 ms | p95 ms | p99 ms | Sustained RPS | Peak RPS | Error rate | Mean TTFB ms | p95 TTFB ms |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"
  ];

  for (const result of report.results) {
    lines.push(`| ${result.method} ${result.path} | ${result.latencyMs.p50} | ${result.latencyMs.p95} | ${result.latencyMs.p99} | ${result.requestsPerSecond.sustained} | ${result.requestsPerSecond.peak} | ${result.errorRatePercent}% | ${result.ttfbMs.mean} | ${result.ttfbMs.p95} |`);
  }

  lines.push("", `Threshold result: ${report.thresholdPass ? "PASS" : "FAIL"}.`, "");
  return lines.join("\n");
}

let child;
let baseUrl = process.env.BENCHMARK_BASE_URL?.replace(/\/$/, "");
let token = process.env.BENCHMARK_TOKEN;
let jwtSecret;
let childReady;
let startedAt = new Date().toISOString();

try {
  if (!baseUrl) {
    jwtSecret = process.env.JWT_SECRET || require("node:crypto").randomBytes(32).toString("hex");
    token = jwt.sign({ sub: "benchmark", role: "admin", benchmark: true }, jwtSecret, { expiresIn: "1h" });
    baseUrl = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, ["apps/api/src/server.js"], {
      cwd: root,
      env: { ...process.env, PORT: String(port), JWT_SECRET: jwtSecret, BENCHMARK_MODE: "true" },
      stdio: ["ignore", "pipe", "pipe"]
    });
    childReady = new Promise((resolvePromise, rejectPromise) => {
      let output = "";
      child.stdout.on("data", (chunk) => {
        const text = chunk.toString();
        output += text;
        process.stdout.write(`[api] ${text}`);
        if (output.includes(`API listening on http://localhost:${port}`)) resolvePromise();
      });
      child.once("error", rejectPromise);
      child.once("exit", (code) => rejectPromise(new Error(`Local API exited before startup with code ${code}`)));
    });
    child.stderr.on("data", (chunk) => process.stderr.write(`[api] ${chunk}`));
  } else if (!token) {
    throw new Error("BENCHMARK_TOKEN is required when BENCHMARK_BASE_URL targets an existing server");
  }

  if (childReady) await childReady;
  await waitForServer(baseUrl, child);
  console.log(`Benchmarking ${endpoints.length} API endpoints at ${baseUrl}`);
  const results = [];

  for (const endpoint of endpoints) {
    const { result: load, responseTimes } = await runAutocannon(baseUrl, endpoint, token);
    const probes = [];
    for (let index = 0; index < ttfbSamples; index += 1) {
      probes.push(await requestOnce(baseUrl, endpoint, token));
    }

    const statusCounts = Object.values(load.statusCodeStats ?? {}).reduce((sum, status) => sum + Number(status.count ?? 0), 0);
    const transportErrors = load.errors + load.timeouts + load.mismatches;
    const errorCount = load.non2xx + transportErrors;
    const totalRequests = statusCounts + transportErrors;
    const ttfbValues = probes.map((probe) => probe.ttfbMs);
    const result = {
      method: endpoint.method,
      path: endpoint.path,
      requestBodyBytes: endpoint.body === undefined ? 0 : Buffer.byteLength(endpoint.body),
      latencyMs: { p50: round(percentile(responseTimes, 50)), p95: round(percentile(responseTimes, 95)), p99: round(percentile(responseTimes, 99)) },
      requestsPerSecond: { sustained: round(load.requests.average), peak: round(load.requests.max) },
      errorRatePercent: totalRequests === 0 ? 100 : round((errorCount / totalRequests) * 100),
      errors: { non2xx: load.non2xx, connection: load.errors, timeout: load.timeouts, mismatch: load.mismatches },
      ttfbMs: { mean: round(ttfbValues.reduce((sum, value) => sum + value, 0) / ttfbValues.length), p95: round(percentile(ttfbValues, 95)), samples: ttfbValues.length },
      statusCodeStats: load.statusCodeStats
    };
    result.threshold = thresholds[`${result.method} ${result.path}`] ?? thresholds.default;
    result.thresholdPass = result.latencyMs.p99 <= result.threshold.maxP99Ms
      && result.ttfbMs.p95 <= result.threshold.maxTtfbMs
      && result.errorRatePercent <= result.threshold.maxErrorRatePercent
      && result.requestsPerSecond.sustained >= result.threshold.minSustainedRps;
    results.push(result);
    console.log(`${result.thresholdPass ? "PASS" : "FAIL"} ${result.method.padEnd(4)} ${result.path.padEnd(34)} p99=${result.latencyMs.p99}ms TTFB=${result.ttfbMs.p95}ms RPS=${result.requestsPerSecond.sustained}/${result.requestsPerSecond.peak} errors=${result.errorRatePercent}%`);
  }

  const report = {
    startedAt,
    target: new URL(baseUrl).origin,
    runtime: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      logicalCpus: cpus().length,
      totalMemoryGiB: round(totalmem() / 1024 ** 3)
    },
    configuration: { connections, durationSeconds, ttfBProbeSamples: ttfbSamples, smoke: isSmoke },
    thresholds,
    thresholdPass: results.every((result) => result.thresholdPass),
    results
  };

  const timestamp = startedAt.replace(/[:.]/g, "-");
  const resultDirectory = resolve(root, "benchmarks/results");
  await mkdir(resultDirectory, { recursive: true });
  await writeFile(resolve(resultDirectory, `${timestamp}.json`), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(resolve(resultDirectory, `${timestamp}.md`), formatMarkdown(report));
  console.log(`Wrote benchmarks/results/${timestamp}.json and .md`);
  if (!report.thresholdPass) process.exitCode = 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) child.kill();
}
