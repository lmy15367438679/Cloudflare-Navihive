/**
 * 本地最近访问站点记录（用于 ⌘K 搜索面板空输入快捷直达）
 */

const RECENT_SITES_KEY = 'navihive_recent_sites';
const MAX_RECENT = 8;

export function getRecentSiteIds(): number[] {
  try {
    const raw = localStorage.getItem(RECENT_SITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is number => typeof id === 'number').slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function recordRecentSite(siteId?: number): number[] {
  if (typeof siteId !== 'number') return getRecentSiteIds();
  const prev = getRecentSiteIds().filter((id) => id !== siteId);
  const next = [siteId, ...prev].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(RECENT_SITES_KEY, JSON.stringify(next));
  } catch {
    // 忽略存储异常
  }
  return next;
}
