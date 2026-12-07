import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { signAccessToken } from "../utils/jwt.js";

test("proposal creation requires a valid access token", async (t) => {
  const server = createApp().listen(0);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const url = `http://127.0.0.1:${server.address().port}/api/proposals`;
  const proposal = { jobId: "job_auth_test", coverLetter: "Test proposal", amount: 100 };
  const listProposals = async () => {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.ok(Array.isArray(payload.data));
    return payload;
  };

  const rejectedCredentials = [
    { name: "missing credentials", authorization: undefined, message: "Unauthorized" },
    { name: "non-Bearer credentials", authorization: "Basic dXNlcjpwYXNz", message: "Unauthorized" },
    // HTTP trims the trailing space from an empty Bearer header.
    { name: "empty Bearer token", authorization: "Bearer ", message: "Unauthorized" },
    { name: "malformed token", authorization: "Bearer invalid.jwt.token", message: "Invalid token" },
    {
      name: "expired token",
      authorization: `Bearer ${jwt.sign({ sub: "usr_auth_test", exp: 1 }, env.jwtSecret)}`,
      message: "Invalid token"
    },
    {
      name: "token signed with a different secret",
      authorization: `Bearer ${jwt.sign({ sub: "usr_auth_test" }, `${env.jwtSecret}-different`)}`,
      message: "Invalid token"
    }
  ];

  for (const { name, authorization, message } of rejectedCredentials) {
    await t.test(`rejects ${name} without storing a proposal`, async () => {
      const before = await listProposals();
      const headers = { "Content-Type": "application/json" };
      if (authorization !== undefined) headers.Authorization = authorization;

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(proposal)
      });
      const payload = await response.json();
      const after = await listProposals();

      assert.equal(response.status, 401);
      assert.deepEqual(payload, { success: false, message });
      assert.deepEqual(after, before);
    });
  }

  await t.test("accepts a valid token and publicly lists the created proposal", async () => {
    const before = await listProposals();
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${signAccessToken({ sub: "usr_auth_test", role: "freelancer" })}`
      },
      body: JSON.stringify(proposal)
    });
    const payload = await response.json();

    assert.equal(response.status, 201);
    assert.equal(typeof payload.data.id, "string");
    assert.ok(payload.data.id.startsWith("prp_"));
    assert.deepEqual(payload, {
      success: true,
      data: { id: payload.data.id, ...proposal }
    });
    assert.deepEqual(await listProposals(), {
      success: true,
      data: [...before.data, payload.data]
    });
  });
});
