const dns = require('node:dns');
const net = require('node:net');
const { env } = require('../config/env');
const ApiError = require('./ApiError');
const { ERROR_CODES } = require('./constants');

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const RESTRICTED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'metadata']);

/**
 * Strips surrounding brackets from IPv6 hostnames returned by WHATWG URL (e.g. "[::1]" -> "::1").
 *
 * @param {string} hostname
 * @returns {string}
 */
function normalizeHostname(hostname) {
  return String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .trim()
    .replace(/\.$/, '');
}

/**
 * Checks whether an IPv4 address belongs to loopback, private (RFC 1918),
 * link-local / cloud metadata (169.254.0.0/16), CGNAT, multicast, or reserved space.
 *
 * @param {string} ip
 * @returns {boolean}
 */
function isPrivateOrReservedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b] = parts;

  if (a === 0) return true; // 0.0.0.0/8 ("this" host)
  if (a === 10) return true; // 10.0.0.0/8 (RFC 1918 private)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local + cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC 1918 private)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC 1918 private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (Carrier-Grade NAT)
  if (a >= 224) return true; // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved/broadcast

  return false;
}

/**
 * Checks whether an IPv4 or IPv6 address is loopback, private, link-local, or reserved.
 *
 * @param {string} rawIp
 * @returns {boolean}
 */
function isPrivateOrReservedIp(rawIp) {
  const ip = normalizeHostname(rawIp).split('%')[0]; // strip IPv6 zone index (e.g. %eth0)
  const family = net.isIP(ip);

  if (family === 4) {
    return isPrivateOrReservedIpv4(ip);
  }

  if (family === 6) {
    if (ip === '::' || ip === '::1') return true;

    // IPv4-mapped IPv6 address such as ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (ip.startsWith('::ffff:')) {
      const suffix = ip.slice('::ffff:'.length);
      if (net.isIP(suffix) === 4) {
        return isPrivateOrReservedIpv4(suffix);
      }
      const hexParts = suffix.split(':');
      if (hexParts.length === 2) {
        const high = parseInt(hexParts[0], 16);
        const low = parseInt(hexParts[1], 16);
        if (!Number.isNaN(high) && !Number.isNaN(low)) {
          const ipv4 = `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
          return isPrivateOrReservedIpv4(ipv4);
        }
      }
      return true;
    }

    // Unique Local Addresses fc00::/7 (fc00..fdff)
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true;

    // Link-Local fe80::/10 (fe80..febf)
    if (/^fe[89ab]/i.test(ip)) return true;

    return false;
  }

  return true;
}

/**
 * Checks whether a hostname is an obvious local or internal metadata name.
 *
 * @param {string} hostname
 * @returns {boolean}
 */
function isRestrictedHostname(hostname) {
  const clean = normalizeHostname(hostname);
  if (!clean) return true;
  if (RESTRICTED_HOSTNAMES.has(clean)) return true;
  if (clean.endsWith('.localhost') || clean.endsWith('.local') || clean.endsWith('.internal')) {
    return true;
  }
  return false;
}

/**
 * Synchronously validates URL syntax, protocol (http/https only), and literal host rules.
 *
 * @param {string} rawUrl
 * @param {{ allowPrivateTargets?: boolean }} [options]
 * @returns {URL}
 */
function validateTargetUrlSync(rawUrl, { allowPrivateTargets = env.allowPrivateTargets } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw ApiError.badRequest('Target URL is not a valid URL');
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw ApiError.badRequest(
      'Only http:// and https:// target URLs are allowed',
      undefined,
      ERROR_CODES.SSRF_BLOCKED
    );
  }

  if (parsed.username || parsed.password) {
    throw ApiError.badRequest(
      'Target URL must not include embedded credentials',
      undefined,
      ERROR_CODES.SSRF_BLOCKED
    );
  }

  const host = normalizeHostname(parsed.hostname);
  if (!host) {
    throw ApiError.badRequest('Target URL must include a valid hostname');
  }

  if (!allowPrivateTargets) {
    if (isRestrictedHostname(host)) {
      throw ApiError.badRequest(
        'Monitoring localhost or internal hostnames is disabled',
        undefined,
        ERROR_CODES.SSRF_BLOCKED
      );
    }

    if (net.isIP(host) && isPrivateOrReservedIp(host)) {
      throw ApiError.badRequest(
        'Monitoring private, loopback, or link-local IP addresses is disabled',
        undefined,
        ERROR_CODES.SSRF_BLOCKED
      );
    }
  }

  return parsed;
}

/**
 * Validates a target URL against SSRF rules, including DNS resolution when
 * ALLOW_PRIVATE_TARGETS is false so domain names resolving to private IPs are blocked.
 *
 * @param {string} rawUrl
 * @param {{
 *   allowPrivateTargets?: boolean,
 *   lookupFn?: typeof dns.promises.lookup,
 *   allowUnresolvedDns?: boolean
 * }} [options]
 * @returns {Promise<string>} Normalized URL string
 */
async function assertSafeTargetUrl(
  rawUrl,
  {
    allowPrivateTargets = env.allowPrivateTargets,
    lookupFn = dns.promises.lookup,
    allowUnresolvedDns = false,
  } = {}
) {
  const parsed = validateTargetUrlSync(rawUrl, { allowPrivateTargets });

  if (allowPrivateTargets) {
    return parsed.toString();
  }

  const host = normalizeHostname(parsed.hostname);
  if (net.isIP(host)) {
    return parsed.toString();
  }

  try {
    const records = await lookupFn(host, { all: true, verbatim: true });
    const list = Array.isArray(records) ? records : [records];

    if (list.length === 0) {
      throw ApiError.badRequest('Target hostname did not resolve to any IP address');
    }

    for (const record of list) {
      if (isPrivateOrReservedIp(record.address)) {
        throw ApiError.badRequest(
          'Target hostname resolves to a restricted private or local IP address',
          undefined,
          ERROR_CODES.SSRF_BLOCKED
        );
      }
    }
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }

    if (allowUnresolvedDns && (err?.code === 'ENOTFOUND' || err?.code === 'EAI_AGAIN')) {
      return parsed.toString();
    }

    throw err;
  }

  return parsed.toString();
}

module.exports = {
  normalizeHostname,
  isPrivateOrReservedIp,
  isRestrictedHostname,
  validateTargetUrlSync,
  assertSafeTargetUrl,
};
