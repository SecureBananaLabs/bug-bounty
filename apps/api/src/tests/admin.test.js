import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";
import { signAccessToken } from "../utils/jwt.js";
import { resetAdminData } from "../services/adminService.js";
import { listNotifications } from "../services/notificationService.js";

const adminToken = signAccessToken({ sub: "adm_1", role: "admin" });
const clientToken = signAccessToken({ sub: "usr_3", role: "client" });

let server;
let baseUrl;

before(async () => {
  server = createApp().listen(0);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

beforeEach(() => {
  resetAdminData();
});

async function request(path, { method = "GET", token = adminToken, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, payload: await response.json() };
}

test("admin routes reject missing tokens with 401", async () => {
  const { status } = await request("/api/admin/metrics", { token: null });
  assert.equal(status, 401);
});

test("admin routes reject non-admin users with 403", async () => {
  for (const path of ["/api/admin/metrics", "/api/admin/users", "/api/admin/audit-log"]) {
    const { status, payload } = await request(path, { token: clientToken });
    assert.equal(status, 403);
    assert.equal(payload.success, false);
  }
});

test("GET /api/admin/metrics returns summary cards and trust distribution", async () => {
  const { status, payload } = await request("/api/admin/metrics");
  assert.equal(status, 200);
  assert.equal(payload.data.totalUsers, 8);
  assert.equal(payload.data.openDisputes, 2);
  assert.equal(payload.data.flaggedListings, 3);
  assert.equal(
    payload.data.trustDistribution.reduce((sum, bucket) => sum + bucket.count, 0),
    payload.data.totalUsers
  );
});

test("GET /api/admin/users paginates and filters server-side", async () => {
  const page = await request("/api/admin/users?pageSize=3&page=2");
  assert.equal(page.payload.data.items.length, 3);
  assert.equal(page.payload.data.page, 2);
  assert.equal(page.payload.data.total, 8);
  assert.equal(page.payload.data.totalPages, 3);

  const filtered = await request("/api/admin/users?role=client&status=active&search=acme");
  assert.deepEqual(
    filtered.payload.data.items.map((user) => user.id),
    ["usr_3"]
  );

  const invalid = await request("/api/admin/users?role=superuser");
  assert.equal(invalid.status, 400);
});

test("GET /api/admin/users/:id includes active jobs and dispute history", async () => {
  const { status, payload } = await request("/api/admin/users/usr_6");
  assert.equal(status, 200);
  assert.deepEqual(payload.data.activeJobs.map((job) => job.id), ["job_102"]);
  assert.equal(payload.data.disputes.length, 2);

  const missing = await request("/api/admin/users/usr_missing");
  assert.equal(missing.status, 404);
});

test("user status changes are validated and audited", async () => {
  const suspended = await request("/api/admin/users/usr_1/status", {
    method: "PATCH",
    body: { action: "suspend", reason: "Spam" }
  });
  assert.equal(suspended.status, 200);
  assert.equal(suspended.payload.data.status, "suspended");

  const reinstated = await request("/api/admin/users/usr_1/status", {
    method: "PATCH",
    body: { action: "reinstate" }
  });
  assert.equal(reinstated.payload.data.status, "active");

  const banned = await request("/api/admin/users/usr_7/status", {
    method: "PATCH",
    body: { action: "reinstate" }
  });
  assert.equal(banned.status, 409);

  const audit = await request("/api/admin/audit-log?action=user");
  assert.deepEqual(
    audit.payload.data.items.map((entry) => entry.action),
    ["user.reinstate", "user.suspend"]
  );
  assert.equal(audit.payload.data.items[0].adminId, "adm_1");
});

test("rejecting a flagged listing requires a reason and notifies the poster", async () => {
  const missingReason = await request("/api/admin/moderation/flg_1/decision", {
    method: "POST",
    body: { decision: "reject" }
  });
  assert.equal(missingReason.status, 400);

  const rejected = await request("/api/admin/moderation/flg_1/decision", {
    method: "POST",
    body: { decision: "reject", reason: "Scam listing" }
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.payload.data.status, "rejected");

  const notifications = await listNotifications();
  assert.ok(
    notifications.some(
      (notification) =>
        notification.userId === "usr_4" &&
        notification.type === "listing_rejected" &&
        notification.message.includes("Scam listing")
    )
  );

  const queue = await request("/api/admin/moderation");
  assert.ok(!queue.payload.data.items.some((flag) => flag.id === "flg_1"));
});

test("dispute rulings resolve, refund, and notify both parties", async () => {
  const detail = await request("/api/admin/disputes/dsp_1");
  assert.equal(detail.payload.data.thread.length, 2);
  assert.equal(detail.payload.data.transaction.id, "pay_201");

  const ruled = await request("/api/admin/disputes/dsp_1/ruling", {
    method: "POST",
    body: { ruling: "refund", note: "Scope mismatch" }
  });
  assert.equal(ruled.status, 200);
  assert.equal(ruled.payload.data.status, "resolved");
  assert.equal(ruled.payload.data.transaction.status, "refunded");

  const notified = (await listNotifications()).filter(
    (notification) => notification.type === "dispute_ruling" && notification.message.includes("dsp_1")
  );
  assert.deepEqual(notified.map((notification) => notification.userId).sort(), ["usr_2", "usr_6"]);

  const again = await request("/api/admin/disputes/dsp_1/ruling", {
    method: "POST",
    body: { ruling: "favor_client" }
  });
  assert.equal(again.status, 409);

  const openOnly = await request("/api/admin/disputes?status=open");
  assert.equal(openOnly.payload.data.total, 0);
});

test("escalating a dispute moves it under review", async () => {
  const { payload } = await request("/api/admin/disputes/dsp_1/ruling", {
    method: "POST",
    body: { ruling: "escalate" }
  });
  assert.equal(payload.data.status, "under_review");
  assert.equal(payload.data.escalated, true);
});

test("platform control toggles are enforced and audited", async () => {
  const toggled = await request("/api/admin/controls/registrations", {
    method: "PATCH",
    body: { enabled: false }
  });
  assert.equal(toggled.status, 200);
  assert.equal(toggled.payload.data.registrations, false);

  const register = await request("/api/auth/register", {
    method: "POST",
    token: null,
    body: { email: "new@example.com", password: "password123" }
  });
  assert.equal(register.status, 403);

  await request("/api/admin/controls/jobPostings", { method: "PATCH", body: { enabled: false } });
  const job = await request("/api/jobs", { method: "POST", token: null, body: {} });
  assert.equal(job.status, 403);

  const unknown = await request("/api/admin/controls/payments", { method: "PATCH", body: { enabled: false } });
  assert.equal(unknown.status, 400);

  const audit = await request("/api/admin/audit-log?action=control.toggle&adminId=adm_1");
  assert.equal(audit.payload.data.total, 2);
  assert.ok(audit.payload.data.items.every((entry) => entry.createdAt));
});
