import test from "node:test";
import assert from "node:assert/strict";
import { registerSchema } from "../validators/auth.js";
import { createApp } from "../app.js";

// --- Unit: schema validation ---

test("registerSchema rejects role=admin", () => {
  const result = registerSchema.safeParse({
    email: "admin@test.com",
    password: "password123",
    role: "admin",
  });
  assert.equal(result.success, false);
  if (!result.success) {
    const issues = result.error.issues;
    assert.ok(issues.some((i) => i.path.includes("role") && i.code === "invalid_enum_value"));
  }
});

test("registerSchema accepts role=client", () => {
  const result = registerSchema.safeParse({
    email: "client@test.com",
    password: "password123",
    role: "client",
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.role, "client");
  }
});

test("registerSchema defaults to client when role omitted", () => {
  const result = registerSchema.safeParse({
    email: "default@test.com",
    password: "password123",
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.role, "client");
  }
});

// --- Integration: HTTP endpoint ---

test("POST /api/auth/register with role=client returns 201", async () => {
  const app = createApp();
  const server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "itg-client@test.com",
      password: "password123",
      role: "client",
    }),
  });

  assert.equal(response.status, 201);

  const body = await response.json();
  assert.equal(body.data.role, "client");

  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("POST /api/auth/register without role defaults to client", async () => {
  const app = createApp();
  const server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "itg-default@test.com",
      password: "password123",
    }),
  });

  assert.equal(response.status, 201);

  const body = await response.json();
  assert.equal(body.data.role, "client");

  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});
