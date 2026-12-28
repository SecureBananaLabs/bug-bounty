// Existing code

const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const authMiddleware = require('../middleware/auth');

// Apply authMiddleware to payment routes
router.post('/', authMiddleware, paymentController.createPaymentIntent);

module.exports = router;