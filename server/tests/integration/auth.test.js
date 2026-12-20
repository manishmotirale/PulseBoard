const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const app = require('../../src/app');
const User = require('../../src/models/User');
const { startTestDb, clearTestDb, stopTestDb } = require('../helpers/db');

describe('Auth, Health & Demo API (integration)', () => {
  beforeAll(async () => {
    await startTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('GET /api/health returns 200 with connected DB state', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.db.isConnected).toBe(true);
  });

  it('POST /api/auth/register creates a user with bcrypt hash and omits passwordHash in response', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: '  Jane Doe  ',
      email: '  JANE@Example.com  ',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.name).toBe('Jane Doe');
    expect(res.body.data.user.email).toBe('jane@example.com');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.token).toBeTruthy();

    const dbUser = await User.findOne({ email: 'jane@example.com' }).select('+passwordHash');
    expect(dbUser).not.toBeNull();
    expect(dbUser.passwordHash).toMatch(/^\$2[aby]\$10\$/);
  });

  it('POST /api/auth/register rejects duplicate email with 409 CONFLICT', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'First User',
      email: 'dup@example.com',
      password: 'Password123!',
    });

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Second User',
      email: 'DUP@example.com',
      password: 'Password123!',
    });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.success).toBe(false);
    expect(dupRes.body.error.code).toBe('CONFLICT');
  });

  it('POST /api/auth/register returns 422 VALIDATION_ERROR for invalid fields', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'invalid-email',
      password: '123',
    });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toHaveLength(3);
  });

  it('POST /api/auth/login succeeds with valid credentials and returns 401 for wrong password/email', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Login User',
      email: 'login@example.com',
      password: 'Password123!',
    });

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'Password123!',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.token).toBeTruthy();

    const wrongPassRes = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'WrongPassword!',
    });
    expect(wrongPassRes.status).toBe(401);

    const missingEmailRes = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'Password123!',
    });
    expect(missingEmailRes.status).toBe(401);
  });

  it('GET /api/auth/me requires a valid Bearer JWT', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Protected User',
      email: 'me@example.com',
      password: 'Password123!',
    });

    const okRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.data.token}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.email).toBe('me@example.com');

    const noTokenRes = await request(app).get('/api/auth/me');
    expect(noTokenRes.status).toBe(401);

    const badTokenRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badTokenRes.status).toBe(401);
  });

  it('returns 400 on malformed JSON and 404 on unknown routes', async () => {
    const badJson = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{broken');
    expect(badJson.status).toBe(400);

    const notFound = await request(app).get('/api/does-not-exist');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('NOT_FOUND');
  });

  it('GET /api/demo/flaky supports up, down, slow, and random modes', async () => {
    const up = await request(app).get('/api/demo/flaky?mode=up');
    expect(up.status).toBe(200);
    expect(up.body.data.mode).toBe('up');

    const down = await request(app).get('/api/demo/flaky?mode=down');
    expect(down.status).toBe(503);

    const slow = await request(app).get('/api/demo/flaky?mode=slow&delayMs=50');
    expect(slow.status).toBe(200);
    expect(slow.body.data.delayMs).toBe(50);

    const random = await request(app).get('/api/demo/flaky?mode=random');
    expect([200, 503]).toContain(random.status);
  });

  it('supports optional single-service static SPA serving without shadowing /api routes', async () => {
    const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'pulseboard-spa-'));
    fs.mkdirSync(path.join(tmpDist, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(tmpDist, 'index.html'), '<!doctype html><title>PulseBoard</title>');
    fs.writeFileSync(path.join(tmpDist, 'assets', 'app.js'), 'console.log("ok");');

    try {
      const fullStackApp = app.createApp({
        serveStaticClient: true,
        clientDistDir: tmpDist,
      });

      const spaRoot = await request(fullStackApp).get('/monitors/123');
      expect(spaRoot.status).toBe(200);
      expect(spaRoot.text).toContain('<title>PulseBoard</title>');

      const apiHealth = await request(fullStackApp).get('/api/health');
      expect(apiHealth.status).toBe(200);
      expect(apiHealth.body.data.status).toBe('ok');

      const apiMissing = await request(fullStackApp).get('/api/nonexistent');
      expect(apiMissing.status).toBe(404);
      expect(apiMissing.body.error.code).toBe('NOT_FOUND');
    } finally {
      fs.rmSync(tmpDist, { recursive: true, force: true });
    }
  });
});
