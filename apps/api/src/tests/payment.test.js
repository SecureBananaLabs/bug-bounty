import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";
import { signAccessToken } from "../utils/jwt.js";

async function postPayment(t, authorization, payment = { amount: 2500, currency: "eur" }) {
  const server = createApp().listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const headers = { "Content-Type": "application/json" };
  if (authorization !== undefined) headers.Authorization = authorization;

  return fetch(`http://127.0.0.1:${server.address().port}/api/payments`, {
    method: "POST",
    headers,
    body: JSON.stringify(payment)
  });
}

const invalidSignatureToken = signAccessToken({ sub: "payment-test-user" })
  .split(".")
  .slice(0, 2)
  .concat(Buffer.alloc(32).toString("base64url"))
  .join(".");

for (const { name, authorization, message } of [
  { name: "missing authorization", message: "Unauthorized" },
  { name: "unsupported authorization scheme", authorization: "Basic credentials", message: "Unauthorized" },
  { name: "empty bearer token", authorization: "Bearer ", message: "Unauthorized" },
  { name: "malformed token", authorization: "Bearer invalid-token", message: "Invalid token" },
  {
    name: "expired token",
    authorization: `Bearer ${signAccessToken({ sub: "payment-test-user", iat: 1 })}`,
    message: "Invalid token"
  },
  { name: "invalid signature", authorization: `Bearer ${invalidSignatureToken}`, message: "Invalid token" }
]) {
  test(`POST /api/payments rejects ${name}`, async (t) => {
    const response = await postPayment(t, authorization);

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { success: false, message });
  });
}

for (const currency of ["eur", undefined]) {
  test(`POST /api/payments accepts authenticated requests with ${currency ?? "default"} currency`, async (t) => {
    const token = signAccessToken({ sub: "payment-test-user" });
    const response = await postPayment(t, `Bearer ${token}`, { amount: 2500, currency });
    const payload = await response.json();

    assert.equal(response.status, 201);
    assert.match(payload.data.paymentId, /^pay_\d+$/);
    assert.deepEqual(payload, {
      success: true,
      data: {
        paymentId: payload.data.paymentId,
        amount: 2500,
        currency: currency ?? "usd",
        provider: "stripe"
      }
    });
  });
}
