import { lookup } from 'node:dns/promises';
import net from 'node:net';
import { AppError } from '@/lib/api/errors';

export const DEFAULT_FETCH_TIMEOUT_MS = 15_000;
export const MAX_REMOTE_BOOK_BYTES = 104_857_600; // 100 MB
const MAX_REDIRECT_HOPS = 5;

export interface LookupRecord {
  address: string;
  family: number;
}

export type DnsLookupFn = (hostname: string) => Promise<LookupRecord[]>;

const defaultDnsLookup: DnsLookupFn = async (hostname) => {
  const results = await lookup(hostname, { all: true, verbatim: true });
  return results.map((r) => ({ address: r.address, family: r.family }));
};

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) {
    return null;
  }
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) {
      return null;
    }
    const num = Number(part);
    if (num < 0 || num > 255) {
      return null;
    }
    value = (value << 8) | num;
  }
  return value >>> 0;
}

function isIpv4InCidr(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isDisallowedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);

  if (version === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;

    return (
      isIpv4InCidr(ipInt, '0.0.0.0', 8) || // "This" network
      isIpv4InCidr(ipInt, '10.0.0.0', 8) || // RFC1918
      isIpv4InCidr(ipInt, '100.64.0.0', 10) || // Carrier-Grade NAT (RFC6598)
      isIpv4InCidr(ipInt, '127.0.0.0', 8) || // Loopback
      isIpv4InCidr(ipInt, '169.254.0.0', 16) || // Link-local / Cloud metadata
      isIpv4InCidr(ipInt, '172.16.0.0', 12) || // RFC1918
      isIpv4InCidr(ipInt, '192.0.0.0', 24) || // IETF protocol assignments
      isIpv4InCidr(ipInt, '192.0.2.0', 24) || // TEST-NET-1
      isIpv4InCidr(ipInt, '192.168.0.0', 16) || // RFC1918
      isIpv4InCidr(ipInt, '198.18.0.0', 15) || // Benchmarking
      isIpv4InCidr(ipInt, '198.51.100.0', 24) || // TEST-NET-2
      isIpv4InCidr(ipInt, '203.0.113.0', 24) || // TEST-NET-3
      isIpv4InCidr(ipInt, '224.0.0.0', 4) || // Multicast
      isIpv4InCidr(ipInt, '240.0.0.0', 4) // Reserved / Broadcast
    );
  }

  if (version === 6) {
    // Strip optional zone index (e.g. fe80::1%eth0)
    const noZone = ip.split('%')[0];

    // Check IPv4-mapped IPv6 addresses such as ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (noZone.startsWith('::ffff:')) {
      const mapped = noZone.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isDisallowedIpAddress(mapped);
      }
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isDisallowedIpAddress(ipv4);
        }
      }
    }

    if (noZone === '::' || noZone === '::1') {
      return true;
    }

    const firstHextet = noZone.split(':')[0] || '0';
    const firstWord = parseInt(firstHextet, 16);
    if (Number.isNaN(firstWord)) {
      return true;
    }

    // fc00::/7 (Unique Local Addresses)
    if ((firstWord & 0xfe00) === 0xfc00) {
      return true;
    }
    // fe80::/10 (Link-local)
    if ((firstWord & 0xffc0) === 0xfe80) {
      return true;
    }
    // ff00::/8 (Multicast)
    if ((firstWord & 0xff00) === 0xff00) {
      return true;
    }

    return false;
  }

  // Unrecognized IP format -> deny by default
  return true;
}

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }
  return false;
}

/**
 * Validates that a remote URL uses http/https and does not resolve to private,
 * loopback, link-local, or cloud metadata addresses.
 */
export async function assertSafeExternalUrl(
  rawUrl: string,
  lookupFn: DnsLookupFn = defaultDnsLookup
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError('SSRF_BLOCKED', 'Invalid external URL.', 400, {
      field: 'url',
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError(
      'SSRF_BLOCKED',
      `Disallowed URL protocol "${parsed.protocol}". Only http and https are permitted.`,
      400,
      { field: 'url' }
    );
  }

  const rawHost = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isDisallowedHostname(rawHost)) {
    throw new AppError(
      'SSRF_BLOCKED',
      'External URL points to a disallowed local or internal hostname.',
      400,
      { field: 'url' }
    );
  }

  if (net.isIP(rawHost) !== 0) {
    if (isDisallowedIpAddress(rawHost)) {
      throw new AppError(
        'SSRF_BLOCKED',
        'External URL resolves to a disallowed private network address.',
        400,
        { field: 'url' }
      );
    }
    return parsed;
  }

  let records: LookupRecord[];
  try {
    records = await lookupFn(rawHost);
  } catch {
    throw new AppError(
      'SSRF_BLOCKED',
      'Unable to resolve external hostname safely.',
      400,
      { field: 'url' }
    );
  }

  if (!records || records.length === 0) {
    throw new AppError(
      'SSRF_BLOCKED',
      'External hostname did not resolve to any IP address.',
      400,
      { field: 'url' }
    );
  }

  for (const record of records) {
    if (isDisallowedIpAddress(record.address)) {
      throw new AppError(
        'SSRF_BLOCKED',
        'External URL resolves to a disallowed private network address.',
        400,
        { field: 'url' }
      );
    }
  }

  return parsed;
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  headers?: Record<string, string>;
  fetchFn?: typeof fetch;
  lookupFn?: DnsLookupFn;
}

/**
 * Fetches an external URL while validating the initial target and every HTTP
 * redirect hop against SSRF rules.
 */
export async function safeFetch(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<{ response: Response; finalUrl: string }> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? fetch;
  const lookupFn = options.lookupFn ?? defaultDnsLookup;

  let currentUrl = rawUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
      const validated = await assertSafeExternalUrl(currentUrl, lookupFn);
      const response = await fetchFn(validated.toString(), {
        method: 'GET',
        headers: {
          'User-Agent': 'ebooks-reader/0.1 (+https://github.com/choonda/ebooks-reader)',
          ...(options.headers ?? {}),
        },
        redirect: 'manual',
        signal: controller.signal,
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        if (hop === MAX_REDIRECT_HOPS) {
          throw new AppError('UPSTREAM_ERROR', 'Too many redirects while fetching external resource.', 502);
        }
        const nextLocation = response.headers.get('location')!;
        currentUrl = new URL(nextLocation, validated).toString();
        continue;
      }

      return { response, finalUrl: validated.toString() };
    }

    throw new AppError('UPSTREAM_ERROR', 'Failed to resolve external resource.', 502);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError('UPSTREAM_ERROR', 'External request timed out after 15 seconds.', 502);
    }
    throw new AppError(
      'UPSTREAM_ERROR',
      err instanceof Error ? err.message : 'External request failed.',
      502
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Streams an HTTP response body into a Buffer while strictly enforcing a byte cap.
 */
export async function readResponseWithSizeLimit(
  response: Response,
  maxBytes: number = MAX_REMOTE_BOOK_BYTES
): Promise<Buffer> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (!Number.isNaN(declared) && declared > maxBytes) {
      throw new AppError(
        'FILE_TOO_LARGE',
        `Remote file exceeds the maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
        400
      );
    }
  }

  if (!response.body) {
    const arr = await response.arrayBuffer();
    if (arr.byteLength > maxBytes) {
      throw new AppError('FILE_TOO_LARGE', 'Remote file exceeds the 100 MB size limit.', 400);
    }
    return Buffer.from(arr);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new AppError(
          'FILE_TOO_LARGE',
          `Remote file exceeds the maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
          400
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, totalBytes);
}
