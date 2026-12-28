const stripe = require('stripe')(require('../config/env').STRIPE_SECRET_KEY);

export async function createPaymentIntent(payload) {
  if (!payload.amount || typeof payload.amount !== 'number' || payload.amount <= 0) {
    throw new Error('Amount is required and must be a positive integer');
  }

  const amount = payload.amount;
  const currency = payload.currency ?? 'usd';

  try {
    const paymentIntent = await stripe.paymentIntents.create({ amount, currency });
    return {
      paymentId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret
    };
  } catch (error) {
    throw new Error(error.message);
  }
}