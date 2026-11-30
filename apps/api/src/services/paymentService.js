import Stripe from "stripe";

/**
 * Creates a Stripe PaymentIntent and returns the client secret.
 * 
 * @param {Object} payload - Payment payload
 * @param {number} payload.amount - Amount in smallest currency unit (e.g., cents)
 * @param {string} [payload.currency="usd"] - Currency code
 * @param {Object} [payload.metadata] - Optional metadata
 * @param {Object} [stripeClient] - Optional Stripe client for testing (dependency injection)
 * @returns {Promise<Object>} - { clientSecret, paymentId }
 * @throws {Error} - If validation fails or Stripe API returns an error
 */
export async function createPaymentIntent(payload, stripeClient = null) {
  // Validate amount
  if (payload.amount === undefined || payload.amount === null) {
    throw new Error("payload.amount is required");
  }
  if (!Number.isInteger(payload.amount) || payload.amount <= 0) {
    throw new Error("payload.amount must be a positive integer (smallest currency unit, e.g., cents)");
  }

  // Default currency
  const currency = payload.currency ?? "usd";

  // Validate currency (basic check - Stripe will validate more strictly)
  if (typeof currency !== "string" || currency.length !== 3) {
    throw new Error("payload.currency must be a 3-letter currency code");
  }

  // Use provided Stripe client or create one from environment
  let stripe = stripeClient;
  if (!stripe) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error("STRIPE_SECRET_KEY environment variable is not set");
    }
    stripe = new Stripe(secretKey, {
      apiVersion: "2024-06-20",
    });
  }

  try {
    // Create PaymentIntent with Stripe
    const paymentIntent = await stripe.paymentIntents.create({
      amount: payload.amount,
      currency: currency.toLowerCase(),
      metadata: payload.metadata ?? {},
      automatic_payment_methods: {
        enabled: true,
      },
    });

    return {
      clientSecret: paymentIntent.client_secret,
      paymentId: paymentIntent.id,
    };
  } catch (error) {
    // Re-throw Stripe errors with original message preserved
    if (error.name && error.name.startsWith("Stripe")) {
      throw new Error(`${error.name}: ${error.message}`);
    }
    // Re-throw other errors
    throw error;
  }
}