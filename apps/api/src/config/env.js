export function normalizeCorsOrigin(value) {
  // Accept only an HTTP(S) authority, without URL paths or credentials.
  if (typeof value !== "string" || !/^https?:\/\/[^\s/?#\\@]+$/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname.includes("*") ? null : url.origin;
  } catch {
    return null;
  }
}

const corsAllowedOrigins = [...new Set(
  (process.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map((entry) => entry.trim())
    .filter(Boolean).map((entry) => {
      const origin = normalizeCorsOrigin(entry);
      if (!origin) throw new Error("CORS_ALLOWED_ORIGINS must contain only exact HTTP(S) origins");
      return origin;
    })
)];

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  corsAllowedOrigins,
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? "development-secret",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
  databaseUrl: process.env.DATABASE_URL ?? ""
};
