/**
 * URL 安全验证和处理工具
 */

/**
 * 验证 URL 是否安全，防止 SSRF 攻击
 */
export function isSecureUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;

  try {
    const parsed = new URL(url);

    // 只允许 https 和 data 协议
    if (!['https:', 'data:'].includes(parsed.protocol)) {
      console.warn(`不安全的协议: ${parsed.protocol}`);
      return false;
    }

    // 对于 data URLs，只允许图片
    if (parsed.protocol === 'data:') {
      if (!parsed.href.startsWith('data:image/')) {
        console.warn('Data URL 必须是图片类型');
        return false;
      }
      return true;
    }

    // 对于 https URLs，检查主机名
    const hostname = parsed.hostname.toLowerCase();

    // 禁止访问本地地址
    const BLOCKED_HOSTNAMES = ['localhost', '127.0.0.1', '0.0.0.0', '::1'];

    if (BLOCKED_HOSTNAMES.includes(hostname)) {
      console.warn(`禁止访问本地地址: ${hostname}`);
      return false;
    }

    // 禁止访问私有 IP 范围
    const PRIVATE_IP_PATTERNS = [
      /^10\./, // 10.0.0.0/8
      /^172\.(1[6-9]|2[0-9]|3[01])\./, // 172.16.0.0/12
      /^192\.168\./, // 192.168.0.0/16
      /^169\.254\./, // 169.254.0.0/16 (Link-local)
      /^fe80:/i, // IPv6 link-local
      /^fc00:/i, // IPv6 unique local
    ];

    if (PRIVATE_IP_PATTERNS.some((pattern) => pattern.test(hostname))) {
      console.warn(`禁止访问私有 IP 地址: ${hostname}`);
      return false;
    }

    return true;
  } catch (error) {
    console.error('URL 验证失败:', error);
    return false;
  }
}

/**
 * 判断图标字段是否为 Emoji（支持 `emoji:🤖` 前缀或 1-8 字符纯 Emoji）
 */
export function isEmojiIcon(icon?: string): boolean {
  if (!icon || typeof icon !== 'string') return false;
  const trimmed = icon.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('emoji:')) {
    return trimmed.slice('emoji:'.length).trim().length > 0;
  }
  if (
    trimmed.length <= 8 &&
    !/^(https?:\/\/|data:|\/)/i.test(trimmed) &&
    !trimmed.includes('.') &&
    !trimmed.includes('/')
  ) {
    return true;
  }
  return false;
}

/**
 * 提取 Emoji 文本内容（去除 emoji: 前缀）
 */
export function getEmojiIconText(icon: string): string {
  const trimmed = icon.trim();
  return trimmed.startsWith('emoji:') ? trimmed.slice('emoji:'.length).trim() : trimmed;
}

/**
 * 验证图标 URL（支持更多来源与 Emoji）
 */
export function isSecureIconUrl(url: string): boolean {
  if (!url) return true; // 空图标是允许的

  if (isEmojiIcon(url)) {
    return true;
  }

  // 图标可以是相对路径
  if (url.startsWith('/')) {
    return true;
  }

  return isSecureUrl(url);
}

/**
 * 从 URL 中提取域名
 */
export function extractDomain(url: string): string | null {
  if (!url) return null;

  try {
    let fullUrl = url;
    if (!/^https?:\/\//i.test(url)) {
      fullUrl = 'http://' + url;
    }
    const parsedUrl = new URL(fullUrl);
    return parsedUrl.hostname;
  } catch {
    const match = url.match(/^(?:https?:\/\/)?(?:[^@\n]+@)?(?:www\.)?([^:/\n?]+)/im);
    return match && match[1] ? match[1] : url;
  }
}

/**
 * 返回用于卡片副标的精简域名（自动去除 www.）
 */
export function getDisplayDomain(url: string): string {
  const domain = extractDomain(url);
  if (!domain) return '';
  return domain.replace(/^www\./i, '');
}

/**
 * 判断是否为内网 / 本地域名或 IP（避免向外网 Favicon API 发送无效请求）
 */
export function isPrivateOrLocalDomain(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host)) return true;
  if (
    host.endsWith('.local') ||
    host.endsWith('.lan') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  if (
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host.includes(':') ||
    /^10\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
  ) {
    return true;
  }
  return false;
}

const DEFAULT_ICON_API_TEMPLATE = 'https://www.faviconextractor.com/favicon/{domain}?larger=true';

/**
 * 生成按优先级排序、去重后的站点图标候选 URL 列表（支持多源 Favicon 兜底）
 */
export function buildIconCandidates(
  siteIcon: string | undefined,
  siteUrl: string,
  iconApi?: string
): string[] {
  if (isEmojiIcon(siteIcon)) return [];

  const candidates: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (raw?: string) => {
    const val = raw?.trim();
    if (!val || seen.has(val)) return;
    seen.add(val);
    candidates.push(val);
  };

  pushUnique(siteIcon);

  const domain = extractDomain(siteUrl);
  if (domain && !isPrivateOrLocalDomain(domain)) {
    const template = iconApi || DEFAULT_ICON_API_TEMPLATE;
    pushUnique(template.replace('{domain}', domain));
    pushUnique(`https://icons.duckduckgo.com/ip3/${domain}.ico`);
    pushUnique(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`);
    pushUnique(`https://${domain}/favicon.ico`);
  }

  return candidates;
}

/**
 * 压缩过长的随机子域名（如 UUID 子域 01a03d98-4657-...example.com -> example.com）
 */
export function getCompactDisplayDomain(url: string): string {
  const domain = getDisplayDomain(url);
  if (!domain) return '';
  const parts = domain.split('.');
  if (
    parts.length >= 3 &&
    parts[0] &&
    (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(parts[0]) || /^[0-9a-f]{16,}$/i.test(parts[0]))
  ) {
    return parts.slice(1).join('.');
  }
  return domain;
}

const AVATAR_HUES = [18, 36, 152, 198, 224, 266, 326, 4] as const;

/**
 * 根据域名或站点名生成稳定的柔和徽章色（HSL 变量），让无图标站点更具辨识度
 */
export function getAvatarHue(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % AVATAR_HUES.length;
  return AVATAR_HUES[index] ?? 18;
}

/**
 * 将远程图标 URL 转为 CF 边缘缓存代理 URL（/api/icon）
 * - data: / 相对路径原样返回（不代理）
 * - 非法 URL 原样返回（交给 img onError 回退字母图标）
 */
export function getIconProxyUrl(icon: string): string {
  if (!icon || isEmojiIcon(icon)) return '';
  if (icon.startsWith('data:') || icon.startsWith('/')) return icon;
  try {
    const parsed = new URL(icon);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return icon;
  } catch {
    return icon;
  }
  return `/api/icon?url=${encodeURIComponent(icon)}`;
}

/**
 * 清理 CSS，防止 XSS 攻击
 */
export function sanitizeCSS(css: string): string {
  if (!css || typeof css !== 'string') return '';

  // 1. 移除所有注释
  let sanitized = css.replace(/\/\*[\s\S]*?\*\//g, '');

  // 2. 移除危险的 CSS 值
  const DANGEROUS_PATTERNS = [
    /javascript:/gi,
    /data:text\/html/gi,
    /vbscript:/gi,
    /@import/gi,
    /expression\s*\(/gi,
    /-moz-binding/gi,
    /behavior\s*:/gi,
    /<\s*script/gi,
    /<\s*iframe/gi,
    /on\w+\s*=/gi, // 移除事件处理器
  ];

  DANGEROUS_PATTERNS.forEach((pattern) => {
    sanitized = sanitized.replace(pattern, '');
  });

  // 3. 清理 url() 中的危险内容
  sanitized = sanitized.replace(/url\s*\(\s*(['"]?)(.*?)\1\s*\)/gi, (_match, quote, url) => {
    // 移除空格
    const trimmedUrl = url.trim();

    // 只允许 https:, data:image/, 相对路径
    if (
      trimmedUrl.startsWith('https://') ||
      trimmedUrl.startsWith('data:image/') ||
      trimmedUrl.startsWith('/')
    ) {
      return `url(${quote}${trimmedUrl}${quote})`;
    }
    return ''; // 移除不安全的 URL
  });

  // 4. 限制 CSS 长度
  const MAX_CSS_LENGTH = 50000; // 50KB
  if (sanitized.length > MAX_CSS_LENGTH) {
    console.warn('自定义 CSS 超过长度限制，已截断');
    sanitized = sanitized.substring(0, MAX_CSS_LENGTH);
  }

  return sanitized;
}

/**
 * 归一化 URL 用于重复站点检测：忽略协议差异、www. 前缀、末尾斜杠与锚点，保留查询参数
 */
export function normalizeUrlForDedup(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase().replace(/^www\./i, '');
    const port = parsed.port ? `:${parsed.port}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${host}${port}${pathname}${parsed.search}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
}

/**
 * 在站点列表中查找重复 URL 分组（忽略协议、www、尾斜杠与 #hash）
 */
export function findDuplicateSites<T extends { id?: number; url: string }>(
  sites: T[]
): Array<{ key: string; sites: T[] }> {
  const buckets = new Map<string, T[]>();
  for (const site of sites) {
    const key = normalizeUrlForDedup(site.url);
    if (!key) continue;
    const list = buckets.get(key);
    if (list) list.push(site);
    else buckets.set(key, [site]);
  }
  const duplicates: Array<{ key: string; sites: T[] }> = [];
  for (const [key, list] of buckets.entries()) {
    if (list.length > 1) {
      duplicates.push({ key, sites: list });
    }
  }
  return duplicates;
}

/**
 * 根据当前网络环境（公网 / 内网）解析站点有效跳转地址
 */
export function getEffectiveSiteUrl(
  site: { url: string; internal_url?: string },
  networkMode: 'external' | 'internal' = 'external'
): string {
  if (networkMode === 'internal' && site.internal_url && site.internal_url.trim()) {
    return site.internal_url.trim();
  }
  return site.url;
}
