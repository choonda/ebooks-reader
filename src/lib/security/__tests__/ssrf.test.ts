import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@/lib/api/errors';
import {
  assertSafeExternalUrl,
  isDisallowedIpAddress,
  readResponseWithSizeLimit,
  safeFetch,
  type DnsLookupFn,
} from '@/lib/security/ssrf';

async function expectSsrfBlocked(url: string, lookupFn?: DnsLookupFn) {
  try {
    await assertSafeExternalUrl(url, lookupFn);
    expect.unreachable(`Expected SSRF_BLOCKED for ${url}`);
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    const appErr = err as AppError;
    expect(appErr.status).toBe(400);
    expect(appErr.code).toBe('SSRF_BLOCKED');
  }
}

describe('SSRF URL & DNS validator (TC-SEC-01)', () => {
  it('blocks loopback, RFC1918, link-local metadata, CGNAT, and non-HTTP schemes', async () => {
    const blockedUrls = [
      'http://127.0.0.1/opds',
      'http://127.0.0.1:8080/feed.xml',
      'http://localhost/opds',
      'http://sub.localhost/feed',
      'http://[::1]/opds',
      'http://169.254.169.254/latest/meta-data/',
      'http://192.168.1.5/feed',
      'http://10.0.0.12/calibre',
      'http://172.16.4.1/opds',
      'http://100.64.0.5/feed',
      'http://[::ffff:127.0.0.1]/opds',
      'http://[fe80::1]/opds',
      'http://[fc00::1]/opds',
      'file:///etc/passwd',
      'ftp://example.com/book.epub',
      'javascript:alert(1)',
    ];

    for (const url of blockedUrls) {
      await expectSsrfBlocked(url);
    }
  });

  it('blocks public-looking hostnames whose DNS resolves to private IPs', async () => {
    const fakeLookup: DnsLookupFn = async () => [
      { address: '192.168.0.10', family: 4 },
    ];
    await expectSsrfBlocked('https://rebind.example.com/opds', fakeLookup);
  });

  it('allows public http/https URLs whose DNS resolves strictly to public IPs', async () => {
    const publicLookup: DnsLookupFn = async () => [
      { address: '93.184.216.34', family: 4 },
    ];
    const parsed = await assertSafeExternalUrl(
      'https://standardebooks.org/feeds/opds',
      publicLookup
    );
    expect(parsed.hostname).toBe('standardebooks.org');
    expect(isDisallowedIpAddress('93.184.216.34')).toBe(false);
    expect(isDisallowedIpAddress('2606:2800:220:1:248:1893:25c8:1946')).toBe(false);
  });

  it('blocks HTTP redirects pointing to private metadata endpoints', async () => {
    const publicLookup: DnsLookupFn = async () => [
      { address: '93.184.216.34', family: 4 },
    ];
    const mockFetch = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data/' },
      })
    );

    await expect(
      safeFetch('https://public.example.com/book.epub', {
        fetchFn: mockFetch as unknown as typeof fetch,
        lookupFn: publicLookup,
      })
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED', status: 400 });
  });

  it('rejects oversized remote streams via FILE_TOO_LARGE', async () => {
    const oversizedResponse = new Response(new Uint8Array(2048), {
      status: 200,
      headers: { 'content-length': '2048' },
    });

    await expect(
      readResponseWithSizeLimit(oversizedResponse, 1024)
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', status: 400 });
  });
});
