const { registerSchema } = require('../validators/auth');
const { User } = require('../models/User');

const registerUser = async (userData) => {
  const { error } = registerSchema.validate(userData);
  if (error) {
    throw new Error(error.details[0].message);
  }

  const user = await User.create(userData);
  return user;
};

module.exports = {
  registerUser
};