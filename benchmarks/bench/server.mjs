/**
 * Starts the API in-process and waits for it to answer, so a benchmark run never
 * depends on a human having a terminal open. Returns a handle with stop().
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export async function startApi({ port = 4100, seedUser = true } = {}) {
  const child = spawn(process.execPath, [path.join(ROOT, "apps", "api", "src", "server.js")], {
    cwd: path.join(ROOT, "apps", "api"),
    env: {
      ...process.env,
      PORT: String(port),
      // The global limiter (200 req / 15 min by default) answers 429 to a load
      // run within a second, which would make every number below a measurement of
      // the limiter rather than of the handler. The benchmark therefore runs the
      // API with the limiter disabled unless explicitly asked to include it.
      RATE_LIMIT_MAX: process.env.BENCH_INCLUDE_RATE_LIMIT === "true"
        ? (process.env.RATE_LIMIT_MAX ?? "200")
        : "0",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d.toString()));

  const base = `http://localhost:${port}`;
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`API exited early (${child.exitCode}): ${stderr.slice(0, 400)}`);
    try {
      const r = await fetch(`${base}/health`);
      if (r.ok) break;
    } catch { /* not up yet */ }
    if (Date.now() > deadline) {
      child.kill();
      throw new Error("API did not answer /health within 30s: " + stderr.slice(0, 400));
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  let token = null;
  if (seedUser) {
    const EMAIL = "bench-local@example.com";
    const PASSWORD = "bench-local-pass-1";
    try {
      await fetch(`${base}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: EMAIL, password: PASSWORD, role: "admin" }),
      });
    } catch { /* a repeat registration is fine */ }
    try {
      const login = await fetch(`${base}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
      });
      const j = await login.json();
      token = j?.data?.token ?? null;
    } catch { /* unauthenticated endpoints are still measured */ }
  }

  return {
    base,
    token,
    async seedData() {
      const h = { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
      const job = {
        title: "Benchmark seed job",
        description: "Seeded by the benchmark suite; safe to delete.",
        budgetMin: 100,
        budgetMax: 5000,
        categoryId: "cat_benchmark",
        skills: ["benchmark", "qa"],
      };
      const jobs = [];
      for (let i = 0; i < 12; i++) {
        const r = await fetch(`${base}/api/jobs`, { method: "POST", headers: h, body: JSON.stringify({ ...job, title: `${job.title} ${i}` }) });
        if (r.ok) jobs.push((await r.json())?.data?.id);
      }
      for (let i = 0; i < 12; i++) {
        const jobId = jobs[i % Math.max(jobs.length, 1)] || "seed-job";
        await fetch(`${base}/api/proposals`, { method: "POST", headers: h, body: JSON.stringify({ jobId, coverLetter: "Seeded proposal for benchmark payload realism.", bid: 500 + i }) });
        await fetch(`${base}/api/reviews`, { method: "POST", headers: h, body: JSON.stringify({ jobId, rating: 5, comment: "Seeded review for benchmark payload realism." }) });
        await fetch(`${base}/api/messages`, { method: "POST", headers: h, body: JSON.stringify({ threadId: "seed-thread", body: "Seeded message for benchmark payload realism." }) });
        await fetch(`${base}/api/notifications`, { method: "POST", headers: h, body: JSON.stringify({ type: "benchmark.seed", payload: { i, at: new Date().toISOString() } }) });
      }
      return { jobs: jobs.length };
    },
    stop() {
      child.kill("SIGTERM");
    },
  };
}