const axios = require('axios');
const request = require('supertest');
const app = require('../../src/app');
const Monitor = require('../../src/models/Monitor');
const Check = require('../../src/models/Check');
const Incident = require('../../src/models/Incident');
const { startTestDb, clearTestDb, stopTestDb } = require('../helpers/db');

async function registerUser(name, email) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123!',
  });
  return {
    token: res.body.data.token,
    user: res.body.data.user,
  };
}

describe('Monitors API (integration)', () => {
  let originalAxiosRequest;

  beforeAll(async () => {
    await startTestDb();
    originalAxiosRequest = axios.request.bind(axios);
    // Delegate outbound monitor probe requests directly to the Express app in memory
    axios.request = async (config) => {
      const parsed = new URL(config.url);
      const res = await request(app)[config.method.toLowerCase()](parsed.pathname + parsed.search);
      return { status: res.status, data: res.body, headers: res.headers };
    };
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    axios.request = originalAxiosRequest;
    await stopTestDb();
  });

  it('supports full CRUD, validation errors, and invalid ObjectId handling', async () => {
    const { token } = await registerUser('Owner', 'owner@example.com');

    // Validation error (422)
    const badBody = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'X', url: 'not-a-url', intervalMinutes: 7 });
    expect(badBody.status).toBe(422);

    // Invalid ObjectId (400)
    const badId = await request(app)
      .get('/api/monitors/not-an-object-id')
      .set('Authorization', `Bearer ${token}`);
    expect(badId.status).toBe(400);

    // Create (201)
    const created = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Primary API',
        url: 'http://localhost:5000/api/demo/flaky?mode=up',
        method: 'GET',
        intervalMinutes: 5,
        expectedStatus: 200,
        timeoutMs: 5000,
        tags: ['Prod', 'API', 'prod'],
      });
    expect(created.status).toBe(201);
    const monitorId = created.body.data.monitor.id;
    expect(created.body.data.monitor.tags).toEqual(['prod', 'api']);

    // Persisted in MongoDB
    expect(await Monitor.countDocuments({ _id: monitorId })).toBe(1);

    // Read (200)
    const fetched = await request(app)
      .get(`/api/monitors/${monitorId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.monitor.name).toBe('Primary API');

    // Update (200)
    const updated = await request(app)
      .patch(`/api/monitors/${monitorId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Primary API v2', intervalMinutes: 1 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.monitor.name).toBe('Primary API v2');
    expect(updated.body.data.monitor.intervalMinutes).toBe(1);

    // Empty PATCH returns 422
    const emptyPatch = await request(app)
      .patch(`/api/monitors/${monitorId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(emptyPatch.status).toBe(422);

    // Delete (200)
    const deleted = await request(app)
      .delete(`/api/monitors/${monitorId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(deleted.status).toBe(200);
    expect(await Monitor.countDocuments({ _id: monitorId })).toBe(0);
  });

  it('enforces strict tenant ownership isolation (returns 404, not 403)', async () => {
    const userA = await registerUser('User A', 'usera@example.com');
    const userB = await registerUser('User B', 'userb@example.com');

    const created = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        name: 'Private Service',
        url: 'http://localhost:5000/api/demo/flaky?mode=up',
      });
    const monitorId = created.body.data.monitor.id;

    expect(
      (
        await request(app)
          .get(`/api/monitors/${monitorId}`)
          .set('Authorization', `Bearer ${userB.token}`)
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/api/monitors/${monitorId}`)
          .set('Authorization', `Bearer ${userB.token}`)
          .send({ name: 'Hijacked' })
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .delete(`/api/monitors/${monitorId}`)
          .set('Authorization', `Bearer ${userB.token}`)
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/monitors/${monitorId}/pause`)
          .set('Authorization', `Bearer ${userB.token}`)
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/monitors/${monitorId}/check`)
          .set('Authorization', `Bearer ${userB.token}`)
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/monitors/${monitorId}/stats`)
          .set('Authorization', `Bearer ${userB.token}`)
      ).status
    ).toBe(404);
  });

  it('supports pagination, regex-safe search, status filter, pause/resume, manual check, stats, and cascade delete', async () => {
    const { token, user } = await registerUser('Ops', 'ops@example.com');

    const m1 = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Alpha API', url: 'http://localhost:5000/api/demo/flaky?mode=up' });
    const m2 = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Beta Worker', url: 'http://localhost:5000/api/demo/flaky?mode=down' });

    const m1Id = m1.body.data.monitor.id;
    const m2Id = m2.body.data.monitor.id;

    // Trigger manual check on m1 (UP) and m2 (DOWN)
    const c1 = await request(app)
      .post(`/api/monitors/${m1Id}/check`)
      .set('Authorization', `Bearer ${token}`);
    expect(c1.status).toBe(200);
    expect(c1.body.data.check.status).toBe('up');

    const c2 = await request(app)
      .post(`/api/monitors/${m2Id}/check`)
      .set('Authorization', `Bearer ${token}`);
    expect(c2.status).toBe(200);
    expect(c2.body.data.check.status).toBe('down');
    expect(c2.body.data.monitor.consecutiveFailures).toBe(1);

    // Search with regex metacharacters
    const searchRes = await request(app)
      .get('/api/monitors?search=?mode=down')
      .set('Authorization', `Bearer ${token}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.monitors).toHaveLength(1);
    expect(searchRes.body.data.monitors[0].id).toBe(m2Id);
    expect(searchRes.body.data.monitors[0].uptime24h).toBe(0);

    // Pagination
    const pageRes = await request(app)
      .get('/api/monitors?page=1&limit=1&sort=name_asc')
      .set('Authorization', `Bearer ${token}`);
    expect(pageRes.body.data.monitors).toHaveLength(1);
    expect(pageRes.body.data.monitors[0].name).toBe('Alpha API');
    expect(pageRes.body.meta.total).toBe(2);
    expect(pageRes.body.meta.totalPages).toBe(2);

    // Pause & resume
    const paused = await request(app)
      .post(`/api/monitors/${m2Id}/pause`)
      .set('Authorization', `Bearer ${token}`);
    expect(paused.body.data.monitor.status).toBe('paused');
    expect(paused.body.data.monitor.isActive).toBe(false);

    const statusFilter = await request(app)
      .get('/api/monitors?status=paused')
      .set('Authorization', `Bearer ${token}`);
    expect(statusFilter.body.data.monitors).toHaveLength(1);

    const resumed = await request(app)
      .post(`/api/monitors/${m2Id}/resume`)
      .set('Authorization', `Bearer ${token}`);
    expect(resumed.body.data.monitor.isActive).toBe(true);
    expect(resumed.body.data.monitor.status).toBe('down');

    // Checks & stats endpoints
    const checksRes = await request(app)
      .get(`/api/monitors/${m1Id}/checks?range=24h&status=up`)
      .set('Authorization', `Bearer ${token}`);
    expect(checksRes.status).toBe(200);
    expect(checksRes.body.data.checks).toHaveLength(1);

    const statsRes = await request(app)
      .get(`/api/monitors/${m1Id}/stats?range=24h`)
      .set('Authorization', `Bearer ${token}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.stats.summary.uptimePercentage).toBe(100);

    // CSV export of historical checks
    const csvRes = await request(app)
      .get(`/api/monitors/${m1Id}/checks/export?range=24h`)
      .set('Authorization', `Bearer ${token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.headers['content-disposition']).toContain('alpha-api-checks-24h.csv');
    expect(csvRes.text).toContain(
      'checkedAt,monitorName,url,method,status,statusCode,responseTimeMs,error'
    );
    expect(csvRes.text).toContain('Alpha API');

    // Seed an incident on m2 and verify cascade delete removes both Checks and Incidents
    await Incident.create({
      monitor: m2Id,
      owner: user.id,
      status: 'open',
      triggerReason: 'Test outage',
      failedChecks: 3,
    });

    const delRes = await request(app)
      .delete(`/api/monitors/${m2Id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deletedChecksCount).toBe(1);
    expect(delRes.body.data.deletedIncidentsCount).toBe(1);
    expect(await Check.countDocuments({ monitor: m2Id })).toBe(0);
    expect(await Incident.countDocuments({ monitor: m2Id })).toBe(0);
  });
});
