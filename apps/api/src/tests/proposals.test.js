import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";

function startServer(app) {
  const server = app.listen(0);

  return new Promise((resolve, reject) => {
    server.once("listening", () => resolve(server));
    server.once("error", reject);
  });
}

function stopServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

const validProposal = {
  jobId: "job_123",
  freelancerId: "usr_456",
  coverLetter: "I can complete this safely.",
  bidAmount: 250,
  estDuration: "2 weeks"
};

test("POST /api/proposals accepts a proposal with estDuration", async () => {
  const app = createApp();
  const server = await startServer(app);
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/proposals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validProposal)
    });
    const payload = await response.json();

    assert.equal(response.status, 201);
    assert.equal(payload.success, true);
    assert.equal(payload.data.jobId, validProposal.jobId);
    assert.equal(payload.data.freelancerId, validProposal.freelancerId);
    assert.equal(payload.data.coverLetter, validProposal.coverLetter);
    assert.equal(payload.data.bidAmount, validProposal.bidAmount);
    assert.equal(payload.data.estDuration, validProposal.estDuration);
  } finally {
    await stopServer(server);
  }
});

test("POST /api/proposals rejects a proposal missing estDuration", async () => {
  const app = createApp();
  const server = await startServer(app);
  const { port } = server.address();

  try {
    const rejected = { ...validProposal, jobId: "job_rejected_missing_duration" };
    const { estDuration, ...missingEstDuration } = rejected;
    const response = await fetch(`http://127.0.0.1:${port}/api/proposals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(missingEstDuration)
    });
    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.equal(payload.success, false);
    assert.equal(typeof payload.message, "string");
    assert.notEqual(payload.message, "Unexpected server error");

    const list = await fetch(`http://127.0.0.1:${port}/api/proposals`);
    const listPayload = await list.json();
    assert.equal(
      listPayload.data.some((proposal) => proposal.jobId === rejected.jobId),
      false
    );
  } finally {
    await stopServer(server);
  }
});

test("POST /api/proposals rejects a proposal with a blank estDuration", async () => {
  const app = createApp();
  const server = await startServer(app);
  const { port } = server.address();

  try {
    for (const estDuration of ["", "   "]) {
      const response = await fetch(`http://127.0.0.1:${port}/api/proposals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...validProposal, estDuration })
      });
      const payload = await response.json();

      assert.equal(response.status, 400);
      assert.equal(payload.success, false);
      assert.equal(typeof payload.message, "string");
      assert.notEqual(payload.message, "Unexpected server error");
    }
  } finally {
    await stopServer(server);
  }
});

test("POST /api/proposals rejects a proposal missing required fields or with a non-positive bidAmount", async () => {
  const app = createApp();
  const server = await startServer(app);
  const { port } = server.address();

  try {
    const invalidPayloads = [
      { ...validProposal, jobId: undefined },
      { ...validProposal, freelancerId: undefined },
      { ...validProposal, coverLetter: "" },
      { ...validProposal, bidAmount: 0 },
      { ...validProposal, bidAmount: -10 }
    ];

    for (const payload of invalidPayloads) {
      const response = await fetch(`http://127.0.0.1:${port}/api/proposals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const body = await response.json();

      assert.equal(response.status, 400);
      assert.equal(body.success, false);
      assert.equal(typeof body.message, "string");
      assert.notEqual(body.message, "Unexpected server error");
    }
  } finally {
    await stopServer(server);
  }
});

test("POST /api/proposals returns the failure envelope for invalid proposals", async () => {
  const app = createApp();
  const server = await startServer(app);
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/proposals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...validProposal, estDuration: undefined })
    });
    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.deepEqual(Object.keys(payload).sort(), ["message", "success"]);
    assert.equal(payload.success, false);
    assert.ok(payload.message.length > 0);
    assert.match(payload.message, /estDuration/);
  } finally {
    await stopServer(server);
  }
});
