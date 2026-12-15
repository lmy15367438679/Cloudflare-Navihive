/**
 * Worker 响应构建、结构化日志、链接检测与网页元信息提取
 */
import type { LinkCheckResult, SiteMetadata } from '../src/API/http';
import { fetchUrlSafely, getCorsHeaders, isBlockedHost } from './security';

export interface LogData {
  timestamp?: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  errorId?: string;
  path?: string;
  method?: string;
  details?: unknown;
}

export function log(data: LogData): void {
  console.log(
    JSON.stringify({
      ...data,
      timestamp: data.timestamp || new Date().toISOString(),
    })
  );
}

export function createJsonResponse(
  data: unknown,
  request: Request,
  options: ResponseInit = {}
): Response {
  const corsHeaders = getCorsHeaders(request);
  const extraHeaders = (options.headers as Record<string, string>) || {};
  const mergedVary = [corsHeaders.Vary, extraHeaders.Vary].filter(Boolean).join(', ');

  return Response.json(data, {
    ...options,
    headers: {
      ...corsHeaders,
      ...extraHeaders,
      ...(mergedVary ? { Vary: mergedVary } : {}),
    },
  });
}

export function createResponse(
  body: string | null,
  request: Request,
  options: ResponseInit = {}
): Response {
  const corsHeaders = getCorsHeaders(request);
  return new Response(body, {
    ...options,
    headers: {
      ...corsHeaders,
      ...(options.headers as Record<string, string>),
    },
  });
}

export function createErrorResponse(error: unknown, request: Request, context?: string): Response {
  const errorId = crypto.randomUUID();
  const url = new URL(request.url);

  log({
    timestamp: new Date().toISOString(),
    level: 'error',
    message: error instanceof Error ? error.message : '未知错误',
    errorId,
    path: url.pathname,
    method: request.method,
    details:
      error instanceof Error
        ? {
            name: error.name,
            stack: error.stack,
          }
        : error,
  });

  return createJsonResponse(
    {
      success: false,
      message: context ? `${context}失败` : '处理请求时发生错误',
      errorId,
    },
    request,
    { status: 500 }
  );
}

/**
 * 并发检测链接可用性（限制并发数 + SSRF 防护）
 */
export async function checkLinksConcurrent(
  urls: string[],
  concurrency: number = 5
): Promise<LinkCheckResult[]> {
  const results: LinkCheckResult[] = [];
  const queue = [...urls];

  async function worker(): Promise<void> {
    while (queue.length > 0) {
      const url = queue.shift();
      if (!url) continue;

      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        results.push({ url, status: 'error', error: '无效的 URL 格式' });
        continue;
      }
      if (!['http:', 'https:'].includes(parsed.protocol) || isBlockedHost(parsed.hostname)) {
        results.push({ url, status: 'error', error: '不允许检测本地或内网地址' });
        continue;
      }

      const startTime = Date.now();
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        const response = await fetch(url, {
          method: 'HEAD',
          signal: controller.signal,
          redirect: 'manual',
        });

        clearTimeout(timeoutId);
        const duration = Date.now() - startTime;

        if (response.status >= 200 && response.status < 300) {
          results.push({ url, status: 'ok', statusCode: response.status, duration });
        } else if (response.status >= 300 && response.status < 400) {
          results.push({ url, status: 'redirect', statusCode: response.status, duration });
        } else {
          results.push({ url, status: 'error', statusCode: response.status, duration });
        }
      } catch (error: unknown) {
        const err = error as Partial<Error>;
        const duration = Date.now() - startTime;
        if (err.name === 'AbortError') {
          results.push({ url, status: 'timeout', error: '请求超时', duration });
        } else {
          results.push({ url, status: 'error', error: err.message || '未知错误', duration });
        }
      }
    }
  }

  const workers = Array(concurrency)
    .fill(null)
    .map(() => worker());
  await Promise.all(workers);

  return results;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]*\\b${attrName}\\s*=\\s*["']${escaped}["'][^>]*\\bcontent\\s*=\\s*["']([^"']*)["'][^>]*>`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]*\\bcontent\\s*=\\s*["']([^"']*)["'][^>]*\\b${attrName}\\s*=\\s*["']${escaped}["'][^>]*>`,
    'i'
  );
  const match = html.match(patternA) || html.match(patternB);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

function extractFaviconHref(html: string, baseUrl: string): string {
  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  let fallbackHref = '';
  for (const tag of linkTags) {
    const relMatch = tag.match(/\brel\s*=\s*["']([^"']+)["']/i);
    if (!relMatch?.[1] || !/\bicon\b/i.test(relMatch[1])) continue;
    const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch?.[1]) continue;
    const href = hrefMatch[1].trim();
    if (!href || href.startsWith('data:')) continue;
    try {
      const resolved = new URL(href, baseUrl).toString();
      if (/apple-touch-icon|svg/i.test(relMatch[1]) || /\.svg(\?|$)/i.test(resolved)) {
        return resolved;
      }
      if (!fallbackHref) fallbackHref = resolved;
    } catch {
      // 忽略非法相对链接
    }
  }
  return fallbackHref;
}

export function detectImageContentType(rawContentType: string, bytes: Uint8Array): string | null {
  const ct = (rawContentType.split(';')[0] || '').trim().toLowerCase();
  if (bytes.byteLength === 0) return null;
  if (ct.startsWith('image/')) return ct;
  if (ct.startsWith('text/html') || ct === 'application/json') return null;

  // PNG: 89 50 4E 47
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: GIF8
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // ICO / CUR: 00 00 01 00 or 00 00 02 00
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    (bytes[2] === 0x01 || bytes[2] === 0x02) &&
    bytes[3] === 0x00
  ) {
    return 'image/x-icon';
  }
  // SVG: <svg or <?xml ... <svg
  const headText = new TextDecoder()
    .decode(bytes.subarray(0, 512))
    .replace(/^\uFEFF/, '')
    .trimStart()
    .toLowerCase();
  if (headText.startsWith('<svg') || (headText.startsWith('<?xml') && headText.includes('<svg'))) {
    return 'image/svg+xml';
  }

  return null;
}

/**
 * 解析目标网页的标题、描述和图标（带 5s 超时、256KB 截断和 SSRF 防护）
 */
export async function fetchPageMetadata(targetUrl: string): Promise<SiteMetadata> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const { response, finalUrl } = await fetchUrlSafely(
      targetUrl,
      controller.signal,
      'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1'
    );
    clearTimeout(timeoutId);

    const domain = new URL(finalUrl).hostname;
    const defaultIcon = `https://www.faviconextractor.com/favicon/${domain}?larger=true`;

    if (!response.ok) {
      return { title: domain.replace(/^www\./i, ''), description: '', icon: defaultIcon };
    }

    // 仅读取前 256KB 的 HTML（足够覆盖完整 <head>）
    const reader = response.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder();
      let received = 0;
      const MAX_BYTES = 256 * 1024;
      while (received < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        received += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (/<\/head>/i.test(html)) {
          void reader.cancel();
          break;
        }
      }
      html += decoder.decode();
    } else {
      html = (await response.text()).slice(0, 256 * 1024);
    }

    const headMatch = html.match(/<head[\s\S]*?<\/head>/i);
    const head = headMatch ? headMatch[0] : html.slice(0, 40000);

    const titleMatch = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const rawTitle =
      (titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : '') ||
      extractMetaContent(head, 'property', 'og:title') ||
      extractMetaContent(head, 'name', 'twitter:title') ||
      domain.replace(/^www\./i, '');

    const description =
      extractMetaContent(head, 'name', 'description') ||
      extractMetaContent(head, 'property', 'og:description') ||
      extractMetaContent(head, 'name', 'twitter:description') ||
      '';

    const icon = extractFaviconHref(head, finalUrl) || defaultIcon;

    return {
      title: rawTitle.slice(0, 100),
      description: description.slice(0, 300),
      icon,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
