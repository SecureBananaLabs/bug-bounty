import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { signAccessToken } from "../utils/jwt.js";

test("/api/users requires authentication for creation", async (t) => {
  const server = createApp().listen(0);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const url = `http://127.0.0.1:${server.address().port}/api/users`;
  async function getUsers() {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.ok(Array.isArray(payload.data));
    return payload.data;
  }

  const rejectedCredentials = [
    { name: "missing authorization", message: "Unauthorized" },
    { name: "non-bearer authorization", authorization: "Basic credentials", message: "Unauthorized" },
    // HTTP trims trailing whitespace, so an empty bearer header arrives as "Bearer".
    { name: "empty bearer token", authorization: "Bearer ", message: "Unauthorized" },
    { name: "malformed token", authorization: "Bearer invalid-token", message: "Invalid token" },
    {
      name: "expired token",
      authorization: `Bearer ${jwt.sign({ sub: "test-user" }, env.jwtSecret, { expiresIn: -1 })}`,
      message: "Invalid token"
    },
    {
      name: "incorrectly signed token",
      authorization: `Bearer ${jwt.sign({ sub: "test-user" }, `${env.jwtSecret}-wrong`, { expiresIn: "15m" })}`,
      message: "Invalid token"
    }
  ];

  for (const { name, authorization, message } of rejectedCredentials) {
    await t.test(`rejects ${name} without creating a user`, async () => {
      const before = await getUsers();
      const headers = { "Content-Type": "application/json" };
      if (authorization !== undefined) headers.Authorization = authorization;

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Rejected user", email: `${name.replaceAll(" ", "-")}@example.test` })
      });
      const payload = await response.json();
      const after = await getUsers();

      assert.equal(response.status, 401);
      assert.deepEqual(payload, { success: false, message });
      assert.deepEqual(after, before);
    });
  }

  await t.test("creates exactly one user with a valid access token", async () => {
    const before = await getUsers();
    const user = { name: "Authenticated user", email: "authenticated@example.test" };
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${signAccessToken({ sub: "test-user" })}`
      },
      body: JSON.stringify(user)
    });
    const payload = await response.json();

    assert.equal(response.status, 201);
    assert.equal(typeof payload.data.id, "string");
    assert.ok(payload.data.id.length > 0);
    assert.deepEqual(payload, { success: true, data: { id: payload.data.id, ...user } });
    assert.deepEqual(await getUsers(), [...before, payload.data]);
  });
});
