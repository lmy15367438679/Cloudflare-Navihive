import { describe, it, expect } from 'vitest';
import {
  buildIconCandidates,
  extractDomain,
  findDuplicateSites,
  getAvatarHue,
  getCompactDisplayDomain,
  getDisplayDomain,
  getEffectiveSiteUrl,
  getEmojiIconText,
  getIconProxyUrl,
  isEmojiIcon,
  isSecureIconUrl,
  isSecureUrl,
  normalizeUrlForDedup,
  sanitizeCSS,
} from '../utils/url';

describe('url utilities', () => {
  it('validates secure external URLs and rejects private/unsafe protocols', () => {
    expect(isSecureUrl('https://github.com/cloudflare')).toBe(true);
    expect(isSecureUrl('data:image/png;base64,abc')).toBe(true);
    expect(isSecureUrl('http://example.com')).toBe(false);
    expect(isSecureUrl('javascript:alert(1)')).toBe(false);
    expect(isSecureUrl('https://localhost:3000')).toBe(false);
    expect(isSecureUrl('https://127.0.0.1/admin')).toBe(false);
    expect(isSecureUrl('https://192.168.1.1/')).toBe(false);
    expect(isSecureUrl('https://10.0.0.1/')).toBe(false);
    expect(isSecureUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
  });

  it('extracts and formats display domains cleanly', () => {
    expect(extractDomain('https://www.github.com/user/repo')).toBe('www.github.com');
    expect(extractDomain('docs.cloudflare.com/workers')).toBe('docs.cloudflare.com');
    expect(getDisplayDomain('https://www.github.com/user/repo')).toBe('github.com');
    expect(getDisplayDomain('https://developers.cloudflare.com')).toBe('developers.cloudflare.com');
  });

  it('proxies remote icons while preserving local and data URIs', () => {
    expect(getIconProxyUrl('')).toBe('');
    expect(getIconProxyUrl('/vite.svg')).toBe('/vite.svg');
    expect(getIconProxyUrl('data:image/svg+xml;base64,AA==')).toBe(
      'data:image/svg+xml;base64,AA=='
    );
    expect(getIconProxyUrl('https://example.com/favicon.ico')).toBe(
      '/api/icon?url=https%3A%2F%2Fexample.com%2Ffavicon.ico'
    );
  });

  it('produces deterministic avatar hues for the same seed', () => {
    const a = getAvatarHue('github.com');
    const b = getAvatarHue('github.com');
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(360);
  });

  it('sanitizes dangerous CSS directives and scripts', () => {
    const dirty = `
      /* comment */
      @import url("https://evil.com/x.css");
      body { background: url("javascript:alert(1)"); }
      .ok { background: url("https://cdn.example.com/bg.png"); color: red; }
    `;
    const clean = sanitizeCSS(dirty);
    expect(clean).not.toContain('@import');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('https://cdn.example.com/bg.png');
  });

  it('recognizes emoji icons and treats them as secure without proxying', () => {
    expect(isEmojiIcon('emoji:🤖')).toBe(true);
    expect(isEmojiIcon('🤖')).toBe(true);
    expect(isEmojiIcon('emoji:  ')).toBe(false);
    expect(isEmojiIcon('https://example.com/icon.png')).toBe(false);
    expect(isEmojiIcon('/favicon.svg')).toBe(false);
    expect(getEmojiIconText('emoji:🚀')).toBe('🚀');
    expect(isSecureIconUrl('emoji:🤖')).toBe(true);
    expect(getIconProxyUrl('emoji:🤖')).toBe('');
  });

  it('builds deduplicated icon candidates and skips external APIs for local hosts', () => {
    const publicCandidates = buildIconCandidates(
      'https://custom.example.com/icon.png',
      'https://github.com/openai'
    );
    expect(publicCandidates[0]).toBe('https://custom.example.com/icon.png');
    expect(publicCandidates).toContain('https://icons.duckduckgo.com/ip3/github.com.ico');
    expect(publicCandidates).toContain('https://github.com/favicon.ico');
    expect(new Set(publicCandidates).size).toBe(publicCandidates.length);

    expect(buildIconCandidates('emoji:🤖', 'https://github.com')).toEqual([]);
    expect(buildIconCandidates('', 'http://192.168.1.10:8080')).toEqual([]);
    expect(buildIconCandidates('', 'http://nas.local/app')).toEqual([]);
  });

  it('condenses UUID-like subdomains while keeping normal subdomains', () => {
    expect(
      getCompactDisplayDomain('https://01a03d98-4657-4abc-9def-1234567890ab.example.com')
    ).toBe('example.com');
    expect(getCompactDisplayDomain('https://developers.cloudflare.com')).toBe(
      'developers.cloudflare.com'
    );
  });

  it('normalizes URLs for deduplication and resolves LAN vs external URLs', () => {
    expect(normalizeUrlForDedup('https://www.GitHub.com/user/')).toBe('github.com/user');
    expect(normalizeUrlForDedup('http://github.com/user#readme')).toBe('github.com/user');

    const dups = findDuplicateSites([
      { id: 1, url: 'https://github.com/' },
      { id: 2, url: 'http://www.github.com' },
      { id: 3, url: 'https://cloudflare.com' },
    ]);
    expect(dups).toHaveLength(1);
    expect(dups[0]?.sites.map((s) => s.id)).toEqual([1, 2]);

    expect(
      getEffectiveSiteUrl(
        { url: 'https://nas.example.com', internal_url: 'http://192.168.1.10:5000' },
        'internal'
      )
    ).toBe('http://192.168.1.10:5000');
    expect(
      getEffectiveSiteUrl(
        { url: 'https://nas.example.com', internal_url: 'http://192.168.1.10:5000' },
        'external'
      )
    ).toBe('https://nas.example.com');
    expect(getEffectiveSiteUrl({ url: 'https://github.com', internal_url: '' }, 'internal')).toBe(
      'https://github.com'
    );
  });
});
