import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { signAccessToken } from "../utils/jwt.js";

async function uploadUrl(t) {
  const server = createApp().listen(0);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}/api/uploads`;
}

function fileBody() {
  const body = new FormData();
  body.append("file", new Blob(["upload regression test"]), "example.txt");
  return body;
}

const rejectedCredentials = [
  { name: "missing authorization", message: "Unauthorized" },
  { name: "non-Bearer authorization", authorization: "Basic credentials", message: "Unauthorized" },
  { name: "malformed token", authorization: "Bearer invalid-token", message: "Invalid token" },
  {
    name: "incorrectly signed token",
    authorization: `Bearer ${jwt.sign({ sub: "upload-test-user" }, `${env.jwtSecret}-wrong`)}`,
    message: "Invalid token"
  },
  {
    name: "expired token",
    authorization: `Bearer ${jwt.sign({ sub: "upload-test-user", exp: 1 }, env.jwtSecret)}`,
    message: "Invalid token"
  }
];

for (const { name, authorization, message } of rejectedCredentials) {
  test(`POST /api/uploads rejects ${name}`, async (t) => {
    const url = await uploadUrl(t);
    const response = await fetch(url, {
      method: "POST",
      headers: authorization ? { Authorization: authorization } : {},
      body: fileBody()
    });

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { success: false, message });
  });
}

for (const { name, authorization, message } of [rejectedCredentials[0], rejectedCredentials[2]]) {
  test(`POST /api/uploads checks ${name} before parsing malformed multipart data`, async (t) => {
    const url = await uploadUrl(t);
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "multipart/form-data",
        ...(authorization ? { Authorization: authorization } : {})
      },
      body: "malformed multipart body without a boundary"
    });

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { success: false, message });
  });
}

test("POST /api/uploads accepts a file with a valid access token", async (t) => {
  const url = await uploadUrl(t);
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${signAccessToken({ sub: "upload-test-user" })}` },
    body: fileBody()
  });

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { filename: "example.txt", status: "uploaded" }
  });
});

test("POST /api/uploads preserves the no-file response with a valid access token", async (t) => {
  const url = await uploadUrl(t);
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${signAccessToken({ sub: "upload-test-user" })}` }
  });

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    success: true,
    data: { filename: null, status: "no-file" }
  });
});
