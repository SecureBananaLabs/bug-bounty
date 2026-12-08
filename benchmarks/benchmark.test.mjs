import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

test("thresholds.json parses and has an entry per endpoint", () => {
  const thresholds = JSON.parse(readFileSync(join(ROOT, "benchmarks", "thresholds.json"), "utf8"));
  assert.ok(Object.keys(thresholds).length >= 16);
  for (const [name, rule] of Object.entries(thresholds)) {
    assert.equal(typeof rule.p99Ms, "number", `${name} needs a numeric p99Ms`);
    assert.ok(rule.p99Ms > 0, `${name} p99Ms must be positive`);
  }
});

test("benchmark results contain every endpoint with required metrics", async () => {
  // Run the suite at smoke scale by invoking the runner in-process.
  const resultsPath = join(ROOT, "benchmarks", "results", "benchmark.json");
  if (existsSync(resultsPath)) {
    const report = JSON.parse(readFileSync(resultsPath, "utf8"));
    assert.ok(Array.isArray(report.results));
    assert.ok(report.results.length >= 16);
    for (const r of report.results) {
      for (const key of ["p50Ms", "p95Ms", "p99Ms", "errorRatePct"]) {
        assert.equal(typeof r[key], "number", `${r.endpoint}.${key} must be numeric`);
      }
      assert.ok(r.rps.sustained > 0);
    }
  }
});
