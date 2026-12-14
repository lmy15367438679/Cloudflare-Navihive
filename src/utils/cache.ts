import type { GroupWithSites } from '../API/http';

export type CacheScope = 'admin' | 'guest';

export interface SwrSnapshot {
  scope: CacheScope;
  groups: GroupWithSites[];
  configs: Record<string, string>;
  updatedAt: number;
}

const KEY_PREFIX = 'navihive_swr_v1_';
const LAST_SCOPE_KEY = 'navihive_swr_last_scope';
const MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 小时兜底过期（实际每次打开都会后台静默刷新）

export function readLastScope(): CacheScope | null {
  try {
    const val = localStorage.getItem(LAST_SCOPE_KEY);
    return val === 'admin' || val === 'guest' ? val : null;
  } catch {
    return null;
  }
}

export function readSnapshot(scope: CacheScope): SwrSnapshot | null {
  try {
    const raw = localStorage.getItem(`${KEY_PREFIX}${scope}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SwrSnapshot>;
    if (
      !parsed ||
      !Array.isArray(parsed.groups) ||
      !parsed.configs ||
      typeof parsed.configs !== 'object' ||
      typeof parsed.updatedAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() - parsed.updatedAt > MAX_AGE_MS) {
      localStorage.removeItem(`${KEY_PREFIX}${scope}`);
      return null;
    }
    return {
      scope,
      groups: parsed.groups,
      configs: parsed.configs,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function writeSnapshot(
  scope: CacheScope,
  groups: GroupWithSites[],
  configs: Record<string, string>
): void {
  try {
    const payload: SwrSnapshot = {
      scope,
      groups,
      configs,
      updatedAt: Date.now(),
    };
    localStorage.setItem(`${KEY_PREFIX}${scope}`, JSON.stringify(payload));
    localStorage.setItem(LAST_SCOPE_KEY, scope);
  } catch {
    // 隐私模式或超配额时静默忽略
  }
}

export function clearSnapshot(scope: CacheScope): void {
  try {
    localStorage.removeItem(`${KEY_PREFIX}${scope}`);
    if (localStorage.getItem(LAST_SCOPE_KEY) === scope) {
      localStorage.removeItem(LAST_SCOPE_KEY);
    }
  } catch {
    // 静默忽略
  }
}

export function clearAllSnapshots(): void {
  clearSnapshot('admin');
  clearSnapshot('guest');
}
