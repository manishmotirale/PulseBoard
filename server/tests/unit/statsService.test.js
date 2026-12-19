const {
  getRangeStartDate,
  calculatePercentile,
  calculateSummaryStats,
  downsampleSeries,
  extractPublicTargetHost,
} = require('../../src/services/statsService');
const { escapeCsvCell } = require('../../src/services/monitorService');

describe('statsService pure calculations', () => {
  it('computes range start dates for 24h, 7d, and 30d', () => {
    const now = new Date('2026-12-19T12:00:00.000Z');
    expect(now - getRangeStartDate('24h', now)).toBe(24 * 60 * 60 * 1000);
    expect(now - getRangeStartDate('7d', now)).toBe(7 * 24 * 60 * 60 * 1000);
    expect(now - getRangeStartDate('30d', now)).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it('returns null metrics when check list is empty', () => {
    expect(calculatePercentile([], 95)).toBeNull();
    expect(calculateSummaryStats([])).toEqual({
      totalChecks: 0,
      upChecks: 0,
      downChecks: 0,
      uptimePercentage: null,
      avgResponseTimeMs: null,
      p95ResponseTimeMs: null,
    });
  });

  it('computes exact uptime %, average latency, and nearest-rank p95', () => {
    const checks = Array.from({ length: 20 }, (_, i) => ({
      status: i === 19 ? 'down' : 'up',
      responseTimeMs: (i + 1) * 10, // 10..200
    }));

    expect(calculateSummaryStats(checks)).toEqual({
      totalChecks: 20,
      upChecks: 19,
      downChecks: 1,
      uptimePercentage: 95,
      avgResponseTimeMs: 105,
      p95ResponseTimeMs: 190,
    });
  });

  it('downsamples long series while preserving every down point and the last point', () => {
    const points = Array.from({ length: 500 }, (_, i) => ({
      checkedAt: new Date(i * 60000),
      responseTimeMs: 100 + (i % 20),
      status: i === 123 ? 'down' : 'up',
    }));

    const sampled = downsampleSeries(points, 100);
    expect(sampled.length).toBeLessThan(points.length);
    expect(sampled.some((p) => p.status === 'down')).toBe(true);
    expect(sampled[sampled.length - 1]).toBe(points[points.length - 1]);
  });

  it('extracts public target hostnames safely and escapes CSV formula/quote cells', () => {
    expect(extractPublicTargetHost('https://api.example.com:8443/v1/health?token=secret')).toBe(
      'api.example.com:8443'
    );
    expect(extractPublicTargetHost('not-a-valid-url')).toBe('service');

    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(200)).toBe('200');
  });
});
