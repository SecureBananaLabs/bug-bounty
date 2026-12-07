import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { createApp } from "../app.js";
import { signAccessToken, verifyAccessToken } from "../utils/jwt.js";

async function refreshEndpoint(t) {
  const server = createApp().listen(0);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  return `http://127.0.0.1:${server.address().port}/api/auth/refresh`;
}

const rejectedRequests = [
  { name: "missing credentials", authorization: undefined, message: "Unauthorized" },
  { name: "malformed authorization scheme", authorization: "Basic credentials", message: "Unauthorized" },
  { name: "empty bearer token", authorization: "Bearer ", message: "Unauthorized" },
  {
    name: "invalid signature",
    authorization: () => `Bearer ${jwt.sign({ sub: "usr_attacker", role: "admin" }, "invalid-refresh-test-secret", { expiresIn: "15m" })}`,
    message: "Invalid token"
  },
  {
    name: "expired token",
    authorization: () => `Bearer ${signAccessToken({ sub: "usr_expired", role: "client", iat: Math.floor(Date.now() / 1000) - 1800 })}`,
    message: "Invalid token"
  }
];

for (const { name, authorization, message } of rejectedRequests) {
  test(`POST /api/auth/refresh rejects ${name}`, async (t) => {
    const url = await refreshEndpoint(t);
    const headers = {};
    if (authorization !== undefined) {
      headers.Authorization = typeof authorization === "function" ? authorization() : authorization;
    }

    const response = await fetch(url, { method: "POST", headers });
    const payload = await response.json();

    assert.equal(response.status, 401);
    assert.deepEqual(payload, { success: false, message });
    assert.equal(payload.data?.token, undefined);
  });
}

for (const user of [
  { sub: "usr_refresh_freelancer", role: "freelancer" },
  { sub: "usr_refresh_admin", role: "admin" }
]) {
  test(`POST /api/auth/refresh preserves authenticated ${user.role} identity and renews expiry`, async (t) => {
    const url = await refreshEndpoint(t);
    const originalToken = signAccessToken({ ...user, iat: Math.floor(Date.now() / 1000) - 300 });
    const originalClaims = verifyAccessToken(originalToken);
    const beforeRefresh = Math.floor(Date.now() / 1000);

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${originalToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ sub: "usr_body_override", role: "client" })
    });
    const payload = await response.json();
    const afterRefresh = Math.floor(Date.now() / 1000);

    assert.equal(response.status, 200);
    assert.equal(payload.success, true);
    assert.equal(typeof payload.data.token, "string");
    assert.deepEqual(Object.keys(payload), ["success", "data"]);
    assert.deepEqual(Object.keys(payload.data), ["token"]);

    const claims = verifyAccessToken(payload.data.token);
    assert.equal(claims.sub, user.sub);
    assert.equal(claims.role, user.role);
    assert.ok(claims.iat >= beforeRefresh && claims.iat <= afterRefresh);
    assert.equal(claims.exp - claims.iat, 15 * 60);
    assert.ok(claims.exp > originalClaims.exp);
  });
}
