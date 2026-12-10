import rateLimit from "express-rate-limit";
import { verifyAccessToken } from "../utils/jwt.js";

function isBenchmarkRequest(req) {
  if (process.env.BENCHMARK_MODE !== "true") return false;

  const authorization = req.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) return false;

  try {
    return verifyAccessToken(authorization.slice(7)).benchmark === true;
  } catch {
    return false;
  }
}

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: isBenchmarkRequest
});
