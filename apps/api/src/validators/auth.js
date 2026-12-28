const Joi = require('joi');

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
  role: Joi.string().valid('user', 'admin').required(),
  fullName: Joi.string().trim().min(1).required()
});

module.exports = {
  registerSchema
};