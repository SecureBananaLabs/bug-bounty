import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";

test("malformed JSON returns 400 and still consumes rate-limit quota", async (t) => {
  const app = createApp();
  const server = app.listen(0);
  t.after(() => server.close());

  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/api/jobs`;
  const sendMalformed = () =>
    fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad json"
    });

  // Malformed JSON must be a client error, not a 500.
  const first = await sendMalformed();
  assert.equal(first.status, 400);

  // Flood with malformed JSON: the limiter (limit 200) must eventually answer
  // 429 even though every request fails body parsing.
  let saw429 = false;
  for (let i = 0; i < 205; i++) {
    const res = await sendMalformed();
    if (res.status === 429) {
      saw429 = true;
      break;
    }
  }
  assert.equal(saw429, true, "expected a 429 after exhausting the quota");
});
