import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";

// The shared limiter allows 200 requests per 15-minute window. A readiness
// probe polling every 5 s issues 180 requests in that window, so without an
// exemption the probe exhausts the bucket and then rate-limits itself - the
// instance looks dead while being perfectly healthy.
test("GET /health is not rate-limited", async () => {
  const app = createApp();
  const server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const { port } = server.address();

  try {
    let lastStatus = 0;
    // One more than the configured limit, so a non-exempt route would 429.
    for (let i = 0; i < 205; i += 1) {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      lastStatus = response.status;
    }
    assert.equal(lastStatus, 200, "health must answer 200 even after the API budget is exhausted");
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
