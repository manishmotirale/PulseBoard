const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Protects routes requiring an authenticated user via Bearer JWT.
 * Attaches req.user = { id, name, email, createdAt }.
 */
const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw ApiError.unauthorized('Missing or malformed Authorization header');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw ApiError.unauthorized('Access token is required');
  }

  const payload = jwt.verify(token, env.jwtSecret);
  if (!payload?.sub) {
    throw ApiError.unauthorized('Invalid access token payload');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw ApiError.unauthorized('User account no longer exists');
  }

  req.user = user.toJSON();
  next();
});

module.exports = requireAuth;
