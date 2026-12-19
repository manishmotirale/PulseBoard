const { z } = require('zod');
const ApiError = require('../../src/utils/ApiError');
const errorHandler = require('../../src/middleware/errorHandler');

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('errorHandler middleware', () => {
  const req = { method: 'POST', originalUrl: '/api/test' };
  const next = jest.fn();

  it('maps ApiError preserving statusCode, code, message, and details', () => {
    const res = createMockRes();
    errorHandler(ApiError.conflict('Duplicate email'), req, res, next);
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'CONFLICT', message: 'Duplicate email' },
    });
  });

  it('maps malformed JSON SyntaxError to 400 BAD_REQUEST', () => {
    const res = createMockRes();
    const err = new SyntaxError('Unexpected token');
    err.status = 400;
    err.body = '{bad';
    errorHandler(err, req, res, next);
    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('maps ZodError to 422 VALIDATION_ERROR with field details', () => {
    const res = createMockRes();
    const parsed = z.object({ email: z.string().email() }).safeParse({ email: 'nope' });
    errorHandler(parsed.error, req, res, next);
    expect(res.statusCode).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].field).toBe('email');
  });

  it('maps Mongoose ValidationError to 422', () => {
    const res = createMockRes();
    errorHandler(
      {
        name: 'ValidationError',
        errors: { name: { path: 'name', message: 'Name is required' } },
      },
      req,
      res,
      next
    );
    expect(res.statusCode).toBe(422);
    expect(res.body.error.details[0]).toEqual({ field: 'name', message: 'Name is required' });
  });

  it('maps Mongoose CastError to 400', () => {
    const res = createMockRes();
    errorHandler({ name: 'CastError', path: '_id' }, req, res, next);
    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('maps MongoDB duplicate key (11000) to 409 CONFLICT', () => {
    const res = createMockRes();
    errorHandler({ code: 11000, keyValue: { email: 'a@b.com' } }, req, res, next);
    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('maps TokenExpiredError and JsonWebTokenError to 401', () => {
    const expiredRes = createMockRes();
    errorHandler({ name: 'TokenExpiredError' }, req, expiredRes, next);
    expect(expiredRes.statusCode).toBe(401);
    expect(expiredRes.body.error.code).toBe('TOKEN_EXPIRED');

    const badJwtRes = createMockRes();
    errorHandler({ name: 'JsonWebTokenError' }, req, badJwtRes, next);
    expect(badJwtRes.statusCode).toBe(401);
    expect(badJwtRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('maps unknown errors to generic 500 without leaking stack in test/production', () => {
    const res = createMockRes();
    errorHandler(new Error('secret db string'), req, res, next);
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected internal error occurred',
      },
    });
  });
});
