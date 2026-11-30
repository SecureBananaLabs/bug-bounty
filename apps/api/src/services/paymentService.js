import Stripe from "stripe";

// Lazily initialise the Stripe client so importing this module never throws
// when STRIPE_SECRET_KEY is absent (e.g. in unit tests). No hardcoded keys.
let stripeClient = null;

function getStripe() {
  // Read the secret key at call time (not module load) so tests and runtime
  // behave predictably. No hardcoded keys.
  const secretKey = process.env.STRIPE_SECRET_KEY ?? "";
  if (!secretKey) {
    throw new Error(
      "STRIPE_SECRET_KEY environment variable is required to create payment intents"
    );
  }
  if (!stripeClient) {
    stripeClient = new Stripe(secretKey);
  }
  return stripeClient;
}

/**
 * Create a real Stripe PaymentIntent.
 *
 * @param {{ amount: number, currency?: string, metadata?: Record<string,string> }} payload
 * @param {{ paymentIntents: { create: Function } }} [stripeOverride] injectable client (tests)
 * @returns {Promise<{ paymentId: string, clientSecret: string, amount: number, currency: string, provider: "stripe" }>}
 */
export async function createPaymentIntent(payload, stripeOverride) {
  const stripe = stripeOverride ?? getStripe();

  let paymentIntent;
  try {
    paymentIntent = await stripe.paymentIntents.create({
      amount: payload.amount,
      currency: payload.currency ?? "usd",
      ...(payload.metadata ? { metadata: payload.metadata } : {})
    });
  } catch (error) {
    // Preserve the original Stripe error message (StripeCardError,
    // StripeInvalidRequestError, etc.) while surfacing a meaningful error.
    const message =
      error && error.message
        ? error.message
        : "Failed to create Stripe payment intent";
    const wrapped = new Error(message);
    wrapped.cause = error;
    if (error && error.type) wrapped.type = error.type;
    if (error && error.statusCode) wrapped.statusCode = error.statusCode;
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