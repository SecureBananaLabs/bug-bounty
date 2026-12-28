const Joi = require('joi');

const createJobSchema = Joi.object({
  title: Joi.string().required(),
  description: Joi.string().required(),
  budgetMin: Joi.number().required(),
  budgetMax: Joi.number().required().when('budgetMin', {
    is: Joi.number(),
    then: Joi.number().min(Joi.ref('budgetMin'))
  }),
  // 其他字段...
});

module.exports = {
  createJobSchema,
  // 其他验证器...
};