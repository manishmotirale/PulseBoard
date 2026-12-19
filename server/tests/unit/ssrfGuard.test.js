const {
  normalizeHostname,
  isPrivateOrReservedIp,
  isRestrictedHostname,
  validateTargetUrlSync,
  assertSafeTargetUrl,
} = require('../../src/utils/ssrfGuard');

describe('ssrfGuard', () => {
  describe('normalizeHostname & isRestrictedHostname', () => {
    it('strips brackets, whitespace, trailing dots, and lowercases hostnames', () => {
      expect(normalizeHostname('  [ ::1 ]  ')).toBe('::1');
      expect(normalizeHostname('LOCALHOST.')).toBe('localhost');
    });

    it('detects restricted local and internal hostnames', () => {
      expect(isRestrictedHostname('localhost')).toBe(true);
      expect(isRestrictedHostname('app.localhost')).toBe(true);
      expect(isRestrictedHostname('service.local')).toBe(true);
      expect(isRestrictedHostname('metadata.google.internal')).toBe(true);
      expect(isRestrictedHostname('api.example.com')).toBe(false);
    });
  });

  describe('isPrivateOrReservedIp', () => {
    it.each([
      '0.0.0.0',
      '127.0.0.1',
      '127.255.255.254',
      '10.0.0.1',
      '172.16.0.5',
      '172.31.255.255',
      '192.168.1.10',
      '169.254.169.254',
      '100.64.0.1',
      '224.0.0.1',
      '::',
      '::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1%eth0',
      'not-an-ip',
    ])('identifies %s as private or reserved', (ip) => {
      expect(isPrivateOrReservedIp(ip)).toBe(true);
    });

    it.each(['8.8.8.8', '93.184.216.34', '172.32.0.1', '1.1.1.1', '2606:4700:4700::1111'])(
      'identifies %s as public',
      (ip) => {
        expect(isPrivateOrReservedIp(ip)).toBe(false);
      }
    );
  });

  describe('validateTargetUrlSync & assertSafeTargetUrl', () => {
    it('always blocks non-http(s) protocols and embedded credentials', async () => {
      await expect(
        assertSafeTargetUrl('ftp://example.com', { allowPrivateTargets: true })
      ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });

      await expect(
        assertSafeTargetUrl('file:///etc/passwd', { allowPrivateTargets: true })
      ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });

      await expect(
        assertSafeTargetUrl('http://user:pass@example.com', { allowPrivateTargets: true })
      ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });

      expect(() => validateTargetUrlSync('not-a-valid-url')).toThrow('not a valid URL');
    });

    it('blocks localhost, private IPs, link-local metadata, and IPv6 loopback when ALLOW_PRIVATE_TARGETS=false', async () => {
      const blocked = [
        'http://localhost:5000/api/health',
        'http://127.0.0.1:8080',
        'http://10.0.0.12',
        'http://172.16.5.4',
        'http://192.168.1.10',
        'http://169.254.169.254/latest/meta-data/',
        'http://[::1]:5000',
        'http://[::ffff:127.0.0.1]:5000',
        'http://metadata.google.internal',
      ];

      for (const url of blocked) {
        await expect(
          assertSafeTargetUrl(url, { allowPrivateTargets: false })
        ).rejects.toMatchObject({
          code: 'SSRF_BLOCKED',
        });
      }
    });

    it('blocks hostnames whose DNS resolves to a private IP', async () => {
      await expect(
        assertSafeTargetUrl('https://internal.example.com', {
          allowPrivateTargets: false,
          lookupFn: async () => [{ address: '10.20.30.40', family: 4 }],
        })
      ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    });

    it('allows public URLs when DNS resolves to a public IP', async () => {
      const normalized = await assertSafeTargetUrl('https://example.com/health', {
        allowPrivateTargets: false,
        lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      });
      expect(normalized).toBe('https://example.com/health');
    });

    it('allows localhost targets when ALLOW_PRIVATE_TARGETS=true', async () => {
      const normalized = await assertSafeTargetUrl('http://localhost:5000/api/demo/flaky?mode=up', {
        allowPrivateTargets: true,
      });
      expect(normalized).toBe('http://localhost:5000/api/demo/flaky?mode=up');
    });

    it('handles empty DNS records and allowUnresolvedDns option', async () => {
      await expect(
        assertSafeTargetUrl('https://empty.example.com', {
          allowPrivateTargets: false,
          lookupFn: async () => [],
        })
      ).rejects.toThrow('did not resolve');

      const unresolved = await assertSafeTargetUrl('https://unregistered.example.com', {
        allowPrivateTargets: false,
        allowUnresolvedDns: true,
        lookupFn: async () => {
          const err = new Error('getaddrinfo ENOTFOUND');
          err.code = 'ENOTFOUND';
          throw err;
        },
      });
      expect(unresolved).toBe('https://unregistered.example.com/');
    });
  });
});
