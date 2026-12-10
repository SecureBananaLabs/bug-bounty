import { randomUUID } from "node:crypto";

const json = (value) => ({
  headers: { "content-type": "application/json" },
  body: JSON.stringify(value)
});

const formBoundary = "----benchmark-boundary";
const uploadBody = [
  `--${formBoundary}`,
  'Content-Disposition: form-data; name="file"; filename="benchmark.txt"',
  "Content-Type: text/plain",
  "",
  "Synthetic benchmark upload payload.\n".repeat(32),
  `--${formBoundary}--`,
  ""
].join("\r\n");

export const endpoints = [
  {
    method: "POST",
    path: "/api/auth/register",
    ...json({ email: "benchmark@example.test", password: "benchmark-password-123", role: "client" }),
    setupRequest(request) {
      request.body = JSON.stringify({ email: `benchmark-${randomUUID()}@example.test`, password: "benchmark-password-123", role: "client" });
      return request;
    }
  },
  { method: "POST", path: "/api/auth/login", ...json({ email: process.env.BENCHMARK_LOGIN_EMAIL ?? "benchmark@example.test", password: process.env.BENCHMARK_LOGIN_PASSWORD ?? "benchmark-password-123" }) },
  { method: "GET", path: "/api/auth/oauth/github/callback" },
  { method: "POST", path: "/api/auth/refresh", ...json({}) },
  { method: "GET", path: "/api/users/" },
  {
    method: "POST",
    path: "/api/users/",
    ...json({ name: "Benchmark Freelancer", email: "freelancer@example.test", role: "freelancer", skills: ["node.js", "testing"] }),
    setupRequest(request) {
      request.body = JSON.stringify({ name: "Benchmark Freelancer", email: `freelancer-${randomUUID()}@example.test`, role: "freelancer", skills: ["node.js", "testing"] });
      return request;
    }
  },
  { method: "GET", path: "/api/jobs/" },
  { method: "POST", path: "/api/jobs/", ...json({ title: "Benchmark software project", description: "A synthetic project description for repeatable API load measurements.", budgetMin: 1000, budgetMax: 5000, categoryId: "engineering", skills: ["node.js", "testing"] }) },
  { method: "GET", path: "/api/proposals/" },
  { method: "POST", path: "/api/proposals/", ...json({ jobId: "job_benchmark", coverLetter: "I can deliver this synthetic benchmark project with the requested scope.", bidAmount: 1500, estimatedDays: 14 }) },
  { method: "POST", path: "/api/payments/", ...json({ amount: 12500, currency: "usd", description: "Synthetic benchmark milestone" }) },
  { method: "GET", path: "/api/reviews/" },
  { method: "POST", path: "/api/reviews/", ...json({ revieweeId: "usr_benchmark", rating: 5, comment: "Synthetic review payload for benchmark measurements." }) },
  { method: "GET", path: "/api/messages/" },
  { method: "POST", path: "/api/messages/", ...json({ conversationId: "conv_benchmark", senderId: "usr_benchmark", content: "Synthetic message payload for benchmark measurements." }) },
  { method: "GET", path: "/api/notifications/" },
  { method: "POST", path: "/api/notifications/", ...json({ userId: "usr_benchmark", type: "proposal_received", message: "Synthetic notification payload." }) },
  { method: "POST", path: "/api/uploads/", headers: { "content-type": `multipart/form-data; boundary=${formBoundary}` }, body: uploadBody },
  { method: "GET", path: "/api/search/?q=benchmark+software+project" },
  { method: "GET", path: "/api/admin/metrics" }
];
