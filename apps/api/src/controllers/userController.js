const registerUser = async (req, res) => {
  const userId = Date.now().toString();
  const token = jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: '1h' });
  res.status(201).json({ id: userId, token });
};

module.exports = { registerUser };