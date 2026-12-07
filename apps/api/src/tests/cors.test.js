import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";
import { env } from "../config/env.js";

let configImport = 0;

async function loadConfig(value, nodeEnv = "production") {
  const previousOrigins = process.env.CORS_ALLOWED_ORIGINS;
  const previousNodeEnv = process.env.NODE_ENV;
  try {
    if (value === undefined) delete process.env.CORS_ALLOWED_ORIGINS;
    else process.env.CORS_ALLOWED_ORIGINS = value;
    process.env.NODE_ENV = nodeEnv;
    return (await import(`../config/env.js?cors-test=${configImport++}`)).env;
  } finally {
    if (previousOrigins === undefined) delete process.env.CORS_ALLOWED_ORIGINS;
    else process.env.CORS_ALLOWED_ORIGINS = previousOrigins;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
}

async function startApi(t, config) {
  const previous = { ...env };
  Object.assign(env, config);
  t.after(() => Object.assign(env, previous));
  const server = createApp().listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

function assertNoGrants(response) {
  for (const header of ["Access-Control-Allow-Origin", "Access-Control-Allow-Credentials",
    "Access-Control-Allow-Methods", "Access-Control-Allow-Headers"]) {
    assert.equal(response.headers.get(header), null, header);
  }
}

test("CORS allows only configured origins and preserves preflight defaults", async (t) => {
  const base = await startApi(t, await loadConfig("https://app.example.com, http://localhost:3000"));
  for (const origin of ["https://app.example.com", "http://localhost:3000"]) {
    const response = await fetch(`${base}/health`, { headers: { Origin: origin } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    assert.match(response.headers.get("Vary"), /\bOrigin\b/i);
    assert.equal(response.headers.get("Access-Control-Allow-Credentials"), null);
    assert.deepEqual(await response.json(), { ok: true, service: "api" });
  }
  const response = await fetch(`${base}/api/jobs`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://app.example.com",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Authorization, Content-Type"
    }
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://app.example.com");
  assert.match(response.headers.get("Access-Control-Allow-Methods"), /\bPOST\b/);
  assert.equal(response.headers.get("Access-Control-Allow-Headers"), "Authorization, Content-Type");
  assert.match(response.headers.get("Vary"), /\bOrigin\b/i);
  assert.equal(response.headers.get("Access-Control-Allow-Credentials"), null);
});

test("CORS rejects unknown and malformed origins before routes and preflights", async (t) => {
  const base = await startApi(t, await loadConfig("https://app.example.com"));
  for (const origin of [
    "https://evil.example", "https://app.example.com.evil.example",
    "https://sub.app.example.com", "http://app.example.com", "https://app.example.com:444",
    "null", "not-an-origin", "https://app.example.com/path", "https://user@app.example.com",
    "https://app.example.com?query", "https://app.example.com#fragment"
  ]) {
    for (const method of ["GET", "OPTIONS"]) {
      const response = await fetch(`${base}/health`, {
        method,
        headers: { Origin: origin, "Access-Control-Request-Method": "POST" }
      });
      assert.equal(response.status, 403, `${method} ${origin}`);
      assertNoGrants(response);
      assert.deepEqual(await response.json(), { error: "Origin not allowed" });
    }
  }
});

test("empty CORS configuration denies browser origins in every environment", async (t) => {
  for (const nodeEnv of ["production", "development"]) {
    for (const value of [undefined, "", "   "]) {
      await t.test(`${nodeEnv}: ${JSON.stringify(value)}`, async (t) => {
        const base = await startApi(t, await loadConfig(value, nodeEnv));
        for (const method of ["GET", "OPTIONS"]) {
          const response = await fetch(`${base}/health`, {
            method, headers: { Origin: "http://localhost:3000" }
          });
          assert.equal(response.status, 403);
          assertNoGrants(response);
        }
        const response = await fetch(`${base}/health`);
        assert.equal(response.status, 200);
        assertNoGrants(response);
        assert.deepEqual(await response.json(), { ok: true, service: "api" });
      });
    }
  }
});

test("CORS configuration trims, deduplicates, and canonicalizes exact origins", async (t) => {
  const config = await loadConfig(" , HTTPS://APP.EXAMPLE.COM:443, https://app.example.com,, http://localhost:80, ");
  assert.deepEqual(config.corsAllowedOrigins, ["https://app.example.com", "http://localhost"]);
  const base = await startApi(t, config);
  const origin = "https://APP.example.com:443";
  const response = await fetch(`${base}/health`, { headers: { Origin: origin } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
});

test("CORS configuration fails fast for invalid allowlist entries", async () => {
  for (const origin of [
    "*", "https://*.example.com", "https://%2A.example.com", "null", "not-an-origin",
    "ftp://app.example.com", "https://user:pass@app.example.com",
    "https://app.example.com/", "https://app.example.com/path", "https://app.example.com?query",
    "https://app.example.com#fragment", "https://app.example.com\\evil", "https://app.example.com:99999"
  ]) {
    await assert.rejects(loadConfig(`https://valid.example,${origin}`), /CORS_ALLOWED_ORIGINS/);
  }
});
