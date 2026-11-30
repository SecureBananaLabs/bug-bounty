import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";

test("POST /api/notifications ignores client-supplied read and id", async () => {
  const app = createApp();
  const server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "custom-id",
        read: true,
        userId: "user-1",
        title: "hello",
      }),
    });

    const payload = await response.json();
    const notification = payload.data ?? payload;

    assert.equal(response.status, 201);
    // Server-controlled fields must not be settable by the caller.
    assert.equal(notification.read, false, "client must not be able to mark a new notification as read");
    assert.notEqual(notification.id, "custom-id", "client must not be able to choose the id");
    assert.match(String(notification.id), /^ntf_/, "id must follow the ntf_<timestamp> convention");
    // The rest of the payload still passes through.
    assert.equal(notification.userId, "user-1");
    assert.equal(notification.title, "hello");
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
