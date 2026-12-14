import { describe, it, expect } from 'vitest';
import {
  extractDomain,
  getAvatarHue,
  getDisplayDomain,
  getIconProxyUrl,
  isSecureUrl,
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
});
