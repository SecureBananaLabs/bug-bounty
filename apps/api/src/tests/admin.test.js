import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";
import { signAccessToken } from "../utils/jwt.js";

function makeToken(overrides = {}) {
  const payload = { id: "u1", email: "test@test.com", role: "freelancer", ...overrides };
  return signAccessToken(payload);
}

async function withApp(fn) {
  const app = createApp();
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  try {
    await fn(port, app, server);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test("GET /api/admin/metrics returns 401 without token", async () => {
  await withApp(async (port) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/admin/metrics`);
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.success, false);
  });
});

test("GET /api/admin/metrics returns 403 for non-admin user", async () => {
  await withApp(async (port) => {
    const token = makeToken({ role: "freelancer" });
    const res = await fetch(`http://127.0.0.1:${port}/api/admin/metrics`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.ok(body.message.includes("admin"));
  });
});

test("GET /api/admin/metrics returns 200 for admin user", async () => {
  await withApp(async (port) => {
    const token = makeToken({ role: "admin" });
    const res = await fetch(`http://127.0.0.1:${port}/api/admin/metrics`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
  });
});
