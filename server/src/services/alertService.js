const axios = require('axios');
const { env } = require('../config/env');
const { logger } = require('../utils/logger');

const WEBHOOK_TIMEOUT_MS = 5000;

/**
 * Builds a Slack- and Discord-compatible JSON webhook payload for an incident lifecycle event.
 *
 * @param {{
 *   eventType: 'incident.opened'|'incident.resolved',
 *   monitor: { id: string, name: string, url: string, status?: string },
 *   incident: {
 *     id: string,
 *     status: string,
 *     triggerReason: string,
 *     failedChecks: number,
 *     startedAt: string|Date,
 *     resolvedAt?: string|Date|null
 *   }
 * }} params
 */
function buildAlertPayload({ eventType, monitor, incident }) {
  const isOpened = eventType === 'incident.opened';
  const summary = isOpened
    ? `[PulseBoard] INCIDENT OPENED: "${monitor.name}" (${monitor.url}) is DOWN — ${incident.triggerReason} (${incident.failedChecks} consecutive failed checks).`
    : `[PulseBoard] INCIDENT RESOLVED: "${monitor.name}" (${monitor.url}) has recovered after ${incident.failedChecks} failed checks.`;

  return {
    // Slack uses "text", Discord uses "content"; including both works out of the box
    text: summary,
    content: summary,
    event: eventType,
    timestamp: new Date().toISOString(),
    monitor: {
      id: monitor.id,
      name: monitor.name,
      url: monitor.url,
      status: monitor.status,
    },
    incident: {
      id: incident.id,
      status: incident.status,
      triggerReason: incident.triggerReason,
      failedChecks: incident.failedChecks,
      startedAt: incident.startedAt,
      resolvedAt: incident.resolvedAt || null,
    },
  };
}

/**
 * Logs a structured incident alert event and optionally dispatches a webhook POST.
 * Fault-isolated: webhook errors are logged and swallowed so they never crash the scheduler.
 *
 * @param {{
 *   eventType: 'incident.opened'|'incident.resolved',
 *   monitor: object,
 *   incident: object
 * }} event
 * @param {{ httpClient?: typeof axios, webhookUrl?: string }} [options]
 * @returns {Promise<{ logged: boolean, webhookAttempted: boolean, webhookDelivered: boolean }>}
 */
async function sendIncidentAlert(
  { eventType, monitor, incident },
  { httpClient = axios, webhookUrl = env.alertWebhookUrl } = {}
) {
  const payload = buildAlertPayload({ eventType, monitor, incident });
  const logContext = {
    alertEvent: eventType,
    monitorId: monitor.id,
    monitorName: monitor.name,
    monitorUrl: monitor.url,
    incidentId: incident.id,
    triggerReason: incident.triggerReason,
    failedChecks: incident.failedChecks,
  };

  if (eventType === 'incident.opened') {
    logger.warn(logContext, payload.text);
  } else {
    logger.info(logContext, payload.text);
  }

  if (!webhookUrl) {
    return {
      logged: true,
      webhookAttempted: false,
      webhookDelivered: false,
    };
  }

  try {
    await httpClient.post(webhookUrl, payload, {
      timeout: WEBHOOK_TIMEOUT_MS,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'PulseBoard-AlertDispatcher/1.0',
      },
    });

    return {
      logged: true,
      webhookAttempted: true,
      webhookDelivered: true,
    };
  } catch (err) {
    logger.error(
      {
        err,
        ...logContext,
      },
      'Alert webhook delivery failed (continuing without interrupting scheduler)'
    );

    return {
      logged: true,
      webhookAttempted: true,
      webhookDelivered: false,
    };
  }
}

module.exports = {
  buildAlertPayload,
  sendIncidentAlert,
};
