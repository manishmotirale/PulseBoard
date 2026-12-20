const bcrypt = require('bcryptjs');
const { env } = require('../src/config/env');
const { connectDb, disconnectDb } = require('../src/config/db');
const User = require('../src/models/User');
const Monitor = require('../src/models/Monitor');
const Check = require('../src/models/Check');
const Incident = require('../src/models/Incident');
const { AUTH_CONSTANTS } = require('../src/utils/constants');
const { logger } = require('../src/utils/logger');

const DEMO_USER = Object.freeze({
  name: 'Alex Rivera (Demo)',
  email: 'demo@pulseboard.dev',
  password: 'DemoPassword123!',
});

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;

/**
 * Deterministic pseudo-random helper in [0, 1) so seeded charts look realistic and repeatable.
 */
function seededRandom(seed) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates ~7 days of historical Check documents for the 6 demo monitors.
 */
function generateHistoricalChecks({ ownerId, monitorsByKey, now }) {
  const checks = [];
  const startMs = now.getTime() - SEVEN_DAYS_MS;

  // Outage window for Auth & SSO Gateway: 48 hours ago, lasting 30 minutes
  const resolvedOutageStart = now.getTime() - 48 * ONE_HOUR_MS;
  const resolvedOutageEnd = resolvedOutageStart + THIRTY_MINUTES_MS;

  // Active outage window for Webhook Dispatch Worker: started 15 minutes ago
  const openOutageStart = now.getTime() - 15 * 60 * 1000;

  let seedCounter = 1;

  // Sample every 30 minutes over 7 days (336 points per active monitor -> ~1,680 total checks)
  for (let ts = startMs; ts <= now.getTime(); ts += THIRTY_MINUTES_MS) {
    const checkedAt = new Date(ts);
    const hourWave = Math.sin((ts / ONE_HOUR_MS) * (Math.PI / 12)); // diurnal traffic wave

    // 1. Core Billing API (steady UP, ~55-95ms)
    checks.push({
      monitor: monitorsByKey.billing._id,
      owner: ownerId,
      status: 'up',
      statusCode: 200,
      responseTimeMs: Math.round(72 + hourWave * 14 + seededRandom(seedCounter++) * 16),
      error: null,
      checkedAt,
    });

    // 2. Auth & SSO Gateway (UP except 30-min outage 2 days ago)
    const inAuthOutage = ts >= resolvedOutageStart && ts <= resolvedOutageEnd;
    checks.push({
      monitor: monitorsByKey.authGateway._id,
      owner: ownerId,
      status: inAuthOutage ? 'down' : 'up',
      statusCode: inAuthOutage ? 503 : 200,
      responseTimeMs: inAuthOutage
        ? Math.round(410 + seededRandom(seedCounter++) * 90)
        : Math.round(95 + hourWave * 20 + seededRandom(seedCounter++) * 22),
      error: inAuthOutage ? 'Wrong status code: expected 200, received 503' : null,
      checkedAt,
    });

    // 3. Search Indexer Service (slow endpoint, ~640-820ms)
    checks.push({
      monitor: monitorsByKey.search._id,
      owner: ownerId,
      status: 'up',
      statusCode: 200,
      responseTimeMs: Math.round(695 + hourWave * 45 + seededRandom(seedCounter++) * 75),
      error: null,
      checkedAt,
    });

    // 4. Webhook Dispatch Worker (currently DOWN in last 15 minutes)
    const isCurrentlyDown = ts >= openOutageStart;
    checks.push({
      monitor: monitorsByKey.webhookWorker._id,
      owner: ownerId,
      status: isCurrentlyDown ? 'down' : 'up',
      statusCode: isCurrentlyDown ? 503 : 200,
      responseTimeMs: isCurrentlyDown
        ? Math.round(180 + seededRandom(seedCounter++) * 40)
        : Math.round(115 + hourWave * 18 + seededRandom(seedCounter++) * 25),
      error: isCurrentlyDown ? 'Wrong status code: expected 200, received 503' : null,
      checkedAt,
    });

    // 5. Notification Queue API (intermittent flaky ~94% uptime)
    const randVal = seededRandom(seedCounter++);
    const flakyFail = randVal > 0.94 && ts < now.getTime() - ONE_HOUR_MS;
    checks.push({
      monitor: monitorsByKey.notifications._id,
      owner: ownerId,
      status: flakyFail ? 'down' : 'up',
      statusCode: flakyFail ? 503 : 200,
      responseTimeMs: Math.round(140 + hourWave * 30 + seededRandom(seedCounter++) * 120),
      error: flakyFail ? 'Wrong status code: expected 200, received 503' : null,
      checkedAt,
    });

    // 6. Example.com Public Edge (checked every 30m until paused 6 hours ago)
    if (ts <= now.getTime() - 6 * ONE_HOUR_MS) {
      checks.push({
        monitor: monitorsByKey.publicSite._id,
        owner: ownerId,
        status: 'up',
        statusCode: 200,
        responseTimeMs: Math.round(130 + hourWave * 15 + seededRandom(seedCounter++) * 20),
        error: null,
        checkedAt,
      });
    }
  }

  // Add 4 recent 1-minute down checks for Webhook Dispatch Worker so consecutiveFailures = 5 looks natural
  for (let m = 4; m >= 1; m -= 1) {
    checks.push({
      monitor: monitorsByKey.webhookWorker._id,
      owner: ownerId,
      status: 'down',
      statusCode: 503,
      responseTimeMs: 192 + m * 7,
      error: 'Wrong status code: expected 200, received 503',
      checkedAt: new Date(now.getTime() - m * 60 * 1000),
    });
  }

  return {
    checks,
    resolvedOutageStart: new Date(resolvedOutageStart),
    resolvedOutageEnd: new Date(resolvedOutageEnd),
    openOutageStart: new Date(openOutageStart),
  };
}

/**
 * Seeds the demo user, 6 monitors, ~7 days of historical checks, 1 resolved incident,
 * and 1 open incident. Safe and idempotent to run repeatedly.
 *
 * @param {{ baseApiUrl?: string }} [options]
 */
async function seedDemoData({
  baseApiUrl = process.env.SEED_BASE_API_URL || `http://localhost:${env.port}/api`,
} = {}) {
  const normalizedBaseApiUrl = String(baseApiUrl).replace(/\/+$/, '');
  await Promise.all([
    User.createIndexes(),
    Monitor.createIndexes(),
    Check.ensureCheckRetentionIndex(),
    Incident.createIndexes(),
  ]);

  const passwordHash = await bcrypt.hash(DEMO_USER.password, AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS);

  let user = await User.findOne({ email: DEMO_USER.email });
  if (!user) {
    user = await User.create({
      name: DEMO_USER.name,
      email: DEMO_USER.email,
      passwordHash,
    });
  } else {
    user.name = DEMO_USER.name;
    user.passwordHash = passwordHash;
    await user.save();
  }

  // Clean previous demo data for idempotency
  await Promise.all([
    Monitor.deleteMany({ owner: user._id }),
    Check.deleteMany({ owner: user._id }),
    Incident.deleteMany({ owner: user._id }),
  ]);

  const now = new Date();

  const [billing, authGateway, search, webhookWorker, notifications, publicSite] =
    await Monitor.create([
      {
        owner: user._id,
        name: 'Core Billing API',
        url: `${normalizedBaseApiUrl}/demo/flaky?mode=up`,
        method: 'GET',
        intervalMinutes: 1,
        expectedStatus: 200,
        timeoutMs: 5000,
        tags: ['production', 'payments', 'tier-1'],
        isActive: true,
        status: 'up',
        consecutiveFailures: 0,
        lastCheckedAt: now,
        lastResponseTimeMs: 78,
        lastError: null,
      },
      {
        owner: user._id,
        name: 'Auth & SSO Gateway',
        url: `${normalizedBaseApiUrl}/demo/flaky?mode=up`,
        method: 'GET',
        intervalMinutes: 5,
        expectedStatus: 200,
        timeoutMs: 5000,
        tags: ['production', 'identity'],
        isActive: true,
        status: 'up',
        consecutiveFailures: 0,
        lastCheckedAt: now,
        lastResponseTimeMs: 104,
        lastError: null,
      },
      {
        owner: user._id,
        name: 'Search Indexer Service',
        url: `${normalizedBaseApiUrl}/demo/flaky?mode=slow`,
        method: 'GET',
        intervalMinutes: 5,
        expectedStatus: 200,
        timeoutMs: 10000,
        tags: ['internal', 'search'],
        isActive: true,
        status: 'up',
        consecutiveFailures: 0,
        lastCheckedAt: now,
        lastResponseTimeMs: 724,
        lastError: null,
      },
      {
        owner: user._id,
        name: 'Webhook Dispatch Worker',
        url: `${normalizedBaseApiUrl}/demo/flaky?mode=down`,
        method: 'GET',
        intervalMinutes: 1,
        expectedStatus: 200,
        timeoutMs: 5000,
        tags: ['production', 'webhooks', 'critical'],
        isActive: true,
        status: 'down',
        consecutiveFailures: 5,
        lastCheckedAt: now,
        lastResponseTimeMs: 199,
        lastError: 'Wrong status code: expected 200, received 503',
      },
      {
        owner: user._id,
        name: 'Notification Queue API',
        url: `${normalizedBaseApiUrl}/demo/flaky?mode=random`,
        method: 'GET',
        intervalMinutes: 10,
        expectedStatus: 200,
        timeoutMs: 8000,
        tags: ['staging', 'messaging'],
        isActive: true,
        status: 'up',
        consecutiveFailures: 0,
        lastCheckedAt: now,
        lastResponseTimeMs: 162,
        lastError: null,
      },
      {
        owner: user._id,
        name: 'Example.com Public Edge',
        url: 'https://example.com',
        method: 'HEAD',
        intervalMinutes: 30,
        expectedStatus: 200,
        timeoutMs: 10000,
        tags: ['external', 'cdn'],
        isActive: false,
        status: 'paused',
        consecutiveFailures: 0,
        lastCheckedAt: new Date(now.getTime() - 6 * ONE_HOUR_MS),
        lastResponseTimeMs: 138,
        lastError: null,
      },
    ]);

  const { checks, resolvedOutageStart, resolvedOutageEnd, openOutageStart } =
    generateHistoricalChecks({
      ownerId: user._id,
      monitorsByKey: {
        billing,
        authGateway,
        search,
        webhookWorker,
        notifications,
        publicSite,
      },
      now,
    });

  await Check.insertMany(checks, { ordered: false });

  // Create 1 resolved historical incident + 1 active open incident
  await Incident.create([
    {
      monitor: authGateway._id,
      owner: user._id,
      status: 'resolved',
      startedAt: resolvedOutageStart,
      acknowledgedAt: new Date(resolvedOutageStart.getTime() + 8 * 60 * 1000),
      resolvedAt: resolvedOutageEnd,
      triggerReason: 'Wrong status code: expected 200, received 503',
      failedChecks: 4,
      notes: [
        {
          text: 'Incident acknowledged. Investigating upstream Redis token cache saturation.',
          createdAt: new Date(resolvedOutageStart.getTime() + 8 * 60 * 1000),
        },
        {
          text: 'Scaled Redis replica pool and flushed stale connection pool.',
          createdAt: new Date(resolvedOutageStart.getTime() + 22 * 60 * 1000),
        },
        {
          text: 'Automatically resolved after health check recovered.',
          createdAt: resolvedOutageEnd,
        },
      ],
    },
    {
      monitor: webhookWorker._id,
      owner: user._id,
      status: 'open',
      startedAt: openOutageStart,
      acknowledgedAt: null,
      resolvedAt: null,
      triggerReason: 'Wrong status code: expected 200, received 503',
      failedChecks: 5,
      notes: [
        {
          text: 'Automated alert dispatched: downstream webhook worker returning HTTP 503.',
          createdAt: openOutageStart,
        },
      ],
    },
  ]);

  return {
    demoUser: {
      email: DEMO_USER.email,
      password: DEMO_USER.password,
    },
    monitorsCount: 6,
    checksCount: checks.length,
    incidentsCount: 2,
  };
}

async function runCli() {
  try {
    await connectDb();
    const summary = await seedDemoData();
    logger.info(summary, 'PulseBoard demo database seeded successfully');
    await disconnectDb();
    process.exit(0);
  } catch (err) {
    logger.fatal({ err }, 'Failed to seed PulseBoard demo database');
    await disconnectDb().catch(() => {});
    process.exit(1);
  }
}

if (require.main === module) {
  runCli();
}

module.exports = {
  DEMO_USER,
  seedDemoData,
};
