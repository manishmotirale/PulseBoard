const { buildAlertPayload, sendIncidentAlert } = require('../../src/services/alertService');

describe('alertService', () => {
  const monitor = {
    id: 'mon-1',
    name: 'Core API',
    url: 'https://api.example.com/health',
    status: 'down',
  };
  const incident = {
    id: 'inc-1',
    status: 'open',
    triggerReason: 'Timeout after 5000ms',
    failedChecks: 3,
    startedAt: '2026-12-19T10:00:00.000Z',
    resolvedAt: null,
  };

  it('builds a Slack- and Discord-compatible payload', () => {
    const payload = buildAlertPayload({ eventType: 'incident.opened', monitor, incident });
    expect(payload.text).toContain('INCIDENT OPENED');
    expect(payload.content).toBe(payload.text);
    expect(payload.event).toBe('incident.opened');
  });

  it('logs cleanly without attempting HTTP POST when webhook URL is unset', async () => {
    const httpClient = { post: jest.fn() };
    const result = await sendIncidentAlert(
      { eventType: 'incident.opened', monitor, incident },
      { webhookUrl: '', httpClient }
    );

    expect(result).toEqual({
      logged: true,
      webhookAttempted: false,
      webhookDelivered: false,
    });
    expect(httpClient.post).not.toHaveBeenCalled();
  });

  it('delivers webhook POST when ALERT_WEBHOOK_URL is configured', async () => {
    const httpClient = { post: jest.fn().mockResolvedValue({ status: 200 }) };
    const result = await sendIncidentAlert(
      { eventType: 'incident.resolved', monitor, incident: { ...incident, status: 'resolved' } },
      { webhookUrl: 'https://hooks.slack.example/test', httpClient }
    );

    expect(result).toEqual({
      logged: true,
      webhookAttempted: true,
      webhookDelivered: true,
    });
    expect(httpClient.post).toHaveBeenCalledTimes(1);
    expect(httpClient.post.mock.calls[0][1].text).toContain('INCIDENT RESOLVED');
  });

  it('swallows webhook HTTP errors so alerts never crash the scheduler', async () => {
    const httpClient = { post: jest.fn().mockRejectedValue(new Error('Webhook 500')) };
    const result = await sendIncidentAlert(
      { eventType: 'incident.opened', monitor, incident },
      { webhookUrl: 'https://hooks.slack.example/broken', httpClient }
    );

    expect(result).toEqual({
      logged: true,
      webhookAttempted: true,
      webhookDelivered: false,
    });
  });
});
