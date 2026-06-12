const jwt = require('jsonwebtoken');
const config = require('../config/config');

const sign = (payload, options = {}) => {
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: options.expiresIn || config.jwt.expiresIn
  });
};

const verify = (token) => {
  return jwt.verify(token, config.jwt.secret);
};

module.exports = { sign, verify };