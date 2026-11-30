import test from "node:test";
import assert from "node:assert/strict";
import { createPaymentIntent } from "../../paymentService.js";

// This integration test runs against the real Stripe API in test mode
// Guarded by STRIPE_INTEGRATION_TEST environment variable
// Requires a valid STRIPE_SECRET_KEY (test mode key starting with sk_test_)

test("integration: createPaymentIntent creates real PaymentIntent on Stripe", { skip: !process.env.STRIPE_INTEGRATION_TEST }, async () => {
  // Ensure we have a test mode key
  const secretKey = process.env.STRIPE_SECRET_KEY;
  assert.ok(secretKey, "STRIPE_SECRET_KEY must be set for integration test");
  assert.ok(secretKey.startsWith("sk_test_"), "Must use Stripe test mode key for integration test");

  const result = await createPaymentIntent({
    amount: 1000, // $10.00 in cents
    currency: "usd",
    metadata: { integrationTest: "true" }
  });

  // Verify response structure
  assert.equal(typeof result.clientSecret, "string");
  assert.ok(result.clientSecret.startsWith("pi_"), "clientSecret should be a PaymentIntent client secret");
  assert.ok(result.clientSecret.includes("_secret_"), "clientSecret should contain _secret_");
  
  assert.equal(typeof result.paymentId, "string");
  assert.ok(result.paymentId.startsWith("pi_"), "paymentId should be a PaymentIntent ID");
  
  console.log("Integration test passed - PaymentIntent created:", result.paymentId);
});