/**
 * Smoke benchmark: a short, low-concurrency pass over the same catalogue, for CI.
 * Fails the build when any p99 threshold in thresholds.json is exceeded.
 *
 * Usage:  npm --prefix benchmarks run smoke
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");

const env = {
  ...process.env,
  BENCH_DURATION: process.env.BENCH_SMOKE_DURATION || "3",
  BENCH_CONNECTIONS: process.env.BENCH_SMOKE_CONNECTIONS || "5",
  BENCH_RESULTS_DIR: "results/smoke",
};

try {
  execFileSync(process.execPath, [path.join(HERE, "bench.mjs")], {
    cwd: path.resolve(HERE, ".."),
    env,
    stdio: "inherit",
  });
  console.log("[smoke] all endpoints within thresholds");
} catch (e) {
  console.error("[smoke] threshold breach or measurement failure (see output above)");
  process.exit(1);
}
void ROOT;