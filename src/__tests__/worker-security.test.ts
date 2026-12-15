import { describe, it, expect } from 'vitest';
import { SimpleRateLimiter, isBlockedHost } from '../../worker/security';
import { detectImageContentType } from '../../worker/utils';
import {
  normalizeExternalUrl,
  parsePositiveIntId,
  validateExportData,
  validateGroup,
  validateSite,
} from '../../worker/validators';

describe('worker security helpers', () => {
  it('blocks loopback, RFC1918, CGNAT, link-local, and IPv6 private hosts', () => {
    expect(isBlockedHost('localhost')).toBe(true);
    expect(isBlockedHost('127.0.0.1')).toBe(true);
    expect(isBlockedHost('10.2.3.4')).toBe(true);
    expect(isBlockedHost('172.16.0.1')).toBe(true);
    expect(isBlockedHost('192.168.0.10')).toBe(true);
    expect(isBlockedHost('169.254.169.254')).toBe(true);
    expect(isBlockedHost('100.64.0.1')).toBe(true);
    expect(isBlockedHost('[::1]')).toBe(true);
    expect(isBlockedHost('fe80::1')).toBe(true);
    expect(isBlockedHost('fd00::1')).toBe(true);
  });

  it('allows normal public domains and public IPs', () => {
    expect(isBlockedHost('github.com')).toBe(false);
    expect(isBlockedHost('1.1.1.1')).toBe(false);
    expect(isBlockedHost('8.8.8.8')).toBe(false);
  });

  it('enforces rate limiting and supports reset + bounded memory', () => {
    const limiter = new SimpleRateLimiter(2, 15, 3);
    expect(limiter.check('1.1.1.1')).toBe(true);
    expect(limiter.check('1.1.1.1')).toBe(true);
    expect(limiter.check('1.1.1.1')).toBe(false);
    expect(limiter.getRemaining('1.1.1.1')).toBe(0);

    limiter.reset('1.1.1.1');
    expect(limiter.check('1.1.1.1')).toBe(true);

    // 超过 maxEntries 时不会抛错且能继续工作
    expect(limiter.check('2.2.2.2')).toBe(true);
    expect(limiter.check('3.3.3.3')).toBe(true);
    expect(limiter.check('4.4.4.4')).toBe(true);
  });
});

describe('worker validators', () => {
  it('parses strictly positive integer IDs', () => {
    expect(parsePositiveIntId('42')).toBe(42);
    expect(parsePositiveIntId('0')).toBeNull();
    expect(parsePositiveIntId('-1')).toBeNull();
    expect(parsePositiveIntId('12abc')).toBeNull();
    expect(parsePositiveIntId(undefined)).toBeNull();
  });

  it('normalizes external URLs and rejects javascript schemes', () => {
    expect(normalizeExternalUrl('github.com')).toBe('https://github.com');
    expect(normalizeExternalUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(normalizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeExternalUrl('data:image/png;base64,AA==', true)).toBe(
      'data:image/png;base64,AA=='
    );
    expect(normalizeExternalUrl('data:text/html,hi', true)).toBeNull();
  });

  it('validates groups, sites, and export payloads', () => {
    expect(validateGroup({ name: '  工具  ', order_num: 0 }).sanitizedData?.name).toBe('工具');
    expect(validateGroup({ name: '   ', order_num: 0 }).valid).toBe(false);

    const validSite = validateSite({
      group_id: 1,
      name: 'GitHub',
      url: 'github.com',
      order_num: 0,
    });
    expect(validSite.valid).toBe(true);
    expect(validSite.sanitizedData?.url).toBe('https://github.com');

    const badExport = validateExportData({ groups: [], sites: [] });
    expect(badExport.valid).toBe(false);

    const goodExport = validateExportData({
      version: '1.0',
      exportDate: '2026-01-01T00:00:00.000Z',
      groups: [{ id: 1, name: 'G', order_num: 0 }],
      sites: [{ group_id: 1, name: 'S', url: 'https://example.com', order_num: 0 }],
      configs: {},
    });
    expect(goodExport.valid).toBe(true);

    const emojiSite = validateSite({
      group_id: 1,
      name: 'AI Bot',
      url: 'https://example.com',
      icon: 'emoji:🤖',
      order_num: 0,
    });
    expect(emojiSite.valid).toBe(true);
    expect(emojiSite.sanitizedData?.icon).toBe('emoji:🤖');

    const groupWithIcon = validateGroup({
      name: 'AI 工具',
      icon: '  🤖  ',
      order_num: 0,
    });
    expect(groupWithIcon.valid).toBe(true);
    expect(groupWithIcon.sanitizedData?.icon).toBe('🤖');

    const groupLongIcon = validateGroup({
      name: 'Long',
      icon: '12345678901234567890',
      order_num: 0,
    });
    expect(groupLongIcon.valid).toBe(true);
    expect(groupLongIcon.sanitizedData?.icon?.length).toBe(16);

    const lanSite = validateSite({
      group_id: 1,
      name: 'NAS',
      url: 'https://nas.example.com',
      internal_url: 'http://192.168.1.10:8080',
      order_num: 0,
    });
    expect(lanSite.valid).toBe(true);
    expect(lanSite.sanitizedData?.internal_url).toBe('http://192.168.1.10:8080');

    const badInternalSite = validateSite({
      group_id: 1,
      name: 'Bad',
      url: 'https://example.com',
      internal_url: 'javascript:alert(1)',
      order_num: 0,
    });
    expect(badInternalSite.valid).toBe(false);
  });

  it('detects image content types by magic bytes when upstream sends octet-stream', () => {
    expect(
      detectImageContentType('application/octet-stream', new Uint8Array([0x89, 0x50, 0x4e, 0x47]))
    ).toBe('image/png');
    expect(
      detectImageContentType('application/octet-stream', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))
    ).toBe('image/jpeg');
    expect(
      detectImageContentType('application/octet-stream', new Uint8Array([0x47, 0x49, 0x46, 0x38]))
    ).toBe('image/gif');
    expect(
      detectImageContentType(
        'application/octet-stream',
        new TextEncoder().encode('RIFF\x00\x00\x00\x00WEBP')
      )
    ).toBe('image/webp');
    expect(
      detectImageContentType('application/octet-stream', new Uint8Array([0x00, 0x00, 0x01, 0x00]))
    ).toBe('image/x-icon');
    expect(
      detectImageContentType(
        'text/plain',
        new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')
      )
    ).toBe('image/svg+xml');
    expect(detectImageContentType('image/png', new Uint8Array([]))).toBeNull();
    expect(
      detectImageContentType('text/html', new TextEncoder().encode('<html><body>404</body></html>'))
    ).toBeNull();
  });
});
