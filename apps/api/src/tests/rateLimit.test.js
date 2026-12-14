import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";

const validJob = {
  title: "Backend engineer",
  description: "Build REST APIs for the hiring platform",
  budgetMin: 100,
  budgetMax: 500,
  categoryId: "engineering"
};

function postJson(url, body) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body
  });
}

test("malformed JSON consumes rate-limit quota and parse errors return 400", async () => {
  const app = createApp();
  const server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  // A valid request within quota still reaches the controller unchanged.
  const valid = await postJson(`${base}/api/jobs`, JSON.stringify(validJob));
  assert.equal(valid.status, 201);
  assert.equal((await valid.json()).success, true);

  // Malformed JSON is rejected with a 400 parse-error response.
  const malformed = await postJson(`${base}/api/jobs`, "{bad json");
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), {
    success: false,
    message: "Malformed JSON body"
  });

  // A subsequent valid request is unaffected by the preceding parse error.
  const afterParseError = await fetch(`${base}/api/jobs`);
  assert.equal(afterParseError.status, 200);
  assert.equal((await afterParseError.json()).success, true);

  // Repeated malformed JSON requests count toward the quota and eventually
  // hit the rate limiter instead of bypassing it via the body-parser error.
  let gotLimited = false;
  for (let sent = 0; sent < 210; sent += 1) {
    const response = await postJson(`${base}/api/jobs`, "{bad json");
    if (response.status === 429) {
      gotLimited = true;
      break;
    }
    assert.equal(response.status, 400);
    await response.json();
  }
  assert.ok(gotLimited, "expected 429 once the quota is exhausted");

  // The quota was consumed by malformed JSON: a valid request is now limited.
  const limitedValid = await postJson(`${base}/api/jobs`, JSON.stringify(validJob));
  assert.equal(limitedValid.status, 429);

  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});
