import test from "node:test";
import assert from "node:assert/strict";

process.env.STRIPE_SECRET_KEY = "sk_test_dummy";

const { createPaymentIntent, validatePaymentPayload } = await import(
  "../services/paymentService.js"
);

// A controllable fake Stripe client injected via the override argument.
function makeFakeStripe(impl) {
  const calls = [];
  return {
    calls,
    paymentIntents: {
      create: async (args) => {
        calls.push(args);
        return impl(args);
      }
    }
  };
}

test("validatePaymentPayload requires a positive integer amount", () => {
  assert.throws(() => validatePaymentPayload({}), /amount is required/);
  assert.throws(() => validatePaymentPayload({ amount: 0 }), /positive integer/);
  assert.throws(() => validatePaymentPayload({ amount: -5 }), /positive integer/);
  assert.throws(() => validatePaymentPayload({ amount: 1.5 }), /positive integer/);
  assert.deepEqual(validatePaymentPayload({ amount: 500 }), {
    amount: 500,
    currency: "usd"
  });
  assert.deepEqual(validatePaymentPayload({ amount: 500, currency: "EUR" }), {
    amount: 500,
    currency: "eur"
  });
});

test("createPaymentIntent calls Stripe with validated args and maps the result", async () => {
  const fake = makeFakeStripe(async () => ({
    id: "pi_test_123",
    client_secret: "pi_test_123_secret",
    amount: 500,
    currency: "usd"
  }));

  const result = await createPaymentIntent({ amount: 500, currency: "usd" }, fake);

  assert.deepEqual(fake.calls[0], { amount: 500, currency: "usd" });
  assert.equal(result.paymentId, "pi_test_123");
  assert.equal(result.clientSecret, "pi_test_123_secret");
  assert.equal(result.provider, "stripe");
  assert.equal(result.amount, 500);
});

test("createPaymentIntent defaults currency to usd", async () => {
  const fake = makeFakeStripe(async () => ({
    id: "pi_test_456",
    client_secret: "pi_test_456_secret",
    amount: 250,
    currency: "usd"
  }));

  const result = await createPaymentIntent({ amount: 250 }, fake);

  assert.deepEqual(fake.calls[0], { amount: 250, currency: "usd" });
  assert.equal(result.paymentId, "pi_test_456");
});

test("createPaymentIntent surfaces Stripe errors with original message", async () => {
  const fake = makeFakeStripe(async () => {
    const err = new Error("Your card was declined.");
    err.name = "StripeCardError";
    err.type = "card_error";
    throw err;
  });

  await assert.rejects(
    () => createPaymentIntent({ amount: 500 }, fake),
    (err) => {
      assert.equal(err.message, "Your card was declined.");
      assert.equal(err.name, "StripeCardError");
      assert.equal(err.type, "card_error");
      return true;
    }
  );
});

test("createPaymentIntent rejects invalid amount before calling Stripe", async () => {
  const fake = makeFakeStripe(async () => ({ id: "x", client_secret: "y" }));
  await assert.rejects(
    () => createPaymentIntent({ amount: -1 }, fake),
    /positive integer/
  );
  assert.equal(fake.calls.length, 0);
});