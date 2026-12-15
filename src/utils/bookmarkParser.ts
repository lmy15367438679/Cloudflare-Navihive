import type { ExportData, Group, GroupWithSites, Site } from '../API/http';

const GENERIC_ROOT_FOLDERS = new Set([
  '书签栏',
  '收藏夹栏',
  '其他书签',
  '书签菜单',
  '移动设备书签',
  'bookmarks bar',
  'bookmarks',
  'other bookmarks',
  'bookmarks menu',
  'favorites bar',
  'favorites',
  'mobile bookmarks',
]);

function decodeEntities(raw: string): string {
  return raw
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

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ''));
}

function extractAttr(attrs: string, name: string): string {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = attrs.match(re);
  return decodeEntities(m?.[1] ?? m?.[2] ?? m?.[3] ?? '');
}

export function isBookmarkHtmlContent(content: string): boolean {
  if (!content) return false;
  return (
    /NETSCAPE-Bookmark-file/i.test(content) ||
    (/<DL\b/i.test(content) && /<A\b[^>]*\bHREF\s*=/i.test(content))
  );
}

/**
 * 解析 Chrome / Edge / Safari / Firefox 导出的 Netscape HTML 书签文件为 ExportData
 */
export function parseBookmarkHtml(html: string, options?: { isPublic?: 0 | 1 }): ExportData {
  const isPublic = options?.isPublic ?? 1;
  const folderStack: string[] = [];
  let pendingFolder: string | null = null;

  const groupMap = new Map<string, Group>();
  const sites: Site[] = [];
  const seenSiteKeys = new Set<string>();
  const groupSiteCount = new Map<number, number>();

  const ensureGroup = (name: string): number => {
    const existing = groupMap.get(name);
    if (existing && existing.id !== undefined) return existing.id;
    const id = groupMap.size + 1;
    groupMap.set(name, {
      id,
      name,
      icon: '',
      order_num: groupMap.size,
      is_public: isPublic,
    });
    return id;
  };

  const resolveCurrentFolderName = (): string => {
    for (let i = folderStack.length - 1; i >= 0; i--) {
      const name = folderStack[i];
      if (name && !GENERIC_ROOT_FOLDERS.has(name.toLowerCase())) {
        return name;
      }
    }
    return '浏览器书签';
  };

  const tokenRegex = /<H3\b[^>]*>([\s\S]*?)<\/H3>|<DL\b[^>]*>|<\/DL>|<A\b([^>]*)>([\s\S]*?)<\/A>/gi;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(html)) !== null) {
    const token = match[0];

    if (/^<H3\b/i.test(token)) {
      const folderName = stripTags(match[1] ?? '').slice(0, 100);
      pendingFolder = folderName || '未命名分组';
    } else if (/^<DL\b/i.test(token)) {
      folderStack.push(pendingFolder ?? '');
      pendingFolder = null;
    } else if (/^<\/DL/i.test(token)) {
      if (folderStack.length > 0) folderStack.pop();
      pendingFolder = null;
    } else if (/^<A\b/i.test(token)) {
      const attrs = match[2] ?? '';
      const href = extractAttr(attrs, 'HREF');
      if (!href) continue;

      let normalizedUrl = '';
      try {
        const parsed = new URL(href);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
        normalizedUrl = parsed.toString();
      } catch {
        continue;
      }

      const rawTitle = stripTags(match[3] ?? '').slice(0, 100);
      const name = rawTitle || new URL(normalizedUrl).hostname.replace(/^www\./i, '');
      const rawIcon = extractAttr(attrs, 'ICON');
      const icon =
        rawIcon && rawIcon.startsWith('data:image/') && rawIcon.length <= 32768 ? rawIcon : '';

      const groupName = resolveCurrentFolderName();
      const groupId = ensureGroup(groupName);
      const dedupKey = `${groupId}\0${normalizedUrl}`;
      if (seenSiteKeys.has(dedupKey)) continue;
      seenSiteKeys.add(dedupKey);

      const orderNum = groupSiteCount.get(groupId) ?? 0;
      groupSiteCount.set(groupId, orderNum + 1);

      sites.push({
        group_id: groupId,
        name,
        url: normalizedUrl,
        internal_url: '',
        icon,
        description: '',
        notes: '',
        order_num: orderNum,
        is_public: isPublic,
      });
    }
  }

  return {
    version: '1.0',
    exportDate: new Date().toISOString(),
    groups: Array.from(groupMap.values()),
    sites,
    configs: {},
  };
}

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 将分组与站点导出为通用浏览器 Netscape HTML 书签文件（Chrome / Edge / Safari / Firefox 通用）
 */
export function exportBookmarksToHtml(
  groups: GroupWithSites[],
  siteTitle: string = 'NaviHive'
): string {
  const safeTitle = escapeHtmlAttr(siteTitle || 'NaviHive');
  const lines: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file. It will be read and overwritten. DO NOT EDIT! -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    `<TITLE>${safeTitle} 书签导出</TITLE>`,
    `<H1>${safeTitle}</H1>`,
    '<DL><p>',
  ];

  for (const group of groups) {
    lines.push(`    <DT><H3>${escapeHtmlAttr(group.name)}</H3>`);
    lines.push('    <DL><p>');
    for (const site of group.sites || []) {
      const iconAttr =
        site.icon && site.icon.startsWith('data:image/')
          ? ` ICON="${escapeHtmlAttr(site.icon)}"`
          : '';
      lines.push(
        `        <DT><A HREF="${escapeHtmlAttr(site.url)}"${iconAttr}>${escapeHtmlAttr(site.name)}</A>`
      );
    }
    lines.push('    </DL><p>');
  }

  lines.push('</DL><p>');
  return lines.join('\n');
}
