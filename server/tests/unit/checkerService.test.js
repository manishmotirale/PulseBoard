const { performCheck, classifyCheckError } = require('../../src/services/checkerService');
const ApiError = require('../../src/utils/ApiError');

describe('checkerService', () => {
  const baseMonitor = {
    url: 'https://example.com/health',
    method: 'GET',
    expectedStatus: 200,
    timeoutMs: 3000,
  };

  it('classifies HTTP matching expectedStatus as up with measured latency', async () => {
    const outcome = await performCheck(baseMonitor, {
      allowPrivateTargets: true,
      httpClient: {
        request: jest.fn().mockResolvedValue({ status: 200 }),
      },
    });

    expect(outcome.status).toBe('up');
    expect(outcome.statusCode).toBe(200);
    expect(outcome.error).toBeNull();
    expect(outcome.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(outcome.checkedAt).toBeInstanceOf(Date);
  });

  it('classifies wrong HTTP status code as down', async () => {
    const outcome = await performCheck(baseMonitor, {
      allowPrivateTargets: true,
      httpClient: {
        request: jest.fn().mockResolvedValue({ status: 503 }),
      },
    });

    expect(outcome.status).toBe('down');
    expect(outcome.statusCode).toBe(503);
    expect(outcome.error).toBe('Wrong status code: expected 200, received 503');
  });

  it('classifies timeout errors accurately', async () => {
    const err = new Error('timeout of 3000ms exceeded');
    err.code = 'ECONNABORTED';

    const outcome = await performCheck(baseMonitor, {
      allowPrivateTargets: true,
      httpClient: { request: jest.fn().mockRejectedValue(err) },
    });

    expect(outcome.status).toBe('down');
    expect(outcome.statusCode).toBeNull();
    expect(outcome.error).toBe('Timeout after 3000ms');
  });

  it('classifies DNS lookup failure, connection refused, reset, redirects, TLS, and SSRF errors', () => {
    expect(classifyCheckError(Object.assign(new Error('dns'), { code: 'ENOTFOUND' }), 3000)).toBe(
      'DNS lookup failed (ENOTFOUND)'
    );
    expect(
      classifyCheckError(Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }), 3000)
    ).toBe('Connection refused');
    expect(
      classifyCheckError(Object.assign(new Error('reset'), { code: 'ECONNRESET' }), 3000)
    ).toBe('Connection reset by peer');
    expect(
      classifyCheckError(
        Object.assign(new Error('Max redirects'), { code: 'ERR_FR_TOO_MANY_REDIRECTS' }),
        3000
      )
    ).toMatch(/Too many redirects/);
    expect(
      classifyCheckError(Object.assign(new Error('bad cert'), { code: 'CERT_HAS_EXPIRED' }), 3000)
    ).toMatch(/TLS certificate error/);
    expect(classifyCheckError(ApiError.badRequest('blocked private IP'), 3000)).toMatch(
      /Blocked by SSRF guard/
    );
  });

  it('validates redirect target hops via beforeRedirect callback', async () => {
    let capturedConfig = null;
    const httpClient = {
      request: jest.fn().mockImplementation(async (config) => {
        capturedConfig = config;
        config.beforeRedirect({ href: 'http://169.254.169.254/latest/meta-data/' });
        return { status: 200 };
      }),
    };

    const outcome = await performCheck(baseMonitor, {
      allowPrivateTargets: false,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      httpClient,
    });

    expect(capturedConfig.maxRedirects).toBe(5);
    expect(outcome.status).toBe('down');
    expect(outcome.error).toMatch(/Blocked by SSRF guard/);
  });

  it('passes proxy: false for local/private targets when ALLOW_PRIVATE_TARGETS=true', async () => {
    const request = jest.fn().mockResolvedValue({ status: 200 });
    const outcome = await performCheck(
      { ...baseMonitor, url: 'http://localhost:5000/api/demo/flaky?mode=up' },
      { allowPrivateTargets: true, httpClient: { request } }
    );

    expect(outcome.status).toBe('up');
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ proxy: false }));
  });
});
