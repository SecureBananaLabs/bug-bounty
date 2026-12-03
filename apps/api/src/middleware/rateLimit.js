import rateLimit from "express-rate-limit";

/**
 * Global API rate limit.
 *
 * `limit` is the number of requests a single client may make per `windowMs`.
 * It applies to every route (the limiter is mounted in app.js before the routers),
 * so a load test or a benchmark run hits it long before the handlers do: with the
 * default 200 requests per 15 minutes, a 5-second run at 20 connections exhausts
 * the whole window and every subsequent response is 429, which makes throughput
 * and error-rate numbers meaningless.
 *
 * Both values are configurable so a performance run can measure the handlers, and
 * so a deployment can tune the gate without editing code:
 *
 *   RATE_LIMIT_MAX=0         disables the limiter entirely (benchmark profile)
 *   RATE_LIMIT_WINDOW_MS=60000
 */
const max = Number(process.env.RATE_LIMIT_MAX ?? 200);
const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 15 * 60 * 1000);

export const apiLimiter = max > 0
  ? rateLimit({
      windowMs,
      limit: max,
      standardHeaders: "draft-7",
      legacyHeaders: false,
    })
  : (req, res, next) => next();

export const rateLimitConfig = { windowMs, limit: max, enabled: max > 0 };