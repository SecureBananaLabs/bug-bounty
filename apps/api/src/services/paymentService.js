import Stripe from "stripe";
import { env } from "../config/env.js";

let stripeClient = null;

/**
 * Lazily construct a Stripe client from the STRIPE_SECRET_KEY env var.
 * No key is ever hardcoded. Throws a descriptive error if the key is missing
 * so misconfiguration surfaces before any API call is attempted.
 */
export function getStripeClient() {
  if (!env.stripeSecretKey) {
    throw new Error(
      "STRIPE_SECRET_KEY environment variable is required to create payments"
    );
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.stripeSecretKey);
  }
  return stripeClient;
}

/**
 * Validate the incoming payment payload before hitting the Stripe API.
 * - amount is required and must be a positive integer (smallest currency unit)
 * - currency defaults to "usd" and must be a non-empty string
 */
export function validatePaymentPayload(payload = {}) {
  const { amount, currency } = payload;

  if (amount === undefined || amount === null) {
    throw new Error("payload.amount is required");
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error(
      "payload.amount must be a positive integer in the smallest currency unit (e.g. cents)"
    );
  }

  const resolvedCurrency = currency ?? "usd";
  if (typeof resolvedCurrency !== "string" || resolvedCurrency.trim() === "") {
    throw new Error("payload.currency must be a non-empty string");
  }

  return { amount, currency: resolvedCurrency.toLowerCase() };
}

export async function createPaymentIntent(payload, stripeClientOverride) {
  const { amount, currency } = validatePaymentPayload(payload);
  const stripe = stripeClientOverride ?? getStripeClient();

  let paymentIntent;
  try {
    paymentIntent = await stripe.paymentIntents.create({ amount, currency });
  } catch (error) {
    // Preserve the original Stripe error message (StripeCardError,
    // StripeInvalidRequestError, etc.) while surfacing a meaningful error.
    const message = error?.message ?? "Failed to create Stripe PaymentIntent";
    const wrapped = new Error(message);
    wrapped.name = error?.name ?? "StripeError";
    wrapped.type = error?.type;
    wrapped.statusCode = error?.statusCode;
    throw wrapped;
  }

  return {
    paymentId: paymentIntent.id,
    clientSecret: paymentIntent.client_secret,
    amount: paymentIntent.amount,
    currency: paymentIntent.currency,
    provider: "stripe"
  };
}