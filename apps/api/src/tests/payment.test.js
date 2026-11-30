import test from "node:test";
import assert from "node:assert/strict";
import { createPaymentIntent } from "../services/paymentService.js";

function mockStripe(impl) {
  const calls = [];
  const client = {
    paymentIntents: {
      create: async (args) => {
        calls.push(args);
        return impl(args);
      }
    }
  };
  return { client, calls };
}

test("createPaymentIntent calls Stripe with validated args and maps result", async () => {
  const { client, calls } = mockStripe((args) => ({
    id: "pi_test_123",
    client_secret: "pi_test_123_secret_abc",
    amount: args.amount,
    currency: args.currency
  }));

  const result = await createPaymentIntent(
    { amount: 2500, currency: "usd", metadata: { orderId: "o_1" } },
    client
  );

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {
    amount: 2500,
    currency: "usd",
    metadata: { orderId: "o_1" }
  });
  assert.equal(result.paymentId, "pi_test_123");
  assert.equal(result.clientSecret, "pi_test_123_secret_abc");
  assert.equal(result.provider, "stripe");
  assert.equal(result.amount, 2500);
});

test("createPaymentIntent defaults currency to usd when omitted", async () => {
  const { client, calls } = mockStripe((args) => ({
    id: "pi_test_456",
    client_secret: "pi_test_456_secret",
    amount: args.amount,
    currency: args.currency
  }));

  await createPaymentIntent({ amount: 500 }, client);
  assert.equal(calls[0].currency, "usd");
  assert.equal(calls[0].metadata, undefined);
});

test("createPaymentIntent surfaces Stripe error messages", async () => {
  const { client } = mockStripe(() => {
    const err = new Error("Your card was declined.");
    err.type = "StripeCardError";
    throw err;
  });

  await assert.rejects(
    () => createPaymentIntent({ amount: 1000 }, client),
    /Your card was declined/
  );
});

test("createPaymentIntentSchema rejects invalid (non-positive) amount before any Stripe call", async () => {
  const { createPaymentIntentSchema } = await import("../validators/payment.js");
  assert.equal(createPaymentIntentSchema.safeParse({ amount: 0 }).success, false);
  assert.equal(createPaymentIntentSchema.safeParse({ amount: -500 }).success, false);
  assert.equal(createPaymentIntentSchema.safeParse({ amount: 1.5 }).success, false);
  assert.equal(createPaymentIntentSchema.safeParse({}).success, false);
  // valid amount + default currency passes
  const parsed = createPaymentIntentSchema.parse({ amount: 2500 });
  assert.equal(parsed.amount, 2500);
  assert.equal(parsed.currency, "usd");
});

test("createPaymentIntent throws when STRIPE_SECRET_KEY is missing", async () => {
  delete process.env.STRIPE_SECRET_KEY;
  // No override -> falls through to getStripe() which requires the env var.
  await assert.rejects(
    () => createPaymentIntent({ amount: 1000 }),
    /STRIPE_SECRET_KEY/
  );
});