import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";

const profile = { email: "user@example.com", fullName: "Example User" };
const invalidProfiles = [
  ["missing email", { fullName: profile.fullName }],
  ["missing full name", { email: profile.email }],
  ["malformed email", { ...profile, email: "invalid" }],
  ["non-string email", { ...profile, email: 123 }],
  ["empty full name", { ...profile, fullName: "" }],
  ["blank full name", { ...profile, fullName: " \t\n " }],
  ["non-string full name", { ...profile, fullName: {} }],
  ["non-string bio", { ...profile, bio: [] }],
  ["null bio", { ...profile, bio: null }],
  ["invalid role", { ...profile, role: "owner" }],
  ["privileged role", { ...profile, role: "admin" }],
  ["uppercase role", { ...profile, role: "CLIENT" }],
  ["non-string role", { ...profile, role: 1 }],
  ["null role", { ...profile, role: null }],
  ["empty object", {}],
  ["array", []],
  ["absent body", undefined]
];

async function startServer(t) {
  const server = createApp().listen(0);
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  return `http://127.0.0.1:${server.address().port}/api/users`;
}

async function postUser(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return { status: response.status, payload: await response.json() };
}

async function getUsers(url) {
  const response = await fetch(url);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.success, true);
  return payload.data;
}

test("POST /api/users rejects invalid input without changing stored users", async (t) => {
  const url = await startServer(t);
  for (const [name, body] of invalidProfiles) {
    await t.test(name, async () => {
      const before = await getUsers(url);
      const { status, payload } = await postUser(url, body);
      const after = await getUsers(url);
      assert.deepEqual(after, before, "invalid input must not be persisted");
      assert.equal(status, 400);
      assert.deepEqual(payload, { success: false, message: "Invalid user data" });
    });
  }
});

test("POST /api/users rejects unauthenticated admin creation without changing stored users", async (t) => {
  const url = await startServer(t);
  const before = await getUsers(url);
  const response = await postUser(url, { ...profile, role: "admin" });
  const after = await getUsers(url);

  assert.deepEqual({ ...response, users: after }, {
    status: 400,
    payload: { success: false, message: "Invalid user data" },
    users: before
  });
});

test("POST /api/users normalizes a minimal profile and defaults the role", async (t) => {
  const url = await startServer(t);
  const before = await getUsers(url);
  const { status, payload } = await postUser(url, {
    ...profile,
    fullName: "  Example User  "
  });
  assert.equal(status, 201);
  assert.equal(payload.success, true);
  assert.match(payload.data.id, /^usr_\d+$/);
  assert.deepEqual(payload.data, { id: payload.data.id, ...profile, role: "client" });
  assert.deepEqual(await getUsers(url), [...before, payload.data]);
});

test("POST /api/users preserves valid optional fields and supported roles", async (t) => {
  const url = await startServer(t);
  for (const role of ["client", "freelancer"]) {
    await t.test(role, async () => {
      const before = await getUsers(url);
      const body = { ...profile, bio: "A short biography", role };
      const { status, payload } = await postUser(url, body);
      assert.equal(status, 201);
      assert.deepEqual(payload.data, { id: payload.data.id, ...body });
      assert.deepEqual(await getUsers(url), [...before, payload.data]);
    });
  }
});

test("POST /api/users strips arbitrary and server-owned fields before persistence", async (t) => {
  const url = await startServer(t);
  const before = await getUsers(url);
  const { status, payload } = await postUser(url, {
    ...profile,
    id: "attacker-controlled-id",
    password: "plaintext-secret",
    passwordHash: "forged-hash",
    isVerified: true,
    createdAt: "2000-01-01",
    updatedAt: "2000-01-01",
    extra: { arbitrary: "data" }
  });
  assert.equal(status, 201);
  assert.equal(payload.success, true);
  assert.match(payload.data.id, /^usr_\d+$/);
  assert.deepEqual(payload.data, { id: payload.data.id, ...profile, role: "client" });
  assert.deepEqual(await getUsers(url), [...before, payload.data]);
});

test("createUserSchema rejects invalid profiles and non-object bodies", async () => {
  const { createUserSchema } = await import("../validators/user.js");
  for (const [name, body] of invalidProfiles) {
    assert.equal(createUserSchema.safeParse(body).success, false, name);
  }
  for (const body of [null, "text", 1, true]) {
    assert.equal(createUserSchema.safeParse(body).success, false);
  }
  assert.deepEqual(createUserSchema.parse({ ...profile, bio: "" }), {
    ...profile,
    bio: "",
    role: "client"
  });
});
