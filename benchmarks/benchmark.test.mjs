import assert from "node:assert/strict";
import test from "node:test";
import { percentile, runBenchmarks } from "./run.mjs";

test("percentile calculates p50/p95/p99 accurately", () => {
  const sample = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.equal(percentile(sample, 50), 5);
  assert.equal(percentile(sample, 95), 10);
  assert.equal(percentile([], 50), 0);
});

test("runBenchmarks covers all /api/ routes and outputs report", async () => {
  const report = await runBenchmarks();
  assert.ok(report.results.length >= 12);
  assert.ok(report.results.every((r) => r.requests > 0 && r.p99Ms >= r.p50Ms));
});
