const net = require('node:net');
const axios = require('axios');
const { performance } = require('node:perf_hooks');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');
const { MONITOR_LIMITS } = require('../utils/constants');
const {
  assertSafeTargetUrl,
  isPrivateOrReservedIp,
  isRestrictedHostname,
  normalizeHostname,
  validateTargetUrlSync,
} = require('../utils/ssrfGuard');

/**
 * Translates an Axios/Node network failure into a clear human-readable reason:
 * timeout, DNS, connection refused, redirect limit, SSRF block, or network error.
 *
 * @param {Error & { code?: string }} err
 * @param {number} timeoutMs
 * @returns {string}
 */
function classifyCheckError(err, timeoutMs) {
  if (err instanceof ApiError) {
    return `Blocked by SSRF guard: ${err.message}`;
  }

  const code = err?.code || '';
  const message = err?.message || '';

  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || /timeout/i.test(message)) {
    return `Timeout after ${timeoutMs}ms`;
  }

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return `DNS lookup failed (${code})`;
  }

  if (code === 'ECONNREFUSED') {
    return 'Connection refused';
  }

  if (code === 'ECONNRESET') {
    return 'Connection reset by peer';
  }

  if (
    code === 'ERR_FR_TOO_MANY_REDIRECTS' ||
    /maximum number of redirects|maxRedirects/i.test(message)
  ) {
    return `Too many redirects (max ${MONITOR_LIMITS.MAX_REDIRECTS})`;
  }

  if (
    code.startsWith('CERT_') ||
    code.startsWith('UNABLE_TO_VERIFY') ||
    /certificate/i.test(message)
  ) {
    return `TLS certificate error (${code || 'SSL'})`;
  }

  return message ? `Request failed: ${message}` : 'Request failed with unknown error';
}

/**
 * Performs a single HTTP/HTTPS health check for a monitor and classifies the outcome.
 * Never throws: network and SSRF failures are returned as { status: 'down', error }.
 *
 * @param {{
 *   url: string,
 *   method?: 'GET'|'HEAD',
 *   expectedStatus?: number,
 *   timeoutMs?: number
 * }} monitor
 * @param {{
 *   httpClient?: typeof axios,
 *   allowPrivateTargets?: boolean,
 *   lookupFn?: Function
 * }} [options]
 * @returns {Promise<{
 *   status: 'up'|'down',
 *   statusCode: number|null,
 *   responseTimeMs: number,
 *   error: string|null,
 *   checkedAt: Date
 * }>}
 */
async function performCheck(
  monitor,
  { httpClient = axios, allowPrivateTargets = env.allowPrivateTargets, lookupFn = undefined } = {}
) {
  const checkedAt = new Date();
  const timeoutMs = monitor.timeoutMs || MONITOR_LIMITS.DEFAULT_TIMEOUT_MS;
  const expectedStatus = monitor.expectedStatus || MONITOR_LIMITS.DEFAULT_EXPECTED_STATUS;
  const method = monitor.method || 'GET';
  const startTime = performance.now();

  try {
    const safeUrl = await assertSafeTargetUrl(monitor.url, {
      allowPrivateTargets,
      ...(lookupFn ? { lookupFn } : {}),
    });

    const parsedHost = normalizeHostname(new URL(safeUrl).hostname);
    const isLocalOrPrivate =
      isRestrictedHostname(parsedHost) ||
      (net.isIP(parsedHost) > 0 && isPrivateOrReservedIp(parsedHost));

    const response = await httpClient.request({
      url: safeUrl,
      method,
      timeout: timeoutMs,
      maxRedirects: MONITOR_LIMITS.MAX_REDIRECTS,
      ...(isLocalOrPrivate ? { proxy: false } : {}),
      validateStatus: () => true,
      headers: {
        'User-Agent': 'PulseBoard-UptimeChecker/1.0',
        Accept: '*/*',
      },
      beforeRedirect: (redirectOptions) => {
        if (redirectOptions?.href) {
          validateTargetUrlSync(redirectOptions.href, { allowPrivateTargets });
        }
      },
    });

    const responseTimeMs = Math.max(0, Math.round(performance.now() - startTime));

    if (response.status === expectedStatus) {
      return {
        status: 'up',
        statusCode: response.status,
        responseTimeMs,
        error: null,
        checkedAt,
      };
    }

    return {
      status: 'down',
      statusCode: response.status,
      responseTimeMs,
      error: `Wrong status code: expected ${expectedStatus}, received ${response.status}`,
      checkedAt,
    };
  } catch (err) {
    const responseTimeMs = Math.max(0, Math.round(performance.now() - startTime));
    return {
      status: 'down',
      statusCode: null,
      responseTimeMs,
      error: classifyCheckError(err, timeoutMs),
      checkedAt,
    };
  }
}

module.exports = {
  classifyCheckError,
  performCheck,
};
