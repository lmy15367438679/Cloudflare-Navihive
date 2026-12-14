/**
 * Worker 安全与请求基础工具：SSRF 防护、限流器、CORS、Cookie/Token 提取、缓存策略
 */

const BLOCKED_HOSTNAMES = ['localhost', '127.0.0.1', '0.0.0.0', '::1'];

const PRIVATE_PATTERNS = [
  /^10\./, // 10.0.0.0/8
  /^172\.(1[6-9]|2\d|3[01])\./, // 172.16.0.0/12
  /^192\.168\./, // 192.168.0.0/16
  /^169\.254\./, // 169.254.0.0/16 Link-local
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // 100.64.0.0/10 CGNAT
  /^0\./, // 0.0.0.0/8
  /^fe80:/i, // IPv6 link-local
  /^fc/i, // IPv6 unique local fc00::/7
  /^fd/i, // IPv6 unique local fd00::/8
  /^::1$/i, // IPv6 loopback
];

export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || BLOCKED_HOSTNAMES.includes(host)) return true;
  return PRIVATE_PATTERNS.some((pattern) => pattern.test(host));
}

/**
 * 带上限淘汰与自动过期清理的内存速率限制器
 */
export class SimpleRateLimiter {
  private requests: Map<string, { count: number; resetTime: number }> = new Map();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxEntries: number;

  constructor(maxRequests: number = 5, windowMinutes: number = 15, maxEntries: number = 1000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMinutes * 60 * 1000;
    this.maxEntries = maxEntries;
  }

  private pruneExpired(now: number): void {
    if (this.requests.size < this.maxEntries) return;
    for (const [key, value] of this.requests.entries()) {
      if (now > value.resetTime) {
        this.requests.delete(key);
      }
    }
    while (this.requests.size >= this.maxEntries) {
      const oldestKey = this.requests.keys().next().value;
      if (oldestKey === undefined) break;
      this.requests.delete(oldestKey);
    }
  }

  check(identifier: string): boolean {
    const now = Date.now();
    this.pruneExpired(now);

    const record = this.requests.get(identifier);
    if (record && now > record.resetTime) {
      this.requests.delete(identifier);
    }

    const current = this.requests.get(identifier) || {
      count: 0,
      resetTime: now + this.windowMs,
    };

    if (current.count >= this.maxRequests) {
      return false;
    }

    current.count++;
    this.requests.set(identifier, current);
    return true;
  }

  reset(identifier: string): void {
    this.requests.delete(identifier);
  }

  getRemaining(identifier: string): number {
    const record = this.requests.get(identifier);
    if (!record || Date.now() > record.resetTime) {
      return this.maxRequests;
    }
    return Math.max(0, this.maxRequests - record.count);
  }
}

export function isAllowedCorsOrigin(origin: string, requestUrl: URL): boolean {
  if (origin === requestUrl.origin) return true;
  try {
    const parsed = new URL(origin);
    if (
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      (requestUrl.hostname === 'localhost' || requestUrl.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function getCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin');
  const requestUrl = new URL(request.url);

  if (origin && isAllowedCorsOrigin(origin, requestUrl)) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
  }

  return {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

export function extractAuthToken(request: Request, allowBearer: boolean = true): string | null {
  const cookieHeader = request.headers.get('Cookie');
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const key = part.slice(0, idx).trim();
      if (key === 'auth_token') {
        const value = part.slice(idx + 1).trim();
        if (value) return value;
      }
    }
  }

  if (allowBearer) {
    const authHeader = request.headers.get('Authorization');
    if (authHeader) {
      const [authType, headerToken] = authHeader.split(' ');
      if (authType === 'Bearer' && headerToken) {
        return headerToken;
      }
    }
  }

  return null;
}

export function buildAuthCookie(token: string, maxAge: number, isHttps: boolean): string {
  const attrs = [
    `auth_token=${token}`,
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`,
    'Path=/',
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export function readCacheHeaders(isAuthenticated: boolean): Record<string, string> {
  return isAuthenticated
    ? { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' }
    : { 'Cache-Control': 'public, max-age=0, s-maxage=30', Vary: 'Cookie, Authorization' };
}

/**
 * SSRF 安全的远端拉取：手动跟踪最多 3 次重定向，每一跳都做公网地址校验
 */
export async function fetchUrlSafely(
  initialUrl: string,
  signal: AbortSignal,
  accept: string
): Promise<{ response: Response; finalUrl: string }> {
  const MAX_REDIRECTS = 3;
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = new URL(currentUrl);
    if (!['http:', 'https:'].includes(parsed.protocol) || isBlockedHost(parsed.hostname)) {
      throw new Error('BLOCKED_HOST');
    }

    const response = await fetch(currentUrl, {
      method: 'GET',
      signal,
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Navihive/1.2; +https://navihive.dev)',
        Accept: accept,
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('Location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error('TOO_MANY_REDIRECTS');
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return { response, finalUrl: currentUrl };
  }

  throw new Error('TOO_MANY_REDIRECTS');
}
