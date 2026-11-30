import rateLimit from "express-rate-limit";

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  // Health probes must never consume the API budget. A readiness check every
  // 5 s is 180 requests per 15-minute window - 90% of the limit - and once it
  // exhausts the bucket the probe itself gets a 429, so orchestrators treat a
  // perfectly healthy instance as dead and restart it.
  skip: (req) => req.path === "/health"
});
