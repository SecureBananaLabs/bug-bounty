import { z } from "zod";

export const createPaymentIntentSchema = z.object({
  amount: z
    .number({ required_error: "amount is required" })
    .int("amount must be an integer in the smallest currency unit (e.g. cents)")
    .positive("amount must be a positive integer"),
  currency: z.string().min(3).max(3).default("usd"),
  metadata: z.record(z.string()).optional()
});