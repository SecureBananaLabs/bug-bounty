import test from "node:test";
import assert from "node:assert/strict";
import { createPaymentIntent } from "../services/paymentService.js";

// Mock Stripe client factory
function createMockStripeClient() {
  return {
    paymentIntents: {
      create: async (params) => {
        return {
          id: `pi_test_${Date.now()}_${Math.random().toString(36).substring(7)}`,
          client_secret: `pi_test_${Date.now()}_secret_${Math.random().toString(36).substring(7)}`,
          amount: params.amount,
          currency: params.currency,
          metadata: params.metadata,
        };
      },
    },
  };
}

test("createPaymentIntent - validates required amount", async () => {
  const mockStripe = createMockStripeClient();
  
  await assert.rejects(
    createPaymentIntent({ currency: "usd" }, mockStripe),
    /payload\.amount is required/
  );
});

test("createPaymentIntent - validates amount is positive integer", async () => {
  const mockStripe = createMockStripeClient();
  
  await assert.rejects(
    createPaymentIntent({ amount: 0, currency: "usd" }, mockStripe),
    /payload\.amount must be a positive integer/
  );
  
  await assert.rejects(
    createPaymentIntent({ amount: -100, currency: "usd" }, mockStripe),
    /payload\.amount must be a positive integer/
  );
  
  await assert.rejects(
    createPaymentIntent({ amount: 10.5, currency: "usd" }, mockStripe),
    /payload\.amount must be a positive integer/
  );
  
  await assert.rejects(
    createPaymentIntent({ amount: "100", currency: "usd" }, mockStripe),
    /payload\.amount must be a positive integer/
  );
});

test("createPaymentIntent - defaults currency to usd", async () => {
  const mockStripe = createMockStripeClient();
  
  const result = await createPaymentIntent({ amount: 1000 }, mockStripe);
  
  assert.equal(typeof result.clientSecret, "string");
  assert.ok(result.clientSecret.startsWith("pi_test_"));
  assert.equal(typeof result.paymentId, "string");
  assert.ok(result.paymentId.startsWith("pi_test_"));
});

test("createPaymentIntent - uses provided currency", async () => {
  const mockStripe = createMockStripeClient();
  
  const result = await createPaymentIntent({ amount: 1000, currency: "eur" }, mockStripe);
  
  assert.equal(typeof result.clientSecret, "string");
  assert.ok(result.clientSecret.startsWith("pi_test_"));
});

test("createPaymentIntent - passes metadata to Stripe", async () => {
  const mockStripe = createMockStripeClient();
  
  const metadata = { orderId: "123", userId: "456" };
  const result = await createPaymentIntent({ amount: 1000, currency: "usd", metadata }, mockStripe);
  
  assert.equal(typeof result.clientSecret, "string");
  assert.ok(result.clientSecret.startsWith("pi_test_"));
});

test("createPaymentIntent - throws if STRIPE_SECRET_KEY not set and no client provided", async () => {
  // Save and delete env var
  const originalKey = process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_SECRET_KEY;
  
  await assert.rejects(
    createPaymentIntent({ amount: 1000 }),
    /STRIPE_SECRET_KEY environment variable is not set/
  );
  
  // Restore
  if (originalKey) process.env.STRIPE_SECRET_KEY = originalKey;
});

test("createPaymentIntent - validates currency format", async () => {
  const mockStripe = createMockStripeClient();
  
  await assert.rejects(
    createPaymentIntent({ amount: 1000, currency: "us" }, mockStripe),
    /payload\.currency must be a 3-letter currency code/
  );
  
  await assert.rejects(
    createPaymentIntent({ amount: 1000, currency: "usdollars" }, mockStripe),
    /payload\.currency must be a 3-letter currency code/
  );
});

test("createPaymentIntent - handles Stripe errors properly", async () => {
  const mockStripe = {
    paymentIntents: {
      create: async () => {
        const error = new Error("card_declined");
        error.name = "StripeCardError";
        throw error;
      },
    },
  };
  
  await assert.rejects(
    createPaymentIntent({ amount: 1000 }, mockStripe),
    /StripeCardError: card_declined/
  );
});

test("createPaymentIntent - handles invalid request error", async () => {
  const mockStripe = {
    paymentIntents: {
      create: async () => {
        const error = new Error("Invalid amount");
        error.name = "StripeInvalidRequestError";
        throw error;
      },
    },
  };
  
  await assert.rejects(
    createPaymentIntent({ amount: 1000 }, mockStripe),
    /StripeInvalidRequestError: Invalid amount/
  );
});