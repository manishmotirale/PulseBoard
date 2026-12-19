const { z } = require('zod');
const { AUTH_CONSTANTS } = require('../utils/constants');

const emailField = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Please provide a valid email address')
  .max(AUTH_CONSTANTS.MAX_EMAIL_LENGTH, 'Email cannot exceed 254 characters');

const registerSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(AUTH_CONSTANTS.MIN_NAME_LENGTH, 'Name must be at least 2 characters')
    .max(AUTH_CONSTANTS.MAX_NAME_LENGTH, 'Name cannot exceed 80 characters'),
  email: emailField,
  password: z
    .string({ required_error: 'Password is required' })
    .min(AUTH_CONSTANTS.MIN_PASSWORD_LENGTH, 'Password must be at least 8 characters')
    .max(AUTH_CONSTANTS.MAX_PASSWORD_LENGTH, 'Password cannot exceed 72 characters (bcrypt limit)'),
});

const loginSchema = z.object({
  email: emailField,
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required')
    .max(AUTH_CONSTANTS.MAX_PASSWORD_LENGTH, 'Password cannot exceed 72 characters'),
});

module.exports = {
  registerSchema,
  loginSchema,
};
