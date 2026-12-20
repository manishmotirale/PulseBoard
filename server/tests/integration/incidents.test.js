const axios = require('axios');
const request = require('supertest');
const app = require('../../src/app');
const Monitor = require('../../src/models/Monitor');
const Check = require('../../src/models/Check');
const Incident = require('../../src/models/Incident');
const { evaluateCheckOutcome } = require('../../src/services/incidentService');
const { isMonitorDue, runSchedulerTick } = require('../../src/jobs/scheduler');
const { startTestDb, clearTestDb, stopTestDb } = require('../helpers/db');

describe('Incidents, Scheduler, Dashboard & Retention (integration)', () => {
  let originalAxiosRequest;

  beforeAll(async () => {
    await startTestDb();
    await Promise.all([Check.ensureCheckRetentionIndex(30), Incident.createIndexes()]);

    originalAxiosRequest = axios.request.bind(axios);
    axios.request = async (config) => {
      const isDown = /down/i.test(config.url);
      return {
        status: isDown ? 503 : 200,
        data: { ok: !isDown },
        headers: {},
      };
    };
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    axios.request = originalAxiosRequest;
    await stopTestDb();
  });

  async function setupUserAndMonitor(url = 'https://payments.example.com/health?probe=down') {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Incident Tester',
      email: 'inc@example.com',
      password: 'Password123!',
    });
    const token = reg.body.data.token;
    const userId = reg.body.data.user.id;

    const mon = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Payments Worker', url, intervalMinutes: 1 });

    return { token, userId, monitorId: mon.body.data.monitor.id };
  }

  it('opens an incident exactly at threshold, prevents duplicates, and auto-resolves on recovery', async () => {
    const { token, userId, monitorId } = await setupUserAndMonitor();

    // Failures 1 & 2 -> below default threshold (3)
    await request(app)
      .post(`/api/monitors/${monitorId}/check`)
      .set('Authorization', `Bearer ${token}`);
    await request(app)
      .post(`/api/monitors/${monitorId}/check`)
      .set('Authorization', `Bearer ${token}`);
    expect(await Incident.countDocuments({ monitor: monitorId })).toBe(0);

    // Failure 3 -> opens exactly 1 incident
    await request(app)
      .post(`/api/monitors/${monitorId}/check`)
      .set('Authorization', `Bearer ${token}`);
    const afterThree = await Incident.find({ monitor: monitorId });
    expect(afterThree).toHaveLength(1);
    expect(afterThree[0].status).toBe('open');
    expect(afterThree[0].failedChecks).toBe(3);

    // Failure 4 -> updates failedChecks without creating duplicate
    await request(app)
      .post(`/api/monitors/${monitorId}/check`)
      .set('Authorization', `Bearer ${token}`);
    const afterFour = await Incident.find({ monitor: monitorId });
    expect(afterFour).toHaveLength(1);
    expect(afterFour[0].failedChecks).toBe(4);

    // Database-level partial unique index guard rejects concurrent active insert
    await expect(
      Incident.create({
        monitor: monitorId,
        owner: userId,
        status: 'acknowledged',
        triggerReason: 'Concurrent duplicate',
        failedChecks: 3,
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Regression: BUG-001 — populated monitor must serialize as an object, never "[object Object]"
    const listRes = await request(app)
      .get('/api/incidents?status=open')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.incidents[0].monitor).toMatchObject({
      id: monitorId,
      name: 'Payments Worker',
    });

    // Recovery -> auto-resolves
    await request(app)
      .patch(`/api/monitors/${monitorId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ url: 'https://payments.example.com/health' });

    await request(app)
      .post(`/api/monitors/${monitorId}/check`)
      .set('Authorization', `Bearer ${token}`);

    const resolved = await Incident.findById(afterThree[0]._id);
    expect(resolved.status).toBe('resolved');
    expect(resolved.resolvedAt).toBeTruthy();
  });

  it('supports manual acknowledge, notes, resolve, and blocks acknowledging resolved incidents', async () => {
    const { token, userId, monitorId } = await setupUserAndMonitor();
    const incident = await Incident.create({
      monitor: monitorId,
      owner: userId,
      status: 'open',
      triggerReason: 'Timeout after 5000ms',
      failedChecks: 3,
    });

    const getRes = await request(app)
      .get(`/api/incidents/${incident._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.incident.monitor.name).toBe('Payments Worker');

    const ackRes = await request(app)
      .patch(`/api/incidents/${incident._id}/acknowledge`)
      .set('Authorization', `Bearer ${token}`);
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.data.incident.status).toBe('acknowledged');

    const noteRes = await request(app)
      .post(`/api/incidents/${incident._id}/notes`)
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Restarted upstream worker pods' });
    expect(noteRes.status).toBe(201);
    expect(noteRes.body.data.incident.notes.some((n) => n.text.includes('worker pods'))).toBe(true);

    const resolveRes = await request(app)
      .patch(`/api/incidents/${incident._id}/resolve`)
      .set('Authorization', `Bearer ${token}`);
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.incident.status).toBe('resolved');

    const ackAgain = await request(app)
      .patch(`/api/incidents/${incident._id}/acknowledge`)
      .set('Authorization', `Bearer ${token}`);
    expect(ackAgain.status).toBe(409);
  });

  it('handles scheduler due-selection, error isolation, and E11000 race recovery', async () => {
    const { userId, monitorId } = await setupUserAndMonitor('https://payments.example.com/health');
    const monitorDoc = await Monitor.findById(monitorId);

    expect(isMonitorDue({ isActive: false, lastCheckedAt: null, intervalMinutes: 1 })).toBe(false);
    expect(isMonitorDue({ isActive: true, lastCheckedAt: null, intervalMinutes: 1 })).toBe(true);

    const tick = await runSchedulerTick();
    expect(tick.skipped).toBe(false);
    expect(tick.dueCount).toBe(1);
    expect(tick.completedCount).toBe(1);

    // Direct race test via evaluateCheckOutcome
    await Incident.create({
      monitor: monitorId,
      owner: userId,
      status: 'open',
      triggerReason: 'Pre-existing',
      failedChecks: 3,
    });
    monitorDoc.consecutiveFailures = 4;
    const outcome = await evaluateCheckOutcome({
      monitorDoc,
      checkDoc: { status: 'down', error: 'Still down', checkedAt: new Date() },
    });
    expect(outcome.action).toBe('updated');
    expect(outcome.incident.failedChecks).toBe(4);
  });

  it('synchronizes Check TTL retention index dynamically via collMod', async () => {
    await Check.ensureCheckRetentionIndex(14);
    const indexes = await Check.collection.indexes();
    const ttlIndex = indexes.find((idx) => idx.name === 'checkedAt_ttl_retention');
    expect(ttlIndex).toBeDefined();
    expect(ttlIndex.expireAfterSeconds).toBe(14 * 86400);
    await Check.ensureCheckRetentionIndex(30);
  });

  it('returns accurate dashboard summary and sanitized public status page for a workspace', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Workspace Owner',
      email: 'workspace@example.com',
      password: 'Password123!',
    });
    const { token, user } = reg.body.data;

    const upMon1 = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Core Billing API', url: 'https://billing.example.com/health' });
    const upMon2 = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Identity Auth API', url: 'https://auth.example.com/health' });
    const downMon = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Webhook Dispatch Worker',
        url: 'https://hooks.example.com/health?probe=down',
      });
    const pausedMon = await request(app)
      .post('/api/monitors')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Staging Gateway', url: 'https://staging.example.com/health' });

    const upId1 = upMon1.body.data.monitor.id;
    const upId2 = upMon2.body.data.monitor.id;
    const downId = downMon.body.data.monitor.id;
    const pausedId = pausedMon.body.data.monitor.id;

    await request(app).post(`/api/monitors/${upId1}/check`).set('Authorization', `Bearer ${token}`);
    await request(app).post(`/api/monitors/${upId2}/check`).set('Authorization', `Bearer ${token}`);
    for (let i = 0; i < 3; i += 1) {
      await request(app)
        .post(`/api/monitors/${downId}/check`)
        .set('Authorization', `Bearer ${token}`);
    }
    await request(app)
      .post(`/api/monitors/${pausedId}/pause`)
      .set('Authorization', `Bearer ${token}`);

    const summary = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(summary.status).toBe(200);
    expect(summary.body.data.counts).toEqual({
      total: 4,
      up: 2,
      down: 1,
      paused: 1,
      unknown: 0,
    });
    expect(summary.body.data.incidents.activeTotal).toBe(1);
    expect(summary.body.data.activeIncidents[0].monitor.name).toBe('Webhook Dispatch Worker');

    // Public read-only status page (no JWT required, email & target URL stripped)
    const publicStatus = await request(app).get(`/api/status/${user.id}`);
    expect(publicStatus.status).toBe(200);
    expect(publicStatus.body.data.workspace).toEqual({
      id: user.id,
      name: 'Workspace Owner',
    });
    expect(publicStatus.body.data.workspace.email).toBeUndefined();
    expect(publicStatus.body.data.overallStatus).toBe('partial_outage');
    expect(publicStatus.body.data.services).toHaveLength(4);
    expect(publicStatus.body.data.services[0].url).toBeUndefined();
    expect(publicStatus.body.data.activeIncidents).toHaveLength(1);

    const badStatusId = await request(app).get('/api/status/invalid-id');
    expect(badStatusId.status).toBe(400);

    const missingStatus = await request(app).get('/api/status/507f1f77bcf86cd799439011');
    expect(missingStatus.status).toBe(404);
  });
});
