import { ok } from "../utils/response.js";
import { createPaymentIntent } from "../services/paymentService.js";

export async function createPayment(req, res) {
  return ok(res, await createPaymentIntent(req.body), 201);
}

const { createPaymentIntent } = require('../services/paymentService');

exports.createPaymentIntent = async (req, res) => {
  try {
    const paymentIntent = await createPaymentIntent(req.body);
    res.json(paymentIntent);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};
