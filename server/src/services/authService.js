const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');
const { AUTH_CONSTANTS } = require('../utils/constants');

/**
 * Signs a JWT access token for a given user ID.
 *
 * @param {string} userId
 * @returns {string}
 */
function signAccessToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

/**
 * Registers a new user account, hashing the password with bcrypt.
 *
 * @param {{ name: string, email: string, password: string }} input
 * @returns {Promise<{ user: object, token: string }>}
 */
async function registerUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail }).lean();
  if (existingUser) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS);

  const userDoc = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
  });

  const user = userDoc.toJSON();
  const token = signAccessToken(user.id);

  return { user, token };
}

/**
 * Authenticates an existing user with email and password.
 * Uses a uniform error message and dummy hash check to mitigate user enumeration.
 *
 * @param {{ email: string, password: string }} input
 * @returns {Promise<{ user: object, token: string }>}
 */
async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const userDoc = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  const hashToCompare = userDoc ? userDoc.passwordHash : AUTH_CONSTANTS.DUMMY_PASSWORD_HASH;

  const isPasswordValid = await bcrypt.compare(password, hashToCompare);
  if (!userDoc || !isPasswordValid) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const user = userDoc.toJSON();
  const token = signAccessToken(user.id);

  return { user, token };
}

/**
 * Retrieves the public profile of the currently authenticated user.
 *
 * @param {string} userId
 * @returns {Promise<object>}
 */
async function getCurrentUser(userId) {
  const userDoc = await User.findById(userId);
  if (!userDoc) {
    throw ApiError.unauthorized('User account not found');
  }

  return userDoc.toJSON();
}

module.exports = {
  signAccessToken,
  registerUser,
  loginUser,
  getCurrentUser,
};
