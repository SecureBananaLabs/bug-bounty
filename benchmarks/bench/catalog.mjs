/**
 * The endpoint catalogue the suite measures: every route mounted under /api in
 * apps/api/src/app.js, plus /health. `auth: true` sends the bearer token minted
 * during setup; `body` is a realistic payload drawn from the route's own Zod
 * schema, so validation never fails and the measurement is of the real handler.
 */
export function buildCatalog({ base, token }) {
  const bearer = token ? { Authorization: `Bearer ${token}` } : {};
  const H = { "Content-Type": "application/json", ...bearer };

  const job = {
    title: "Benchmark job payload",
    description: "Realistic payload used by the benchmark suite; safe to delete.",
    budgetMin: 100,
    budgetMax: 5000,
    categoryId: "cat_benchmark",
    skills: ["qa", "benchmark", "node"],
  };

  const endpoints = [
    { id: "health", method: "GET", path: "/health", group: "platform" },

    { id: "auth.register", method: "POST", path: "/api/auth/register", group: "auth",
      body: { email: "bench-runner@example.com", password: "bench-runner-pass-1", role: "client" } },
    { id: "auth.login", method: "POST", path: "/api/auth/login", group: "auth",
      body: { email: "bench-local@example.com", password: "bench-local-pass-1" } },
    { id: "auth.refresh", method: "POST", path: "/api/auth/refresh", group: "auth",
      body: { token } },
    { id: "auth.oauth.callback", method: "GET", path: "/api/auth/oauth/github/callback?code=bench-code&state=bench-state", group: "auth" },

    { id: "users.list", method: "GET", path: "/api/users", group: "users" },
    { id: "users.create", method: "POST", path: "/api/users", group: "users",
      body: { email: "bench-user@example.com", password: "bench-user-pass-1", role: "freelancer" } },

    { id: "jobs.list", method: "GET", path: "/api/jobs", group: "jobs" },
    { id: "jobs.create", method: "POST", path: "/api/jobs", group: "jobs",
      auth: true, body: job },

    { id: "proposals.list", method: "GET", path: "/api/proposals", group: "proposals" },
    { id: "proposals.create", method: "POST", path: "/api/proposals", group: "proposals",
      auth: true, body: { jobId: "seed-job", coverLetter: "Benchmark payload: realistic proposal text used by the suite.", bid: 750 } },

    { id: "payments.create", method: "POST", path: "/api/payments", group: "payments",
      auth: true, body: { amount: 1200, currency: "USD", jobId: "seed-job", idempotencyKey: "bench-payment" } },

    { id: "reviews.list", method: "GET", path: "/api/reviews", group: "reviews" },
    { id: "reviews.create", method: "POST", path: "/api/reviews", group: "reviews",
      auth: true, body: { jobId: "seed-job", rating: 5, comment: "Benchmark payload: realistic review text used by the suite." } },

    { id: "messages.list", method: "GET", path: "/api/messages", group: "messages" },
    { id: "messages.create", method: "POST", path: "/api/messages", group: "messages",
      auth: true, body: { threadId: "seed-thread", body: "Benchmark payload: realistic message text used by the suite." } },

    { id: "notifications.list", method: "GET", path: "/api/notifications", group: "notifications" },
    { id: "notifications.create", method: "POST", path: "/api/notifications", group: "notifications",
      auth: true, body: { type: "benchmark.event", payload: { source: "benchmark-suite", attempt: 1 } } },

    { id: "search.query", method: "GET", path: "/api/search?q=benchmark", group: "search" },

    { id: "admin.metrics", method: "GET", path: "/api/admin/metrics", group: "admin",
      auth: true },
  ];

  return endpoints.map((e) => {
    const headers = e.method === "GET" && !e.auth ? {} : H;
    const url = base + e.path;
    return {
      ...e,
      url,
      headers: e.method === "GET" ? headers : { "Content-Type": "application/json", ...headers },
      requestBody: e.body ? JSON.stringify(e.body) : undefined,
      // A write endpoint that must not duplicate state on every request keeps the
      // same shape; the suite measures handler cost, not table growth.
    };
  });
}